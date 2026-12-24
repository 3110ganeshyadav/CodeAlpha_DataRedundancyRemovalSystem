import {
  checkHeaders,
  checkRows,
  Problem,
  LIMIT,
  keyName,
  details,
  type Row,
  type Check,
  type Scan,
} from "./engine";

// Quoted commas, escaped quotes, CRLF, embedded newlines and UTF-8 BOM.
export function readCSV(source: string): Row[] {
  const text = source.replace(/^\uFEFF/, "");
  if (new TextEncoder().encode(text).length > 1048576)
    throw new Problem("Choose a CSV up to 1 MB.");
  if (text.includes("\u0000") || text.includes("\uFFFD"))
    throw new Problem("Save the file as UTF-8 CSV and try again.");
  let line: string[] = [],
    field = "",
    quoted = false,
    closed = false,
    started = false;
  let headers: string[] | undefined;
  const rows: Row[] = [];
  function cell() {
    if (line.length >= 20) throw new Problem("Use at most 20 columns.");
    line.push(field.trim());
    field = "";
    closed = false;
  }
  function end() {
    if (!started && !line.length && !field.trim()) {
      field = "";
      return;
    }
    cell();
    if (!headers) {
      headers = line;
      checkHeaders(line);
    } else {
      if (line.length !== headers.length)
        throw new Problem(
          `Data row ${rows.length + 1} has ${line.length} fields. Expected ${headers.length}. Check commas and quotes.`,
        );
      rows.push(Object.fromEntries(headers.map((h, i) => [h, line[i]])));
      if (rows.length > LIMIT)
        throw new Problem(
          "Split this CSV into files with at most 500 data rows.",
        );
    }
    line = [];
    started = false;
  }
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else field += c;
    } else if (c === ",") {
      cell();
      started = true;
    } else if (c === "\r" || c === "\n") {
      end();
      if (c === "\r" && text[i + 1] === "\n") i++;
    } else if (closed) {
      if (!/\s/u.test(c))
        throw new Problem(
          `Unexpected character after a closing quote near data row ${rows.length + 1}.`,
        );
    } else if (c === '"') {
      if (field.trim())
        throw new Problem(
          "A quote inside a field must be escaped with a second quote.",
        );
      field = "";
      quoted = true;
      started = true;
    } else field += c;
  }
  if (quoted) throw new Problem("A quoted cell is missing its closing quote.");
  end();
  checkRows(rows);
  return rows;
}
export function columns(rows: Row[]) {
  const fields = new Map<string, string>();
  for (const row of rows)
    for (const h of Object.keys(row)) {
      const k = keyName(h);
      if (!fields.has(k)) fields.set(k, h);
    }
  return [...fields.values()];
}
export const valueAt = (row: Row, h: string) => {
  const k = keyName(h);
  const actual = Object.keys(row).find((s) => keyName(s) === k);
  return actual ? row[actual] : "";
};
function safeCell(raw: string) {
  // Avoid active spreadsheet formulas. Preserve phone numbers, including +91.
  const clean =
    /^[\s\uFEFF]*[=+@\-＝＋＠－]/u.test(raw) && !/^\+[\d ().-]+$/.test(raw)
      ? "'" + raw
      : raw;
  return '"' + clean.replace(/"/g, '""') + '"';
}
export function toCSV(rows: Row[], checks?: Check[]) {
  if (!rows.length) throw new Problem("There are no records to export.");
  const head = columns(rows);
  const lines = [
    [...head, ...(checks ? ["Scan status", "Match details"] : [])]
      .map(safeCell)
      .join(","),
  ];
  for (const [i, r] of rows.entries()) {
    const data = new Map(Object.entries(r).map(([h, v]) => [keyName(h), v]));
    const cells = head.map((h) => data.get(keyName(h)) ?? "");
    if (checks) cells.push(checks[i].status, details(checks[i]));
    lines.push(cells.map(safeCell).join(","));
  }
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}
export const demoText = `Name,Email,Phone
Aarav Sharma,aarav@example.com,98765 43210
Priya Reddy,priya@example.com,98480 13245
Aarav Sharma,AARAV@example.com,+91 9876543210
Kiran Kumar,kiran@example.com,91234 56780
Kavya Rao,kavya@example.com,98480 13245
Rohit Verma,rohit@example,99887 76655
Ananya Nair,ananya@example.com,99002 23344
Vikram Singh,vikram@example.com,90908 87766
Priya Reddy,priya@example.com,9848013245
Meera Iyer,meera@example.com,87654 31209
Nikhil Das,nikhil@example.com,78901 23456
Kiran Kumar,kirank@example.com,95161 48883
Sai Teja,teja@example.com,98980 56565
Divya Patel,divya@example.com,78912 55550
Arjun Menon,arjun@example.com,95002 40159
Meera Iyer,meera@example.com,8765431209
Riya Shah,riya@example.com,97531 24680
Aditya Rao,aditya@example.com,79896 14152
Sana Khan,sana@example.com,87100 90070
Divya P,divya@example.com,78912 55550
Rahul Jain,rahul@example.com,98765 34455
Ananya Nair,ananya@example.com,9900223344
Neha Gupta,neha@example.com,98001 32324
Ishaan Roy,ishaan@example.com,77022 16543`;
export const sample = (): Scan => ({
  label: "students.csv",
  rows: readCSV(demoText),
  sample: true,
});
