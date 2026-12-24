/** Shared, deterministic matching policy. The cloud recalculates every decision. */
export type Row = Record<string, string>;
export type Choice = "keep" | "skip";
export type Choices = Record<number, Choice>;
export type Group = "unique" | "duplicate" | "review" | "invalid";
export type Stats = Record<Group, number>;
export type Entry = { id: string; batch: number; cells: Row };
export type Log = {
  seq: number;
  time: string;
  label: string;
  kind: "save" | "delete" | "undo";
  count: number;
  stats?: Stats;
  kept?: number;
};
export type Snapshot = { entries: Entry[]; events: Log[] };
export type Scan = { label: string; rows: Row[]; sample?: boolean };
export type Mutation =
  | { kind: "save"; rev: number; scan: Scan; choices: Choices }
  | { kind: "delete"; rev: number; id: string }
  | { kind: "undo"; rev: number; batch: number };
export type Match = { cells: Row; index?: number; key: string };
export type Check = {
  status: Group;
  cells: Row;
  issue?: string;
  matches: Match[];
  locked?: boolean;
  choice?: Choice;
};
export const LIMIT = 500,
  CAPACITY = 2000,
  MAX_COLUMNS = 20;
export const empty = (): Snapshot => ({ entries: [], events: [] });
export const rev = (s: Snapshot) => s.events[0]?.seq ?? 0;
export class Problem extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}
const aliases: Record<string, string[]> = {
  name: ["name", "full name", "student name", "customer name", "contact name"],
  email: ["email", "e mail", "email id", "email address", "mail id"],
  phone: [
    "phone",
    "mobile",
    "phone number",
    "mobile number",
    "contact number",
    "phone no",
    "mobile no",
    "telephone",
  ],
  id: [
    "id",
    "record id",
    "student id",
    "roll no",
    "roll number",
    "registration number",
    "student roll no",
    "customer id",
  ],
};
const short = (s: string) =>
  s.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase();
export function keyName(s: string) {
  const h = short(s)
    .replace(/[_.-]+/g, " ")
    .replace(/ +/g, " ")
    .trim();
  return Object.keys(aliases).find((k) => aliases[k].includes(h)) ?? h;
}
export function checkHeaders(headers: string[]) {
  if (!headers.length || headers.length > MAX_COLUMNS)
    throw new Problem("Use 1 to 20 columns with a header row.");
  const names = headers.map(keyName);
  if (
    headers.some(
      (v, i) =>
        !names[i] ||
        v.length > 60 ||
        /[\u0000-\u001F]/.test(v) ||
        ["__proto__", "constructor", "prototype"].includes(short(v)),
    )
  )
    throw new Problem("Use a short, non-empty title for every column.");
  if (new Set(names).size !== names.length)
    throw new Problem(
      "Two columns have the same meaning. Use one column per field, e.g. Phone or Mobile.",
    );
}
export function checkRows(rows: Row[]) {
  if (!Array.isArray(rows) || !rows.length || rows.length > LIMIT)
    throw new Problem("Choose a file with 1 to 500 data rows.");
  for (const [i, r] of rows.entries()) {
    if (!r || typeof r !== "object" || Array.isArray(r))
      throw new Problem("A row is malformed.");
    checkHeaders(Object.keys(r));
    if (
      Object.values(r).some(
        (v) =>
          typeof v !== "string" ||
          v.length > 512 ||
          /[\u0000-\u0008\u000b\u000c\u000e-\u001F]/.test(v),
      ) ||
      new TextEncoder().encode(JSON.stringify(r)).length > 1500
    )
      throw new Problem(
        `Row ${i + 1} has invalid characters or is too long. Use up to 512 characters per cell and 1,500 bytes per row.`,
      );
  }
}
const phone = (s: string) => {
  let d = s.replace(/[^\d]/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  if (d.length === 11 && d[0] === "0") d = d.slice(1);
  return d;
};
export function describe(r: Row) {
  const values = new Map<string, string>();
  let issue = "";
  for (const [head, raw] of Object.entries(r)) {
    const key = keyName(head);
    let v = short(raw);
    if (!v) {
      if (["name", "id", "email"].includes(key))
        issue ||= `${head} is required.`;
      continue;
    }
    if (
      key === "email" &&
      (!/^[^\s@,]+@[^\s@.,]+(\.[^\s@.,]+)+$/u.test(v) ||
        v.includes("..") ||
        v.length > 254)
    )
      issue ||= "Invalid email format.";
    if (key === "phone") {
      if (
        !/^\+?[\d ()\-.]+$/.test(v) ||
        !/^\d{7,15}$/.test(v.replace(/\D/g, ""))
      )
        issue ||= "Use a phone number with 7–15 digits.";
      v = phone(v);
      if (v.length < 7) issue ||= "This phone number is too short.";
    }
    values.set(key, v);
  }
  if (!values.size) issue = "The row is empty.";
  const fingerprint = JSON.stringify(
    [...values].sort(([a], [b]) => (a === b ? 0 : a < b ? -1 : 1)),
  );
  return {
    values,
    fingerprint,
    issue,
    email: values.get("email") ?? null,
    externalId: values.get("id") ?? null,
  };
}
export function scanRows(
  rows: Row[],
  entries: Entry[],
  choices: Choices = {},
): Check[] {
  const exact = new Map<string, Match>();
  const indexes = new Map<string, Map<string, Match>>();
  const keys = ["id", "email", "phone", "name"];
  for (const k of keys) indexes.set(k, new Map());
  function remember(
    cells: Row,
    d: ReturnType<typeof describe>,
    index?: number,
  ) {
    exact.set(d.fingerprint, { cells, index, key: "All fields" });
    for (const k of keys) {
      const v = d.values.get(k),
        m = indexes.get(k)!;
      if (v && !m.has(v))
        m.set(v, {
          cells,
          index,
          key: k === "id" ? "ID" : k[0].toUpperCase() + k.slice(1),
        });
    }
  }
  for (const e of entries) remember(e.cells, describe(e.cells));
  return rows.map((cells, index): Check => {
    const d = describe(cells);
    if (d.issue)
      return { status: "invalid", cells, issue: d.issue, matches: [] };
    const existing = exact.get(d.fingerprint);
    if (existing)
      return { status: "duplicate", cells, matches: [existing], locked: true };
    const matches = keys
      .map((k) => indexes.get(k)!.get(d.values.get(k) ?? ""))
      .filter((m): m is Match => !!m);
    if (matches.length) {
      const locked = matches.some((m) => m.key === "ID" || m.key === "Email");
      if (choices[index] === "skip")
        return { status: "duplicate", matches, cells, choice: "skip", locked };
      if (locked || choices[index] !== "keep")
        return { status: "review", cells, matches, locked };
      remember(cells, d, index);
      return { status: "unique", cells, matches, choice: "keep" };
    }
    remember(cells, d, index);
    return { status: "unique", cells, matches: [] };
  });
}
export function counts(checks: Check[]) {
  const s: Stats = { unique: 0, duplicate: 0, review: 0, invalid: 0 };
  for (const c of checks) s[c.status]++;
  return s;
}
export function details(c: Check) {
  if (c.issue) return c.issue;
  if (c.choice === "keep") return "Verified as distinct";
  if (c.choice === "skip") return "Marked as duplicate";
  if (!c.matches.length) return "No match";
  const m = c.matches[0],
    where = m.index == null ? "database" : `row ${m.index + 1}`;
  return m.key === "All fields"
    ? `Matches ${where}`
    : `${m.key} matches ${where}`;
}
export function mutate(snapshot: Snapshot, op: Mutation) {
  if (!op || op.rev !== rev(snapshot))
    throw new Problem(
      "Data changed in another tab. Refresh and review your scan again.",
      409,
    );
  const seq = op.rev + 1,
    time = new Date().toISOString();
  let event: Log,
    additions: Entry[] = [];
  let retained = snapshot.entries;
  if (op.kind === "save") {
    if (
      !op.scan ||
      typeof op.scan.label !== "string" ||
      op.scan.label.length > 160 ||
      !op.scan.label.trim() ||
      !op.choices ||
      typeof op.choices !== "object" ||
      Array.isArray(op.choices)
    )
      throw new Problem("Invalid import request.");
    checkRows(op.scan.rows);
    const checked = scanRows(op.scan.rows, snapshot.entries, op.choices);
    const valid = checked.filter((c) => c.status === "unique");
    if (!valid.length) throw new Problem("No new verified records to save.");
    if (valid.length + retained.length > CAPACITY)
      throw new Problem(
        "Your database can hold 2,000 records. Export and remove an earlier batch first.",
      );
    additions = valid.map((c) => ({
      id: crypto.randomUUID(),
      batch: seq,
      cells: c.cells,
    }));
    event = {
      seq,
      time,
      label: op.scan.label.trim(),
      kind: "save",
      count: valid.length,
      stats: counts(checked),
      kept: valid.filter((c) => c.choice === "keep").length,
    };
  } else if (op.kind === "undo" || op.kind === "delete") {
    retained = retained.filter((e) =>
      op.kind === "delete" ? e.id !== op.id : e.batch !== op.batch,
    );
    const count = snapshot.entries.length - retained.length;
    if (!count)
      throw new Problem("Those records are no longer available.", 409);
    event = {
      seq,
      time,
      label:
        op.kind === "delete"
          ? "Record deleted"
          : `Reversed import #${op.batch}`,
      count,
      kind: op.kind,
    };
  } else throw new Problem("Unknown operation.");
  return {
    next: {
      entries: [...additions, ...retained],
      events: [event, ...snapshot.events].slice(0, 50),
    },
    event,
    additions,
  };
}
