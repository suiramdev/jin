import { SCHEMA_VERSION, syncedTables } from "@jin/sync";
import { HLC_PATTERN } from "@jin/sync/hlc";
import { oc } from "@orpc/contract";
import type { ContractRouterClient } from "@orpc/contract";
import { z } from "zod";

/** The maximum number of queued writes the client sends in one upload. */
export const MAX_UPLOAD_OPS = 500;

// SAFETY: syncedTables is a non-empty const list, which z.enum needs as a tuple.
const tableNames = syncedTables.map((table) => table.name) as [
  (typeof syncedTables)[number]["name"],
  ...(typeof syncedTables)[number]["name"][],
];

/** One entry of PowerSync's upload queue, as the client sends it. */
export const uploadOp = z.object({
  op: z.enum(["PUT", "PATCH", "DELETE"]),
  table: z.enum(tableNames),
  id: z.uuid(),
  data: z.record(z.string(), z.unknown()).optional(),
  /** The write's hybrid logical clock. Writes queued before schema version 2 have none. */
  hlc: z.string().regex(HLC_PATTERN).optional(),
});

export type UploadOp = z.infer<typeof uploadOp>;

export const contract = {
  healthCheck: oc.output(z.literal("OK")),
  sync: {
    upload: oc
      .input(
        z.object({
          schemaVersion: z.number().int().positive().default(SCHEMA_VERSION),
          ops: z.array(uploadOp).max(MAX_UPLOAD_OPS),
        })
      )
      .output(
        z.object({
          applied: z.number().int(),
          /** Ops the server dropped as invalid. The client must not retry them. */
          rejected: z.array(z.object({ id: z.string(), reason: z.string() })),
        })
      ),
  },
};

export type Contract = typeof contract;

export type ApiClient = ContractRouterClient<Contract>;
