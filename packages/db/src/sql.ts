import { Prisma } from "../prisma/generated/client";

/** Prisma's tagged SQL template and its helpers, for queries over columns named at run time. */
export const { sql, raw, join } = Prisma;

/** A query fragment built with `sql`. */
export type Sql = Prisma.Sql;

/** The client an interactive transaction hands its callback. */
export type Transaction = Prisma.TransactionClient;
