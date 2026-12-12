/** What an import read: pasted text, a photo or screenshot, or a PDF. */
export const IMPORT_KINDS = ["text", "photo", "pdf"] as const;

export type ImportKind = (typeof IMPORT_KINDS)[number];
