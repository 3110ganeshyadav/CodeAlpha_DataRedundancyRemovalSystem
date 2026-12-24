import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  X,
  FileUp,
  FileSpreadsheet,
  Check as Tick,
  Copy,
  Download,
  TriangleAlert,
  FileCheck2,
  Pencil,
  FileText,
  FileSearch,
  CloudCheck,
  HardDrive,
  Info,
  Database,
} from "lucide-react";
import {
  checkRows,
  describe,
  details,
  keyName,
  type Scan,
  type Row,
  type Check,
  type Choice,
} from "../core/engine";
import { readCSV, demoText, sample, columns, valueAt } from "../core/csv";
import { Status } from "./Overview";

export function download(filename: string, text: string) {
  const url = URL.createObjectURL(
    new Blob([text], { type: "text/csv;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.download = filename;
  a.href = url;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
export function Dialog({
  title,
  close,
  children,
  wide,
  busy,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  wide?: boolean;
  busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => {
      el.close();
    };
  }, []);
  return (
    <dialog
      className={wide ? "wide" : ""}
      ref={ref}
      aria-labelledby="modal-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
      onClick={(e) => {
        if (e.target === ref.current && !busy) close();
      }}
    >
      <div className="modal-inner">
        <div className="modal-head">
          <h2 id="modal-title">{title}</h2>
          <button
            type="button"
            className="icon"
            aria-label="Close dialog"
            onClick={close}
            disabled={busy}
          >
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Warning({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="warning">
      <TriangleAlert size={18} />
      <div>{children}</div>
    </div>
  );
}
export function Action({
  title,
  desc,
  icon,
  onClick,
  disabled,
}: {
  title: string;
  desc: string;
  icon: ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className="option"
      onClick={onClick}
      disabled={disabled}
    >
      <span className="tile">{icon}</span>
      <span>
        <strong>{title}</strong>
        <small>{desc}</small>
      </span>
    </button>
  );
}
export function ImportBox({
  useScan,
  dirty,
}: {
  useScan: (s: Scan) => void;
  dirty: boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false),
    [error, setError] = useState(""),
    [draft, setDraft] = useState<Scan | null>(null);
  const [reading, setReading] = useState(false);
  const load = async (file?: File) => {
    if (!file || reading) return;
    setReading(true);
    setError("");
    setDraft(null);
    try {
      if (!/\.csv$/i.test(file.name))
        throw Error("Select a .csv file. Save Excel files as CSV UTF-8 first.");
      if (file.size > 1048576) throw Error("Files must be 1 MB or smaller.");
      const rows = readCSV(await file.text());
      setDraft({ label: file.name.slice(0, 160), rows });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setReading(false);
    }
  };
  return (
    <>
      <p>
        Choose a UTF-8 CSV with a header row. Use up to 500 rows and 20 columns
        per scan.
      </p>
      <input
        ref={ref}
        hidden
        type="file"
        accept=".csv,text/csv"
        onChange={(e) => {
          load(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <button
        className={"drop " + (over ? "over" : "")}
        disabled={reading}
        onClick={() => ref.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          load(e.dataTransfer.files[0]);
        }}
      >
        {draft ? <FileCheck2 size={32} /> : <FileUp size={32} />}
        <strong>
          {reading
            ? "Reading file…"
            : draft
              ? draft.label
              : "Drop a CSV here or browse"}
        </strong>
        <small>
          {draft
            ? `${draft.rows.length} rows · ${Object.keys(draft.rows[0]).length} columns · Change file`
            : "Maximum file size 1 MB"}
        </small>
      </button>
      {error && <Warning>{error}</Warning>}
      <p className="small">
        For contact matching, include <b>Name, Email, Phone</b>. Custom columns
        also work. Each email and ID must be unique.
      </p>
      <div className="split sample-links">
        <button
          className="link"
          disabled={reading}
          onClick={() => {
            setDraft(sample());
            setError("");
          }}
        >
          <FileSpreadsheet />
          Use sample data
        </button>
        <button
          className="link"
          onClick={() => download("students.csv", demoText)}
        >
          <Download />
          Sample CSV
        </button>
      </div>
      {dirty && (
        <Warning>
          Starting a scan replaces the current unsaved rows. Your database stays
          unchanged.
        </Warning>
      )}
      <div className="actions">
        <button
          className="btn primary"
          disabled={!draft || reading}
          onClick={() => draft && useScan(draft)}
        >
          <FileSearch />
          Scan file
        </button>
      </div>
    </>
  );
}
export function RowForm({
  initial,
  edit,
  cancel,
  apply,
}: {
  initial: Row;
  edit: boolean;
  cancel: () => void;
  apply: (r: Row) => void;
}) {
  const [row, setRow] = useState(initial),
    [error, setError] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const clean = Object.fromEntries(
          Object.entries(row).map(([h, v]) => [h, v.trim()]),
        );
        try {
          checkRows([clean]);
          const { issue } = describe(clean);
          if (issue) throw Error(issue);
          apply(clean);
        } catch (err) {
          setError((err as Error).message);
        }
      }}
    >
      <p>
        {edit
          ? "Changes apply to this scan only. Edited rows and later matches will be checked again."
          : "Check a new record against this scan and your saved records."}
      </p>
      <div className="form">
        {Object.entries(row).map(([h, v]) => {
          const k = keyName(h),
            required = ["name", "email", "id"].includes(k);
          return (
            <label key={h}>
              {h}
              {required && <span aria-hidden="true"> *</span>}
              <input
                autoComplete="off"
                required={required}
                maxLength={512}
                type="text"
                inputMode={
                  k === "email" ? "email" : k === "phone" ? "tel" : "text"
                }
                value={v}
                onChange={(e) => {
                  setError("");
                  setRow({ ...row, [h]: e.target.value });
                }}
              />
            </label>
          );
        })}
      </div>
      {error && <Warning>{error}</Warning>}
      <div className="actions">
        <button className="btn" type="button" onClick={cancel}>
          Cancel
        </button>
        <button className="btn primary" type="submit">
          <Tick />
          {edit ? "Update row" : "Add to scan"}
        </button>
      </div>
    </form>
  );
}
export function Fields({ row }: { row: Row }) {
  return (
    <dl className="fields">
      {Object.entries(row).map(([h, v]) => (
        <div key={h}>
          <dt>{h}</dt>
          <dd>{v || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
export function Compare({
  check,
  index,
  choose,
  edit,
}: {
  check: Check;
  index: number;
  choose: (v?: Choice) => void;
  edit: () => void;
}) {
  const [selected, setSelected] = useState(0);
  const matches = check.matches.filter(
    (m, i, a) => a.findIndex((x) => x.cells === m.cells) === i,
  );
  const m = matches[selected];
  return (
    <>
      <div className="info-line">
        <Status check={check} />
        {details(check)}
      </div>
      {m ? (
        <>
          {matches.length > 1 && (
            <div className="compare-tabs">
              {matches.map((it, i) => (
                <button
                  className={"btn compact " + (i === selected ? "dark" : "")}
                  key={i}
                  onClick={() => setSelected(i)}
                >
                  {it.key} match
                </button>
              ))}
            </div>
          )}
          <div className="compare">
            <div>
              <b>Row {index + 1}</b>
              <b>{m.index == null ? "Saved record" : "Row " + (m.index + 1)}</b>
            </div>
            {columns([check.cells, m.cells]).map((h) => {
              const same =
                describe(m.cells).values.get(keyName(h)) ===
                describe(check.cells).values.get(keyName(h));
              return (
                <div key={h} className={same ? "" : "different"}>
                  <small>{h}</small>
                  <span>{valueAt(check.cells, h) || "—"}</span>
                  <span>{valueAt(m.cells, h) || "—"}</span>
                </div>
              );
            })}
          </div>
          {check.choice ? (
            <p>You can undo this decision and compare the records again.</p>
          ) : check.status === "duplicate" ? (
            <p>
              All normalized fields match. This row will be excluded
              automatically.
            </p>
          ) : check.locked ? (
            <p>
              This email or ID is already in use. Correct the row or mark it as
              a duplicate.
            </p>
          ) : (
            <p>
              Do these belong to different people? Choose <b>Keep both</b> to
              confirm a false positive, or skip this row as a duplicate.
            </p>
          )}
        </>
      ) : (
        <>
          <Fields row={check.cells} />
          <p>
            {check.status === "invalid"
              ? "Correct the invalid fields before saving."
              : "This row is ready to save."}
          </p>
        </>
      )}
      <div className="actions">
        <button className="btn" onClick={edit}>
          <Pencil />
          Edit row
        </button>
        {check.choice ? (
          <button className="btn primary" onClick={() => choose()}>
            Undo decision
          </button>
        ) : (
          check.status === "review" && (
            <>
              <button className="btn dark" onClick={() => choose("skip")}>
                <Copy />
                Mark duplicate
              </button>
              {!check.locked && (
                <button className="btn primary" onClick={() => choose("keep")}>
                  <Tick />
                  Keep both
                </button>
              )}
            </>
          )
        )}
      </div>
    </>
  );
}
export function Help({ local, load }: { local: boolean; load: () => void }) {
  return (
    <>
      <div className="guide">
        <section>
          <FileSpreadsheet />
          <div>
            <b>Start with a CSV</b>
            <p>
              Choose Import CSV or add records manually. Name, email and ID are
              required when those columns appear. A phone number is optional.
            </p>
          </div>
        </section>
        <section>
          <Copy />
          <div>
            <b>Compare the matches</b>
            <p>
              Case, extra spaces and common Indian phone formats are normalized.
              A repeated row is excluded. Shared emails and IDs must be
              corrected or skipped.
            </p>
          </div>
        </section>
        <section>
          <FileText />
          <div>
            <b>Resolve possible matches</b>
            <p>
              Select a row to compare names and phone numbers. Confirm distinct
              people with Keep both. Fix invalid rows with Edit row.
            </p>
          </div>
        </section>
        <section>
          <Database />
          <div>
            <b>Save and export</b>
            <p>
              Only unique and verified rows are added. Save to the database or
              export just the clean rows. Scan again to check for duplicates
              against saved records.
            </p>
          </div>
        </section>
      </div>
      <p className="small info-line">
        <Info />
        {local
          ? "Offline data stays in this browser. Export it before clearing browser storage."
          : "Scans stay in this tab until you save. During save, the server checks the batch again."}
      </p>
      <div className="actions">
        <button
          className="btn"
          onClick={() => download("students.csv", demoText)}
        >
          <Download />
          Sample CSV
        </button>
        <button className="btn primary" onClick={load}>
          <FileUp />
          Import CSV
        </button>
      </div>
    </>
  );
}
export function About({ local, count }: { local: boolean; count: number }) {
  return (
    <>
      <div className="info-line">
        {local ? <HardDrive /> : <CloudCheck />}
        <b>{local ? "Offline workspace" : "Private cloud workspace"}</b>
      </div>
      <p>
        {local
          ? "Records stay in this browser on this device. They do not sync with the cloud version."
          : "Saved records are stored in Cloudflare D1 for your signed-in workspace. Files are parsed in the browser."}
      </p>
      <p className="small">
        {count.toLocaleString("en-IN")} of 2,000 records used
      </p>
      <div className="capacity">
        <i style={{ width: Math.min(100, count / 20) + "%" }} />
      </div>
      <p className="small">
        ClearSift · Data Redundancy Removal System
        <br />
        Ganesh Yadav · CodeAlpha Cloud Computing
      </p>
    </>
  );
}
