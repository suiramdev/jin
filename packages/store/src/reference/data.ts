/** The reference database's file name, in the iOS app bundle and in `/reference/` on the web. */
export const REFERENCE_FILE = "reference.db";

export class MissingReferenceDataError extends Error {
  constructor(where: string) {
    super(
      `The reference database is missing (${where}). Run \`bun run build\` in packages/reference, then rebuild the app.`
    );

    this.name = "MissingReferenceDataError";
  }
}
