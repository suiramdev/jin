export type GapOwner = "author" | "maintainer" | "waiting";

export interface Gap {
  readonly owner: GapOwner;
  readonly text: string;
}

export type ReadinessStatus =
  | "blocked"
  | "needs-info"
  | "needs-triage"
  | "ready";

export const decideReadiness = (blocked: boolean, gaps: readonly Gap[]) => {
  if (blocked) {
    return "blocked" as const;
  }

  if (gaps.some((gap) => gap.owner === "author")) {
    return "needs-info" as const;
  }

  return gaps.length > 0 ? ("needs-triage" as const) : ("ready" as const);
};
