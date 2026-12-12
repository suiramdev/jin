import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { gunzipSync } from "node:zlib";

/**
 * The CC-CEDICT release the database is built from. MDBG's own URL always serves the latest export,
 * so the build reads a dated Internet Archive copy of it and checks its hash. To update, pick a newer
 * snapshot of the MDBG URL and change both values.
 */
export const CEDICT = {
  url: "https://web.archive.org/web/20261110065512id_/https://www.mdbg.net/chinese/export/cedict/cedict_1_0_ts_utf-8_mdbg.txt.gz",
  sha256: "2e8921a90b9abdca2ce78b8a6af104368f848681b7afe8020043f500fbe0238a",
};

/** Hex SHA-256 of some bytes. */
export const sha256 = (bytes: Uint8Array) =>
  createHash("sha256").update(bytes).digest("hex");

const download = async () => {
  const response = await fetch(CEDICT.url);

  if (!response.ok) {
    throw new Error(
      `Downloading CC-CEDICT failed: ${response.status} ${response.statusText} (${CEDICT.url})`
    );
  }

  return new Uint8Array(await response.arrayBuffer());
};

const cached = async (file: string) => {
  try {
    return new Uint8Array(await readFile(file));
  } catch {
    return null;
  }
};

/** CC-CEDICT's text, from the cache directory or downloaded into it, checked against the pinned hash. */
export const loadCedict = async (cacheDir: string) => {
  const file = path.join(cacheDir, `cedict-${CEDICT.sha256}.txt.gz`);

  const archive = (await cached(file)) ?? (await download());

  const actual = sha256(archive);

  if (actual !== CEDICT.sha256) {
    throw new Error(
      `CC-CEDICT does not match the pinned hash: expected ${CEDICT.sha256}, got ${actual}.`
    );
  }

  await mkdir(cacheDir, { recursive: true });

  await writeFile(file, archive);

  return {
    text: gunzipSync(archive).toString("utf-8"),
    sha256: CEDICT.sha256,
    url: CEDICT.url,
  };
};
