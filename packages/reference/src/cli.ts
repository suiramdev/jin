#!/usr/bin/env bun
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { gzipSync } from "node:zlib";

import { buildReferenceDb } from "./build";
import { loadCedict } from "./source";

const outDir = path.resolve(process.argv[2] ?? "dist");
const packageDir = path.resolve(import.meta.dir, "..");
const started = performance.now();

const source = await loadCedict(path.join(packageDir, ".cache"));

const { db, bytes, entries } = await buildReferenceDb(source);

db.close();

const sha256 = createHash("sha256").update(bytes).digest("hex");

const manifest = {
  version: sha256.slice(0, 16),
  bytes: bytes.byteLength,
  sha256,
};

await mkdir(outDir, { recursive: true });

const gzipped = gzipSync(bytes);

await writeFile(path.join(outDir, "reference.db"), bytes);

await writeFile(path.join(outDir, "reference.db.gz"), gzipped);

await writeFile(
  path.join(outDir, "reference.json"),
  `${JSON.stringify(manifest, null, 2)}\n`
);

const megabytes = (count: number) => `${(count / 1024 / 1024).toFixed(1)} MB`;
const seconds = ((performance.now() - started) / 1000).toFixed(1);

console.log(
  [
    `reference.db: ${entries} entries, ${megabytes(bytes.byteLength)} (${megabytes(gzipped.byteLength)} gzipped), built in ${seconds} s`,
    `sha256 ${sha256}`,
  ].join("\n")
);
