import { rankedImpact, rankedTop } from "./plan/ranking";
import { GOOD_FIRST_ISSUE_TIE_ORDER, TYPE_TIE_ORDER } from "./plan/tie-orders";
import { GOOD_FIRST_ISSUE_CHOICE } from "./questions/choices";
import type { Answers } from "./subq";
import type { FieldValues } from "./taxonomy/fields";
import { GOOD_FIRST_ISSUE_LABEL } from "./taxonomy/labels";
import { typeOfIssue } from "./taxonomy/types";

type Sample =
  | {
      readonly kind: "label";
      readonly question: string;
      readonly confidence: number;
      readonly matches: boolean;
    }
  | {
      readonly kind: "signal";
      readonly question: string;
      readonly probability: number;
      readonly present: boolean;
    };

interface ThresholdRow {
  readonly question: string;
  readonly threshold: number;
  readonly covered: number;
  readonly agreement: number | undefined;
}

const THRESHOLDS = [0.5, 0.6, 0.7, 0.8, 0.85, 0.9, 0.95] as const;

interface ReviewedItem {
  readonly labels: readonly string[];
  readonly fields?: FieldValues | undefined;
  readonly issueType?: string | undefined;
}

const GOOD_FIRST_ISSUE_QUESTION = "good_first_issue";
const LEGACY_GOOD_FIRST_ISSUE_QUESTION = "good_first_issue (noul)";
const LEGACY_IMPACT_PREFIX = "impact:";

const reviewedType = (item: ReviewedItem) =>
  item.issueType === undefined
    ? undefined
    : typeOfIssue(item.issueType, item.labels);

const typeSample = (answers: Answers, item: ReviewedItem) => {
  const answer = answers.type;
  const actual = reviewedType(item);

  if (answer?.type !== "choice" || actual === undefined) {
    return [];
  }

  const selection = rankedTop(answer, TYPE_TIE_ORDER);

  return selection
    ? ([
        {
          confidence: selection.probability,
          kind: "label",
          matches: selection.top === actual,
          question: "type",
        },
      ] satisfies Sample[])
    : [];
};

const impactSample = (answers: Answers, item: ReviewedItem) => {
  const answer = answers.impact;
  const actual = item.fields?.impact;

  const selection =
    answer?.type === "score" && actual ? rankedImpact(answer) : undefined;

  return selection
    ? ([
        {
          confidence: selection.probability,
          kind: "label",
          matches: selection.top === actual,
          question: "impact",
        },
      ] satisfies Sample[])
    : [];
};

const goodFirstIssueSample = (answers: Answers, labels: readonly string[]) => {
  const answer = answers[GOOD_FIRST_ISSUE_QUESTION];
  const present = labels.includes(GOOD_FIRST_ISSUE_LABEL);

  if (answer?.type === "noul") {
    return [
      {
        kind: "signal",
        present,
        probability: answer.noul,
        question: LEGACY_GOOD_FIRST_ISSUE_QUESTION,
      },
    ] satisfies Sample[];
  }

  const selection =
    answer?.type === "choice"
      ? rankedTop(answer, GOOD_FIRST_ISSUE_TIE_ORDER)
      : undefined;

  return selection
    ? ([
        {
          confidence: selection.probability,
          kind: "label",
          matches: (selection.top === GOOD_FIRST_ISSUE_CHOICE) === present,
          question: GOOD_FIRST_ISSUE_QUESTION,
        },
      ] satisfies Sample[])
    : [];
};

export const samplesFor = (answers: Answers, item: ReviewedItem) => [
  ...typeSample(answers, item),
  ...impactSample(answers, item),
  ...goodFirstIssueSample(answers, item.labels),
];

const rowFor = (
  question: string,
  threshold: number,
  ofQuestion: readonly Sample[]
) => {
  const outcomes = ofQuestion.flatMap((sample) => {
    if (sample.kind === "signal") {
      return [sample.probability >= threshold === sample.present];
    }

    return sample.confidence >= threshold ? [sample.matches] : [];
  });

  const agreeing = outcomes.filter(Boolean).length;

  return {
    agreement: outcomes.length > 0 ? agreeing / outcomes.length : undefined,
    covered: outcomes.length,
    question,
    threshold,
  };
};

export const measureAgreement = (samples: readonly Sample[]) => {
  const questions = [...new Set(samples.map((sample) => sample.question))];

  return questions.toSorted().flatMap((question) => {
    const ofQuestion = samples.filter((sample) => sample.question === question);

    return THRESHOLDS.map((threshold) =>
      rowFor(question, threshold, ofQuestion)
    );
  });
};

export const renderTable = (rows: readonly ThresholdRow[]) =>
  [
    "| Question | Threshold | Items | Agreement |",
    "| --- | --- | --- | --- |",
    ...rows.map(
      (row) =>
        `| ${row.question} | ${row.threshold.toFixed(2)} | ${row.covered} | ${
          row.agreement === undefined ? "–" : row.agreement.toFixed(2)
        } |`
    ),
  ].join("\n");

interface RecordedRun {
  readonly answers: Answers;
  readonly existingLabels: readonly string[];
  readonly existingFields?: FieldValues | undefined;
  readonly existingType?: string | undefined;
  readonly recordedAt: string;
}

const inputCarriedAnswer = (run: RecordedRun, question: string) => {
  const { existingLabels } = run;

  if (question === "type" && run.existingType !== undefined) {
    return true;
  }

  if (question === "impact") {
    return (
      run.existingFields?.impact !== undefined ||
      existingLabels.some((label) => label.startsWith(LEGACY_IMPACT_PREFIX))
    );
  }

  return (
    (question === GOOD_FIRST_ISSUE_QUESTION ||
      question === LEGACY_GOOD_FIRST_ISSUE_QUESTION) &&
    existingLabels.includes(GOOD_FIRST_ISSUE_LABEL)
  );
};

export const blindSamples = (
  runs: readonly RecordedRun[],
  item: ReviewedItem
) => {
  const byQuestion = new Map<string, Sample>();

  const newestFirst = runs.toSorted((left, right) =>
    right.recordedAt.localeCompare(left.recordedAt)
  );

  for (const run of newestFirst) {
    for (const sample of samplesFor(run.answers, item)) {
      if (
        !byQuestion.has(sample.question) &&
        !inputCarriedAnswer(run, sample.question)
      ) {
        byQuestion.set(sample.question, sample);
      }
    }
  }

  return [...byQuestion.values()];
};
