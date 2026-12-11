/**
 * Builds the reference database worker into the app's public folder, with the
 * SQLite WASM binary next to it. Metro cannot bundle workers.
 */
import { copyFile, mkdir } from "node:fs/promises";
import path from "node:path";

const outDir = path.resolve(
  import.meta.dir,
  "../../../apps/app/public/reference"
);

await mkdir(outDir, { recursive: true });

const result = await Bun.build({
  entrypoints: [
    path.resolve(import.meta.dir, "../src/reference/web/worker.ts"),
  ],
  outdir: outDir,
  naming: "worker.js",
  target: "browser",
  format: "esm",
  minify: true,
});

if (!result.success) {
  console.error(result.logs);
  process.exit(1);
}

await copyFile(
  Bun.resolveSync("@sqlite.org/sqlite-wasm/sqlite3.wasm", import.meta.dir),
  path.join(outDir, "sqlite3.wasm")
);
