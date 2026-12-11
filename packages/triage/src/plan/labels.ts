import {
  candidateNumber,
  GOOD_FIRST_ISSUE_CHOICE,
  NO_AREA,
  NO_DUPLICATE,
} from "../questions/choices";
import {
  checklistGaps,
  MIN_CRITERION_PROBABILITY,
  unmetCriteria,
} from "../readiness/checklist";
import { decideReadiness } from "../readiness/gaps";
import type { Gap } from "../readiness/gaps";
import {
  sectionGapText,
  STILL_TO_DEFINE_GAP_TEXT,
} from "../readiness/sections";
import type { Answers } from "../subq";
import { AREA_LABELS, AREAS } from "../taxonomy/areas";
import { GOOD_FIRST_ISSUE_LABEL, HELP_WANTED_LABEL } from "../taxonomy/labels";
import type { TypeKey } from "../taxonomy/types";
import { planFields } from "./fields";
import { MIN_DUPLICATE_CONFIDENCE, isYes } from "./input";
import type { Plan, PlanInput } from "./input";
import { rankedTop, topChoice } from "./ranking";
import {
  AREA_TIE_ORDER,
  GOOD_FIRST_ISSUE_TIE_ORDER,
  TYPE_TIE_ORDER,
  duplicateTieOrder,
} from "./tie-orders";

const planType = (
  answers: Answers,
  refusedTypes: readonly TypeKey[],
  notes: string[]
) => {
  const choice = topChoice(answers, "type", TYPE_TIE_ORDER, notes);

  return choice && !refusedTypes.includes(choice) ? choice : undefined;
};

export const resolveType = (
  answers: Answers,
  existingType: TypeKey | undefined,
  refusedTypes: readonly TypeKey[]
) => existingType ?? planType(answers, refusedTypes, []);

const isMet = (answers: Answers, key: string) => {
  const answer = answers[key];

  return answer?.type === "noul" && answer.noul >= MIN_CRITERION_PROBABILITY;
};

const pullRequestGaps = (input: PlanInput) => {
  const gaps: Gap[] = [];

  const summaryFlagged = input.ruleGaps.some(
    (gap) => gap.text === sectionGapText("Summary")
  );

  if (!summaryFlagged && !isMet(input.answers, "pr_summary")) {
    gaps.push({
      owner: "author",
      text: "Write a Summary that says what changed and what to review first.",
    });
  }

  return gaps;
};

const planArea = (input: PlanInput, notes: string[]) => {
  if (input.existingLabels.some((label) => AREA_LABELS.includes(label))) {
    notes.push("area: kept the existing label");

    return;
  }

  const choice = topChoice(input.answers, "area", AREA_TIE_ORDER, notes);

  return choice === undefined || choice === NO_AREA
    ? undefined
    : AREAS[choice].name;
};

const planDuplicate = (
  answers: Answers,
  candidates: readonly number[],
  notes: string[]
) => {
  const answer = answers.duplicate;

  const selection =
    answer?.type === "choice"
      ? rankedTop(answer, duplicateTieOrder(candidates))
      : undefined;

  if (selection === undefined || selection.top === NO_DUPLICATE) {
    return;
  }

  notes.push(
    `duplicate: ${selection.top} (${selection.probability.toFixed(2)})`
  );

  return selection.probability >= MIN_DUPLICATE_CONFIDENCE
    ? candidateNumber(selection.top)
    : undefined;
};

interface GapSources {
  readonly duplicateOf: number | undefined;
  readonly unmet: readonly string[];
}

const collectGaps = (input: PlanInput, sources: GapSources) => [
  ...(input.checklist ? checklistGaps(input.checklist, sources.unmet) : []),
  ...(input.kind === "pull-request" ? pullRequestGaps(input) : []),
  ...input.ruleGaps,
  ...(sources.duplicateOf === undefined
    ? []
    : [
        {
          owner: "maintainer" as const,
          text: `Check whether this duplicates #${sources.duplicateOf}.`,
        },
      ]),
];

const removedContributorLabels = (
  input: PlanInput,
  specComplete: boolean,
  stillToDefineOpen: boolean
) => {
  if (stillToDefineOpen) {
    return [GOOD_FIRST_ISSUE_LABEL, HELP_WANTED_LABEL].filter((label) =>
      input.existingLabels.includes(label)
    );
  }

  return input.workflowGoodFirstIssue && !specComplete
    ? [GOOD_FIRST_ISSUE_LABEL]
    : [];
};

export const planLabels = (input: PlanInput) => {
  const notes: string[] = [];
  const isIssue = input.kind === "issue";
  const labels: string[] = [];
  const refused = new Set(input.refusedLabels);

  const modelType = isIssue
    ? planType(input.answers, input.refusedTypes, notes)
    : undefined;

  const type = input.existingType === undefined ? modelType : undefined;
  const { cleared, fields } = planFields(input, notes);
  const area = isIssue ? planArea(input, notes) : undefined;

  if (area !== undefined) {
    labels.push(area);
  }

  const unmet = input.checklist
    ? unmetCriteria(input.checklist, input.answers)
    : [];

  notes.push(
    `checklist ${input.checklist ?? "none"}: ${unmet.join(", ") || "all met"}`
  );

  const duplicateOf = planDuplicate(
    input.answers,
    input.duplicateCandidates,
    notes
  );

  const gaps = collectGaps(input, { duplicateOf, unmet });
  const blocked = isYes(input.answers, "blocked", notes);
  const status = decideReadiness(blocked, gaps);

  notes.push(`readiness: ${status}`);

  const specComplete = status === "ready";

  if (
    isIssue &&
    topChoice(
      input.answers,
      "good_first_issue",
      GOOD_FIRST_ISSUE_TIE_ORDER,
      notes
    ) === GOOD_FIRST_ISSUE_CHOICE
  ) {
    if (specComplete) {
      labels.push(GOOD_FIRST_ISSUE_LABEL);
    } else {
      notes.push("good first issue: withheld until the spec is complete");
    }
  }

  const stillToDefineOpen = input.ruleGaps.some(
    (gap) => gap.text === STILL_TO_DEFINE_GAP_TEXT
  );

  const removed = removedContributorLabels(
    input,
    specComplete,
    stillToDefineOpen
  );

  const added = [...new Set(labels)].filter(
    (label) => !input.existingLabels.includes(label) && !refused.has(label)
  );

  return {
    cleared,
    duplicateOf,
    fields,
    gaps,
    labels: added,
    notes,
    removed,
    status,
    stillToDefineOpen,
    type,
  } satisfies Plan;
};
