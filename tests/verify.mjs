import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { build } from "esbuild";

const result = await build({
  stdin: {
    contents:
      'export * from "./core/engine";export * from "./core/csv";export * from "./core/cloud";export * from "./core/storage";',
    resolveDir: process.cwd(),
  },
  write: false,
  bundle: true,
  format: "esm",
  platform: "node",
});
const {
  mutate,
  empty,
  sample,
  readCSV,
  scanRows,
  counts,
  describe,
  toCSV,
  workspaceRequest,
  checkRows,
  offline,
} = await import(
  "data:text/javascript;base64," +
    Buffer.from(result.outputFiles[0].contents).toString("base64")
);
const first = sample(),
  seq = (rows, rev = 0, choices = {}) => ({
    kind: "save",
    rev,
    scan: { label: "test.csv", rows },
    choices,
  });
const scan = (rows, choices = {}) => scanRows(rows, [], choices);
test("Demo has 24 rows, 16 ready, 4 duplicates, 3 reviews and 1 invalid", () => {
  assert.deepEqual(counts(scan(first.rows)), {
    unique: 16,
    duplicate: 4,
    review: 3,
    invalid: 1,
  });
});
test("Normalize aliases, case, field ordering, spaces and +91 formats", () => {
  const alt = {
    Mobile: "+91 (98765) 43210",
    "Full Name": " Aarav    Sharma ",
    "Email ID": "AARAV@example.com",
  };
  assert.equal(scan([first.rows[0], alt])[1].status, "duplicate");
});
test("Same phone or name can be manually confirmed as distinct", () => {
  const s = scan(first.rows, { 4: "keep", 11: "keep" });
  assert.equal(s[4].status, "unique");
  assert.equal(s[11].status, "unique");
  assert.equal(s[4].choice, "keep");
  assert.equal(s[11].choice, "keep");
  assert.equal(scan(first.rows, { 4: "skip" })[4].status, "duplicate");
});
test("Changing decisions cannot override exact duplicates, reused email or ID", () => {
  const rows = [
    { ID: "001", Email: "a@example.com" },
    { ID: "001", Email: "b@example.com" },
    { ID: "003", Email: "a@example.com" },
    { ID: "001", Email: "a@example.com" },
  ];
  assert.deepEqual(
    scan(rows, { 1: "keep", 2: "keep", 3: "keep" }).map((x) => x.status),
    ["unique", "review", "review", "duplicate"],
  );
});
test("Invalid phone, empty email, empty row and malformed email are blocked", () => {
  for (const cells of [
    { Phone: "abc 1234567" },
    { Email: "", Name: "A" },
    { x: " " },
    { Email: "hello@example" },
  ])
    assert.ok(describe(cells).issue);
});
test("UTF-8 BOM, Telugu, quoted multiline fields, comma and escaped quotes", () => {
  const csv = '\uFEFFName,Notes\r\n"గణేష్","Hi, ""test""\nsecond"\r\n';
  const rows = readCSV(csv);
  assert.equal(rows[0].Notes, 'Hi, "test"\nsecond');
  assert.deepEqual(readCSV(toCSV(rows)), rows);
});
test("Refuse malformed CSV, ambiguous headers, invalid input and oversize files", () => {
  for (const csv of [
    "Name,Full name\nA,B",
    "a,b\n1",
    'a\n"unfinished',
    "name\n",
    "x,,y\n1,2,3",
    'p\nab"c',
    "__proto__\nvalue",
    "p\n" + "b".repeat(1050000),
  ])
    assert.throws(() => readCSV(csv));
  assert.throws(() => checkRows(Array(501).fill({ x: "a" })));
  assert.throws(() => checkRows([{ x: 12 }]));
});
test("Export contains just eligible rows and neutralizes formula cells", () => {
  const data = scan(first.rows)
    .filter((c) => c.status === "unique")
    .map((c) => c.cells);
  assert.equal(readCSV(toCSV(data)).length, 16);
  assert.match(toCSV([{ value: "=2+3" }]), /"'=2\+3"/);
  assert.equal(
    readCSV(toCSV(first.rows, scan(first.rows)))[2]["Scan status"],
    "duplicate",
  );
});
test("Generic CSV uses full-row matching and supports reordered columns", () => {
  assert.deepEqual(
    scan([
      { City: "Kochi", Course: "AI" },
      { Course: "ai", City: "kochi" },
      { City: "Kochi", Course: "ML" },
    ]).map((r) => r.status),
    ["unique", "duplicate", "unique"],
  );
});
test("Repeated import adds nothing, including manually verified rows", () => {
  const snapshot = mutate(empty(), seq(first.rows, 0, { 4: "keep" })).next;
  assert.equal(snapshot.entries.length, 17);
  assert.equal(counts(scanRows(first.rows, snapshot.entries)).unique, 0);
  assert.throws(() => mutate(snapshot, seq(first.rows, 1)), /No new/);
});
test("Stale revisions fail and undo affects exactly one batch", () => {
  const s = mutate(empty(), seq(first.rows)).next;
  assert.throws(() => mutate(s, seq(first.rows)), /another tab/);
  const q = mutate(s, seq([{ sku: "ABC" }], 1)).next;
  const last = mutate(q, { kind: "undo", rev: 2, batch: 1 }).next;
  assert.equal(last.entries.length, 1);
  assert.equal(last.entries[0].cells.sku, "ABC");
});

// This adapter executes the real migration and SQL, including transactions, in memory.
function fixture() {
  const sqlite = new DatabaseSync(":memory:");
  const migration = readdirSync("drizzle").find((x) => x.endsWith(".sql"));
  sqlite.exec(readFileSync("drizzle/" + migration, "utf8"));
  const db = {
    prepare(sql) {
      return {
        bind(...args) {
          return { sql, args };
        },
      };
    },
    async batch(items) {
      sqlite.exec("BEGIN");
      try {
        const results = items.map(({ sql, args }) => {
          const stmt = sqlite.prepare(sql);
          if (sql.startsWith("SELECT")) return { results: stmt.all(...args) };
          stmt.run(...args);
          return { results: [] };
        });
        sqlite.exec("COMMIT");
        return results;
      } catch (err) {
        sqlite.exec("ROLLBACK");
        throw err;
      }
    },
  };
  const call = (owner, op, custom = true) =>
    workspaceRequest(
      new Request(
        "https://example.test/api/workspace",
        op
          ? {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "X-ClearSift": custom ? "1" : "0",
              },
              body: JSON.stringify(op),
            }
          : {},
      ),
      db,
      owner,
    );
  return { call, sqlite };
}
test("Private API rejects missing identity and cross-site style writes", async () => {
  const { call } = fixture();
  assert.equal((await call(null)).status, 401);
  assert.equal((await call("a", seq(first.rows), false)).status, 403);
});
test("Cloud API reclassifies input, isolates workspaces and persists changes", async () => {
  const { call } = fixture();
  const s = await call(
    "one",
    seq(first.rows, 0, { 2: "keep", 5: "keep", 19: "keep" }),
  );
  assert.equal(s.status, 200);
  assert.equal((await s.json()).entries.length, 16);
  assert.equal((await (await call("two")).json()).entries.length, 0);
  assert.equal((await call("two", seq(first.rows))).status, 200);
  const a = await (await call("one")).json();
  assert.equal(a.entries.length, 16);
  assert.equal((await call("one", seq(first.rows, 1))).status, 400);
  const del = await call("one", {
    kind: "delete",
    rev: 1,
    id: a.entries[0].id,
  });
  assert.equal((await del.json()).entries.length, 15);
  const undo = await call("one", { kind: "undo", rev: 2, batch: 1 });
  assert.equal((await undo.json()).entries.length, 0);
  assert.equal((await (await call("two")).json()).entries.length, 16);
});
test("Two simultaneous submissions commit once and roll back the other", async () => {
  const { call } = fixture();
  const responses = await Promise.all([
    call("one", seq(first.rows)),
    call("one", seq(first.rows)),
  ]);
  assert.deepEqual(responses.map((r) => r.status).sort(), [200, 409]);
  const result = await (await call("one")).json();
  assert.equal(result.events.length, 1);
  assert.equal(result.entries.length, 16);
});
test("A database uniqueness constraint also rejects a bypassed duplicate", async () => {
  const { call, sqlite } = fixture();
  await call("a", seq(first.rows));
  assert.throws(
    () =>
      sqlite.exec(
        "INSERT INTO records SELECT owner,'different',batch,cells,fingerprint,email,external_id FROM records LIMIT 1",
      ),
    /UNIQUE/,
  );
});
test("Largest supported import, total record limit and bounded history", async () => {
  const { call } = fixture();
  for (let rev = 0; rev < 4; rev++) {
    const records = Array.from({ length: 500 }, (_, i) => ({
      id: String(rev * 500 + i),
    }));
    const r = await call("a", seq(records, rev));
    assert.equal(r.status, 200);
    assert.equal((await r.json()).entries.length, (rev + 1) * 500);
  }
  assert.equal((await call("a", seq([{ id: "extra" }], 4))).status, 400);
  const d = fixture();
  for (let j = 0; j < 51; j++)
    assert.equal((await d.call("b", seq([{ id: String(j) }], j))).status, 200);
  assert.equal((await (await d.call("b")).json()).events.length, 50);
});

test("Portable database survives reopen, rejects stale updates and reverses only its own batch", async () => {
  await import("fake-indexeddb/auto");
  const db = offline();
  assert.equal((await db.read()).entries.length, 0);
  const result = await db.update(seq(first.rows));
  assert.equal(result.entries.length, 16);
  const another = offline();
  assert.equal((await another.read()).entries.length, 16);
  await assert.rejects(another.update(seq(first.rows)), /another tab/);
  const clean = await db.update({ rev: 1, kind: "undo", batch: 1 });
  assert.equal(clean.entries.length, 0);
  assert.equal(clean.events[0].count, 16);
});

test("Offline app bundles its scripts, styles, font and sample data locally", () => {
  const app = readFileSync("START_HERE.html", "utf8");
  assert.match(app, /connect-src 'none'/);
  assert.match(app, /data:font\/woff2;base64/);
  assert.doesNotMatch(app, /<script\s+src=|<link[^>]*href="https?:/i);
  assert.match(app, /aarav@example.com/);
});

test("All three distributed CSV examples reproduce the walkthrough", () => {
  const file = (name) =>
    readCSV(readFileSync("examples/" + name + ".csv", "utf8"));
  const rows = file("students");
  assert.deepEqual(rows, first.rows);
  rows[5].Email = "rohit@example.com";
  const checked = mutate(empty(), seq(rows, 0, { 4: "keep" })).next;
  assert.equal(checked.entries.length, 18);
  assert.deepEqual(counts(scanRows(rows, checked.entries)), {
    unique: 0,
    duplicate: 22,
    review: 2,
    invalid: 0,
  });
  assert.deepEqual(counts(scanRows(file("follow-up"), checked.entries)), {
    unique: 1,
    duplicate: 2,
    review: 1,
    invalid: 1,
  });
  assert.deepEqual(counts(scan(file("products"))), {
    unique: 3,
    duplicate: 1,
    review: 1,
    invalid: 0,
  });
});
