import type { Question } from "../questions/types";
import type { Answers } from "../subq";
import type { TypeKey } from "../taxonomy/types";
import type { GapOwner } from "./gaps";

export const MIN_CRITERION_PROBABILITY = 0.5;

export type Checklist = "bug" | "request" | "documentation" | "maintenance";

interface Criterion {
  readonly owner: GapOwner;
  readonly instructions: string;
  readonly met: string;
  readonly unmet: string;
  readonly missing: string;
}

const SCOPE_CRITERION: Criterion = {
  instructions:
    "Could a contributor build this without a design decision that is still open?",
  met: "The scope is clear and no design choice is left open",
  missing: "Decide the open design question or the scope.",
  owner: "maintainer",
  unmet: "Two or more ways to do it are possible, or the scope is still open",
};

const CRITERIA: Readonly<
  Record<Checklist, Readonly<Record<string, Criterion>>>
> = {
  bug: {
    check_environment: {
      instructions:
        "Does the report name the jin version or commit, and the device, platform or browser where the bug happens?",
      met: "It names a version or commit, or the device, platform or browser",
      missing:
        "Name the jin version or commit, and the device or browser you use.",
      owner: "author",
      unmet: "No version, commit, device, platform or browser is named",
    },
    check_expected_actual: {
      instructions:
        "Does the report say both what happened and what should have happened?",
      met: "It says what happened and what should have happened",
      missing: "Say what happened and what you expected instead.",
      owner: "author",
      unmet: "Only one of the two, or neither",
    },
    check_steps: {
      instructions:
        "Does the report give steps someone else could follow to see the bug?",
      met: "Ordered steps, or one exact action that shows the bug",
      missing: "Add the steps that reproduce the bug.",
      owner: "author",
      unmet: "No steps, or only a description of the result",
    },
  },
  documentation: {
    check_correction: {
      instructions:
        "Does the text say what is wrong, missing or confusing in the documentation?",
      met: "It says what is wrong, missing or confusing",
      missing: "Say what is wrong or missing on that page.",
      owner: "author",
      unmet: "It only says the documentation could be better",
    },
    check_location: {
      instructions:
        "Does the text name the documentation page, section or file concerned?",
      met: "It names a page, section or file",
      missing: "Name the page or section.",
      owner: "author",
      unmet: "No page, section or file is named",
    },
  },
  maintenance: {
    check_goal: {
      instructions: "Does the text say what should change and why?",
      met: "It says what should change and why",
      missing: "Say what should change and why.",
      owner: "author",
      unmet: "The change or its reason is missing",
    },
    check_scope: SCOPE_CRITERION,
  },
  request: {
    check_outcome: {
      instructions:
        "Does the text describe what the result should look like or do?",
      met: "It describes the expected result",
      missing: "Describe the result you expect.",
      owner: "author",
      unmet: "No expected result is described",
    },
    check_problem: {
      instructions:
        "Does the text explain the problem or need behind the request?",
      met: "It explains the problem or the need",
      missing: "Explain the problem this would solve.",
      owner: "author",
      unmet: "It only names a solution",
    },
    check_scope: SCOPE_CRITERION,
  },
};

const CHECKLIST_BY_TYPE = {
  bug: "bug",
  documentation: "documentation",
  feature: "request",
  maintenance: "maintenance",
} as const satisfies Record<TypeKey, Checklist>;

export const checklistFor = (type: TypeKey | undefined) =>
  type === undefined ? undefined : CHECKLIST_BY_TYPE[type];

export const checklistQuestions = (checklist: Checklist) =>
  Object.fromEntries(
    Object.entries(CRITERIA[checklist]).map(([key, criterion]) => [
      key,
      {
        criteria: { false: criterion.unmet, true: criterion.met },
        instructions: criterion.instructions,
        type: "noul",
      } satisfies Question,
    ])
  );

export const unmetCriteria = (checklist: Checklist, answers: Answers) =>
  Object.keys(CRITERIA[checklist]).filter((key) => {
    const answer = answers[key];

    return answer?.type !== "noul" || answer.noul < MIN_CRITERION_PROBABILITY;
  });

export const checklistGaps = (checklist: Checklist, unmet: readonly string[]) =>
  Object.entries(CRITERIA[checklist]).flatMap(([key, criterion]) =>
    unmet.includes(key)
      ? [{ owner: criterion.owner, text: criterion.missing }]
      : []
  );
