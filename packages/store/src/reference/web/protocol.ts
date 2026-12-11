import type { Row } from "../port";

export const REFERENCE_LOCK = "jin:reference-db";
export const REFERENCE_CHANNEL = "jin:reference-db";

/** Messages between reference workers in different tabs, over a BroadcastChannel. */
export type PeerMessage =
  | {
      type: "query";
      id: string;
      from: string;
      sql: string;
      params: readonly unknown[];
    }
  | { type: "result"; id: string; to: string; rows: Row[] }
  | { type: "error"; id: string; to: string; message: string }
  | { type: "owner"; from: string; at: number };

/** Messages between a tab and its own reference worker. */
export type TabRequest =
  | { type: "query"; id: number; sql: string; params: readonly unknown[] }
  | { type: "status"; id: number };

export type ReferenceRole = "owner" | "opening" | "peer";

export type TabResponse =
  | { id: number; ok: true; rows: Row[] }
  | { id: number; ok: true; status: { role: ReferenceRole } }
  | { id: number; ok: false; message: string };
