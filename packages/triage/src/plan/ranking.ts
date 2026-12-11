import type { Answers } from "../subq";
import { LEVELS } from "../taxonomy/levels";
import { IMPACT_TIE_ORDER } from "./tie-orders";

const roundHalfUp: (score: number) => number = Math.round;

type Answer = Answers[string];

type ChoiceAnswer = Extract<Answer, { readonly type: "choice" }>;

type ScoreAnswer = Extract<Answer, { readonly type: "score" }>;

interface RankedOption<Option extends string> {
  readonly option: Option;
  readonly probability: number;
}

interface Selection<Option extends string> {
  readonly top: Option;
  readonly probability: number;
  readonly ranked: readonly RankedOption<Option>[];
}

const finite = (value: number | undefined) =>
  value !== undefined && Number.isFinite(value) ? value : undefined;

const rankOptions = <Option extends string>(
  probabilityOf: (option: Option) => number | undefined,
  tieOrder: readonly Option[]
) =>
  tieOrder
    .flatMap((option) => {
      const probability = finite(probabilityOf(option));

      return probability === undefined ? [] : [{ option, probability }];
    })
    .toSorted((left, right) => right.probability - left.probability);

const selectionOf = <Option extends string>(
  ranked: readonly RankedOption<Option>[]
) => {
  const [leader] = ranked;

  return leader
    ? { probability: leader.probability, ranked, top: leader.option }
    : undefined;
};

export const rankedTop = <Option extends string>(
  answer: ChoiceAnswer,
  tieOrder: readonly Option[]
) =>
  selectionOf(
    rankOptions(
      (option) =>
        finite(answer.probabilities?.[option]) ??
        (option === answer.choice ? answer.confidence : undefined),
      tieOrder
    )
  );

export const rankedImpact = (answer: ScoreAnswer) => {
  const ranked = rankOptions(
    (level) => answer.probabilities?.[String(LEVELS.indexOf(level))],
    IMPACT_TIE_ORDER
  );

  const byProbability = selectionOf(ranked);

  if (byProbability || !Number.isFinite(answer.score)) {
    return byProbability;
  }

  const index = Math.min(
    Math.max(roundHalfUp(answer.score), 0),
    LEVELS.length - 1
  );

  const top = LEVELS[index];

  return top ? { probability: answer.confidence, ranked, top } : undefined;
};

const runnerUpText = <Option extends string>(selection: Selection<Option>) => {
  const runnerUp = selection.ranked.find(
    (entry) => entry.option !== selection.top
  );

  return runnerUp
    ? `; next ${runnerUp.option} ${runnerUp.probability.toFixed(2)}`
    : "";
};

export const topChoice = <Option extends string>(
  answers: Answers,
  key: string,
  tieOrder: readonly Option[],
  notes: string[]
) => {
  const answer = answers[key];

  const selection =
    answer?.type === "choice" ? rankedTop(answer, tieOrder) : undefined;

  if (selection === undefined) {
    notes.push(`${key}: no answer`);

    return;
  }

  notes.push(
    `${key}: ${selection.top} (${selection.probability.toFixed(2)}${runnerUpText(selection)})`
  );

  return selection.top;
};

export const topImpact = (answers: Answers, notes: string[]) => {
  const answer = answers.impact;
  const selection = answer?.type === "score" ? rankedImpact(answer) : undefined;

  if (answer?.type !== "score" || selection === undefined) {
    notes.push("impact: no answer");

    return;
  }

  notes.push(
    `impact: ${selection.top} (score ${answer.score.toFixed(2)}, ${selection.probability.toFixed(2)}${runnerUpText(selection)})`
  );

  return selection.top;
};
