import type { SubjectKind } from "../questions/types";
import type { Checklist } from "../readiness/checklist";
import type { Gap, ReadinessStatus } from "../readiness/gaps";
import type { Answers } from "../subq";
import type { FieldKey, FieldValues } from "../taxonomy/fields";
import type { Level } from "../taxonomy/levels";
import type { TypeKey } from "../taxonomy/types";

export const MIN_SIGNAL_PROBABILITY = 0.8;
export const MIN_DUPLICATE_CONFIDENCE = 0.85;

export interface PlanInput {
  readonly kind: SubjectKind;
  readonly answers: Answers;
  readonly checklist: Checklist | undefined;
  readonly ruleGaps: readonly Gap[];
  readonly refusedLabels: readonly string[];
  readonly existingLabels: readonly string[];
  readonly existingType: TypeKey | undefined;
  readonly refusedTypes: readonly TypeKey[];
  readonly existingFields: FieldValues;
  readonly refusedFields: Readonly<Partial<Record<FieldKey, readonly Level[]>>>;
  readonly workflowPriority: boolean;
  readonly workflowGoodFirstIssue: boolean;
  readonly duplicateCandidates: readonly number[];
}

export interface Plan {
  readonly type: TypeKey | undefined;
  readonly fields: FieldValues;
  readonly cleared: FieldKey[];
  readonly labels: string[];
  readonly removed: string[];
  readonly duplicateOf: number | undefined;
  readonly gaps: Gap[];
  readonly status: ReadinessStatus;
  readonly notes: string[];
  readonly stillToDefineOpen: boolean;
}

export const isYes = (answers: Answers, key: string, notes: string[]) => {
  const answer = answers[key];

  if (answer?.type !== "noul") {
    return false;
  }

  notes.push(`${key}: ${answer.noul.toFixed(2)}`);

  return answer.noul >= MIN_SIGNAL_PROBABILITY;
};
