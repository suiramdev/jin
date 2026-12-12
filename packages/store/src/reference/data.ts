/** The reference database's file name, in the iOS app bundle and in `/reference/` on the web. */
export const REFERENCE_FILE = "reference.db";

/** The build did not ship the reference database: run `bun run build` in packages/reference. */
export class MissingReferenceDataError extends Error {
  constructor(where: string) {
    super(
      `The reference database is missing (${where}). Run \`bun run build\` in packages/reference, then rebuild the app.`
    );

    this.name = "MissingReferenceDataError";
  }
}
