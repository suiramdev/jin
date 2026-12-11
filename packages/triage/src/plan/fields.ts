import type { FieldKey, FieldValues } from "../taxonomy/fields";
import type { Level } from "../taxonomy/levels";
import { isYes } from "./input";
import type { PlanInput } from "./input";
import { topImpact } from "./ranking";

const SECURITY_SIGNAL = "security";
const REGRESSION_SIGNAL = "regression";

const SIGNAL_QUESTIONS = {
  regression: REGRESSION_SIGNAL,
  security: SECURITY_SIGNAL,
} as const satisfies Record<string, string>;

const RAISED_PRIORITY = {
  High: "High",
  Low: "Medium",
  Medium: "High",
} as const satisfies Record<Level, Level>;

export const derivePriority = (
  impact: Level | undefined,
  signals: readonly string[]
) => {
  if (impact === undefined) {
    return;
  }

  if (signals.includes(SECURITY_SIGNAL)) {
    return "High";
  }

  return signals.includes(REGRESSION_SIGNAL) ? RAISED_PRIORITY[impact] : impact;
};

const planSignals = (input: PlanInput, notes: string[]) =>
  Object.entries(SIGNAL_QUESTIONS).flatMap(([question, signal]) =>
    isYes(input.answers, question, notes) ? [signal] : []
  );

interface FieldPlan {
  readonly fields: FieldValues;
  readonly cleared: FieldKey[];
}

export const planFields = (input: PlanInput, notes: string[]) => {
  if (input.kind !== "issue") {
    return { cleared: [], fields: {} } satisfies FieldPlan;
  }

  const { existingFields, refusedFields, workflowPriority } = input;

  const maintainerPriority =
    existingFields.priority !== undefined && !workflowPriority;

  const allowed = (key: FieldKey, level: Level | undefined) =>
    level !== undefined && !(refusedFields[key] ?? []).includes(level)
      ? level
      : undefined;

  const impact = allowed("impact", topImpact(input.answers, notes));

  const priority = allowed(
    "priority",
    derivePriority(existingFields.impact ?? impact, planSignals(input, notes))
  );

  notes.push(
    maintainerPriority
      ? "priority: kept the existing value"
      : `priority: ${priority ?? "none"} (from impact or a security or regression signal)`
  );

  const fields: FieldValues = {};

  if (existingFields.impact === undefined && impact !== undefined) {
    fields.impact = impact;
  }

  if (
    !maintainerPriority &&
    priority !== undefined &&
    priority !== existingFields.priority
  ) {
    fields.priority = priority;
  }

  const cleared: FieldKey[] =
    workflowPriority && priority === undefined ? ["priority"] : [];

  return { cleared, fields } satisfies FieldPlan;
};
