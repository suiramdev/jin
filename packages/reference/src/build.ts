import sqlite3InitModule from "@sqlite.org/sqlite-wasm";
import type { Database } from "@sqlite.org/sqlite-wasm";

import { mergeReadings, parseLine, popularity } from "./cedict";
import type { CedictEntry } from "./cedict";
import { readingKeys } from "./pinyin";

const SCHEMA = `
PRAGMA page_size = 4096;
CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID;
CREATE TABLE entry (
  id INTEGER PRIMARY KEY,
  traditional TEXT NOT NULL,
  simplified TEXT NOT NULL,
  reading TEXT NOT NULL,
  mainland TEXT,
  meanings TEXT NOT NULL,
  classifiers TEXT NOT NULL,
  popularity INTEGER NOT NULL
);
CREATE INDEX entry_traditional ON entry (traditional);
CREATE INDEX entry_simplified ON entry (simplified);
CREATE TABLE reading (
  key TEXT NOT NULL,
  marked TEXT NOT NULL,
  entry_id INTEGER NOT NULL REFERENCES entry (id),
  PRIMARY KEY (key, entry_id, marked)
) WITHOUT ROWID;
CREATE VIRTUAL TABLE meaning USING fts5 (
  meanings,
  content = 'entry',
  content_rowid = 'id',
  tokenize = 'porter unicode61 remove_diacritics 2'
);
`;

const HEADER = /^#! (?<key>\w+)=(?<value>.*)$/u;

/** What the database was built from, kept in its `meta` table. */
export interface BuildSource {
  text: string;
  sha256: string;
  url: string;
}

const codePointOrder = (left: string, right: string) => {
  if (left === right) {
    return 0;
  }

  return left < right ? -1 : 1;
};

const byHeadword = (left: CedictEntry, right: CedictEntry) =>
  codePointOrder(left.traditional, right.traditional) ||
  codePointOrder(left.simplified, right.simplified) ||
  codePointOrder(left.reading, right.reading);

const parse = (text: string) => {
  const lines = text.split(/\r?\n/u);

  const header = new Map(
    lines.flatMap((line) => {
      const groups = HEADER.exec(line)?.groups;

      return groups ? [[groups.key ?? "", groups.value ?? ""] as const] : [];
    })
  );

  const entries = mergeReadings(
    lines.flatMap((line) => {
      const entry = parseLine(line);

      return entry ? [entry] : [];
    })
  ).toSorted(byHeadword);

  return { header, entries };
};

const insertEntries = (db: Database, entries: CedictEntry[]) => {
  const counts = popularity(entries.map((entry) => entry.traditional));

  const entry = db.prepare(
    "INSERT INTO entry (id, traditional, simplified, reading, mainland, meanings, classifiers, popularity) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
  );

  const reading = db.prepare(
    "INSERT OR IGNORE INTO reading (key, marked, entry_id) VALUES (?, ?, ?)"
  );

  for (const [index, item] of entries.entries()) {
    const id = index + 1;

    entry
      .bind([
        id,
        item.traditional,
        item.simplified,
        item.reading,
        item.mainland,
        JSON.stringify(item.meanings),
        JSON.stringify(item.classifiers),
        counts.get(item.traditional) ?? 0,
      ])
      .stepReset();

    for (const spoken of [item.reading, item.mainland]) {
      const keys = spoken === null ? null : readingKeys(spoken);

      if (keys?.key) {
        reading.bind([keys.key, keys.marked, id]).stepReset();
      }
    }
  }

  entry.finalize();

  reading.finalize();
};

/**
 * Builds the reference database from CC-CEDICT's text, in memory, on the pinned SQLite WASM build
 * the web app also reads it with. The same source gives the same bytes: entries are sorted by code
 * point, ids follow that order, and nothing records the time of the build.
 */
export const buildReferenceDb = async (source: BuildSource) => {
  const sqlite3 = await sqlite3InitModule();

  const db = new sqlite3.oo1.DB(":memory:");
  const { header, entries } = parse(source.text);

  db.exec(SCHEMA);

  db.transaction(() => {
    insertEntries(db, entries);

    const meta = {
      source: "CC-CEDICT",
      source_url: source.url,
      source_sha256: source.sha256,
      source_date: header.get("date") ?? "",
      license: "CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/",
      attribution:
        "CC-CEDICT, published by MDBG (https://www.mdbg.net/chinese/dictionary?page=cc-cedict). Changed for jin: Taiwan readings first, one entry per reading, classifiers split from meanings.",
      entries: String(entries.length),
    };

    for (const [key, value] of Object.entries(meta)) {
      db.exec({
        sql: "INSERT INTO meta (key, value) VALUES (?, ?)",
        bind: [key, value],
      });
    }

    db.exec("INSERT INTO meaning (meaning) VALUES ('rebuild')");

    db.exec("INSERT INTO meaning (meaning) VALUES ('optimize')");
  });

  db.exec("VACUUM");

  const bytes = sqlite3.capi.sqlite3_js_db_export(db);

  return { db, bytes, entries: entries.length };
};
