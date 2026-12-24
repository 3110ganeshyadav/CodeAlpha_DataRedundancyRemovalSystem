"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ScanLine,
  Database,
  History as HistoryIcon,
  CloudCheck,
  HardDrive,
  CircleHelp,
  Plus,
  Upload,
  FileSpreadsheet,
  Download,
  ChevronDown,
  CloudUpload,
  Check as Tick,
  Trash2,
  RefreshCw,
  FileText,
  X,
  Undo2,
  CheckCheck,
  LoaderCircle,
  FileCheck2,
  FileX2,
  FileSearch,
  FolderOpen,
} from "lucide-react";
import {
  checkRows,
  scanRows,
  counts,
  empty,
  rev,
  Problem,
  LIMIT,
  type Group,
  type Choice,
  type Choices,
  type Scan,
  type Snapshot,
  type Row,
  type Check,
  type Mutation,
} from "../core/engine";
import { toCSV, sample, demoText } from "../core/csv";
import type { Store } from "../core/storage";
import { Logo, Overview } from "./Overview";
import { Records, History, Empty } from "./Records";
import {
  Dialog,
  Warning,
  Action,
  RowForm,
  ImportBox,
  Compare,
  Fields,
  Help,
  About,
  download,
} from "./Dialogs";

type Page = "scan" | "data" | "history";
const nav = [
  {
    id: "scan",
    label: "Scanner",
    icon: ScanLine,
    title: "Duplicate scanner",
    desc: "Find duplicates and review matches before saving your records.",
  },
  {
    id: "data",
    label: "Database",
    icon: Database,
    title: "Database",
    desc: "Search and export your verified records.",
  },
  {
    id: "history",
    label: "History",
    icon: HistoryIcon,
    title: "History",
    desc: "View your last 50 database changes and undo imports.",
  },
] as const;
const titles = {
  load: "Import CSV",
  add: "Add record",
  help: "How ClearSift works",
  profile: "Your workspace",
  edit: "Edit row",
  inspect: "Compare records",
  detail: "Saved record",
  save: "Save verified records",
  clear: "Clear this scan?",
  file: "Scan options",
  export: "Export CSV",
  remove: "Delete record?",
  undo: "Undo import?",
};
type Tool = keyof typeof titles;
const sentence = (n: number) => (n === 1 ? "1 record" : n + " records");
const filename = (name: string) =>
  name.replace(/\.csv$/i, "").replace(/[^\p{L}\p{N}._-]+/gu, "_");
const message = (e: unknown) =>
  e instanceof Error ? e.message : "Please try again.";

export default function Workspace({ store }: { store: Store }) {
  const local = store.mode === "offline";
  const [view, setView] = useState<Page>("scan"),
    [modal, setModal] = useState<Tool | null>(null);
  const [snapshot, setSnapshot] = useState<Snapshot>(empty),
    [scan, setScan] = useState<Scan | null>(sample);
  const [filter, setFilter] = useState<Group | "all">("all"),
    [choices, setChoices] = useState<Choices>({});
  const [index, setIndex] = useState(0),
    [batch, setBatch] = useState(0);
  const [ready, setReady] = useState(false),
    [busy, setBusy] = useState(true);
  const [fault, setFault] = useState(""),
    [error, setError] = useState(""),
    [note, setNote] = useState("");
  const [dirty, setDirty] = useState(false),
    [include, setInclude] = useState(false);
  const [epoch, setEpoch] = useState(0);
  const [receipt, setReceipt] = useState<{ label: string; rows: Row[] } | null>(
    null,
  );
  const first = useRef(true);
  const current = nav.find((n) => n.id === view)!;
  const rows = scan?.rows ?? [],
    { entries, events } = snapshot;
  const checked = useMemo(
    () => scanRows(scan?.rows ?? [], entries, choices),
    [scan, entries, choices],
  );
  const saved = useMemo(
    () =>
      entries.map((e): Check => ({
        cells: e.cells,
        status: "unique",
        matches: [],
      })),
    [entries],
  );
  const stats = counts(checked),
    clean = checked.filter((r) => r.status === "unique").map((r) => r.cells);
  const excluded = rows.length - stats.unique,
    remaining = entries.filter((e) => e.batch === batch).length;
  const highlight = checked[index];
  const fromScan = view === "scan",
    fresh = !fromScan || !scan || (scan.sample && !dirty && !include);
  const canAdd = fresh || rows.length < LIMIT;
  function show(t: Tool | null) {
    setError("");
    setModal(t);
    if (t === "add") setInclude(false);
  }
  function goto(p: Page) {
    setView(p);
    setFilter("all");
    setNote("");
    show(null);
  }
  function replace(s: Scan | null) {
    setScan(s);
    setDirty(!!s && !s.sample);
    setReceipt(null);
    setEpoch((n) => n + 1);
    setChoices({});
    goto("scan");
  }
  function info(s: string) {
    setNote(s);
  }
  useEffect(() => {
    if (note) {
      const id = setTimeout(() => setNote(""), 4800);
      return () => clearTimeout(id);
    }
  }, [note]);
  async function refresh() {
    setBusy(true);
    setFault("");
    try {
      const state = await store.read();
      setSnapshot(state);
      if (rev(state) !== rev(snapshot)) {
        setChoices({});
        setReceipt(null);
      }
      setReady(true);
      setEpoch((n) => n + 1);
      if (first.current) {
        if (state.entries.length) {
          setScan(null);
          setView("data");
        }
        first.current = false;
      } else {
        setFilter("all");
        info("Database refreshed. Scan matches were checked again.");
      }
    } catch (e) {
      setReady(false);
      setFault(message(e));
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  async function commit(op: Mutation) {
    if (busy || !ready) return;
    setBusy(true);
    setError("");
    try {
      const result = await store.update(op);
      setSnapshot(result);
      setChoices({});
      setEpoch((n) => n + 1);
      setFilter("all");
      show(null);
      if (op.kind === "save") {
        setDirty(stats.invalid + stats.review > 0);
        setReceipt({ label: op.scan.label, rows: clean });
        setNote("");
      } else {
        setReceipt(null);
        info(sentence(result.events[0].count) + " removed from your database.");
      }
    } catch (e) {
      if (e instanceof Problem && e.status === 409) {
        show(null);
        setReady(false);
        setFault(e.message);
      } else setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  function decide(choice?: Choice) {
    const next = Object.fromEntries(
      Object.entries(choices).filter(([k]) => Number(k) < index),
    ) as Choices;
    if (choice) next[index] = choice;
    const reset = Object.keys(choices).some((k) => Number(k) > index);
    setChoices(next);
    setDirty(true);
    show(null);
    info(
      (choice === "keep"
        ? "Confirmed as distinct."
        : choice === "skip"
          ? "Row marked as a duplicate."
          : "Decision undone.") +
        (reset ? " Later decisions were reset for a fresh check." : ""),
    );
  }
  function updateRow(r: Row) {
    if (modal === "edit" && scan) {
      const next = rows.map((item, i) => (i === index ? r : item));
      checkRows(next);
      setScan({ ...scan, rows: next });
      setChoices(
        Object.fromEntries(
          Object.entries(choices).filter(([k]) => Number(k) < index),
        ),
      );
      show(null);
      setFilter("all");
      setDirty(true);
      info("Row updated. Later matches were checked again.");
    } else {
      if (fresh) {
        replace({ label: "Manual entries", rows: [r] });
      } else if (scan) {
        const next = [...rows, r];
        checkRows(next);
        setScan({ ...scan, rows: next });
        setDirty(true);
        show(null);
        setFilter("all");
      }
      const status = scanRows(
        fresh ? [r] : [...rows, r],
        entries,
        fresh ? {} : choices,
      ).at(-1)!.status;
      info(
        status === "duplicate"
          ? "Duplicate found. This record will not be saved."
          : status === "review"
            ? "Possible match. Open Needs review to compare."
            : "Record checked. Save it when you’re ready.",
      );
    }
  }
  function exportFile(name: string, data: Row[], report?: Check[]) {
    download(name, toCSV(data, report));
    show(null);
    info("CSV prepared for download.");
  }
  const addHeaders = Object.fromEntries(
    Object.keys(
      !fresh && rows[0] ? rows[0] : { Name: "", Email: "", Phone: "" },
    ).map((h) => [h, ""]),
  );
  const close = () => show(null);
  const add = () => show("add"),
    upload = () => show("load");
  const saveLabel = "Save " + sentence(stats.unique);
  const toolbar = (
    <div className="actions">
      <button className="btn" disabled={busy || !canAdd} onClick={add}>
        <Plus />
        Add record
      </button>
      <button className="btn primary" disabled={busy} onClick={upload}>
        <Upload />
        Import CSV
      </button>
    </div>
  );
  const checkTitle =
    modal === "inspect" && highlight
      ? highlight.matches.length
        ? "Compare records"
        : "Row " + (index + 1)
      : modal
        ? titles[modal]
        : "";
  return (
    <>
      <header className="top">
        <div className="wrap navbar">
          <button
            className="brand-button"
            onClick={() => goto("scan")}
            aria-label="ClearSift scanner"
          >
            <Logo />
          </button>
          <nav>
            {nav.map(({ id, icon: Icon, label }) => (
              <button
                key={id}
                aria-current={view === id ? "page" : undefined}
                onClick={() => goto(id)}
              >
                <Icon />
                {label}
              </button>
            ))}
          </nav>
          <div className="tools">
            <button
              className="sync"
              onClick={() => void refresh()}
              disabled={busy}
              title="Refresh database"
              aria-label="Refresh database"
            >
              {busy ? (
                <LoaderCircle className="spin" />
              ) : fault ? (
                <RefreshCw />
              ) : local ? (
                <HardDrive />
              ) : (
                <CloudCheck />
              )}
              <span>
                {busy
                  ? "Connecting…"
                  : fault
                    ? "Reconnect"
                    : local
                      ? "Local database"
                      : "Cloud connected"}
              </span>
            </button>
            <span className="divider" />
            <button
              className="icon"
              aria-label="How it works"
              title="How it works"
              onClick={() => show("help")}
            >
              <CircleHelp size={21} />
            </button>
            <button
              className="user"
              onClick={() => show("profile")}
              aria-label="Your workspace"
            >
              GY
            </button>
          </div>
        </div>
      </header>
      <main className="wrap main">
        <div className="heading">
          <div>
            <h1>{current.title}</h1>
            <p>{current.desc}</p>
          </div>
          {fromScan && scan ? (
            toolbar
          ) : view === "data" && entries.length ? (
            <div className="actions">
              <button
                className="btn"
                onClick={() =>
                  exportFile(
                    "clearsift-records.csv",
                    entries.map((e) => e.cells),
                  )
                }
              >
                <Download />
                Export CSV
              </button>
              <button className="btn primary" onClick={() => goto("scan")}>
                <ScanLine />
                Open scanner
              </button>
            </div>
          ) : null}
        </div>
        {fault && (
          <div className="notice trouble" role="alert">
            <span>{fault} Saving is disabled until you reconnect.</span>
            <button className="link" onClick={() => void refresh()}>
              <RefreshCw />
              Reconnect
            </button>
          </div>
        )}
        {fromScan && receipt && (
          <div role="status" className="notice">
            <CheckCheck />
            <div>
              <b>{sentence(receipt.rows.length)} saved.</b> Matching rows now
              count as duplicates.
            </div>
            <button className="link" onClick={() => goto("data")}>
              View database
            </button>
            <button
              className="icon"
              aria-label="Dismiss"
              onClick={() => setReceipt(null)}
            >
              <X size={18} />
            </button>
          </div>
        )}
        {fromScan && scan && (
          <>
            <Overview
              stats={stats}
              filter={filter}
              onFilter={(f) => {
                setFilter(f);
                setEpoch((n) => n + 1);
              }}
            />
            <section className="panel" aria-label="Scan results">
              <div className="bar">
                <button
                  className="file"
                  onClick={() => show("file")}
                  title="Scan options"
                >
                  <span className="tile">
                    <FileSpreadsheet size={21} />
                  </span>
                  <strong>{scan.label}</strong>
                  {scan.sample && <span className="tag">Sample data</span>}
                  <ChevronDown size={16} />
                </button>
                <div className="actions">
                  <button
                    className="btn compact"
                    onClick={() => show("export")}
                  >
                    <Download />
                    Export CSV
                  </button>
                  <button
                    className="btn compact dark"
                    disabled={!stats.unique || !ready || busy}
                    onClick={() => show("save")}
                  >
                    {local ? <Database /> : <CloudUpload />}
                    {stats.unique ? saveLabel : "No new records"}
                  </button>
                </div>
              </div>
              <Records
                key={epoch}
                checks={checked}
                filter={filter}
                onFilter={setFilter}
                events={events}
                open={(i) => {
                  setIndex(i);
                  show(checked[i].status === "invalid" ? "edit" : "inspect");
                }}
              />
            </section>
          </>
        )}
        {fromScan && !scan && (
          <section className="panel">
            <Empty
              add={add}
              upload={upload}
              example={() => replace(sample())}
            />
          </section>
        )}
        {view === "data" && (
          <section className="panel">
            {entries.length ? (
              <Records
                key={epoch}
                db={entries}
                checks={saved}
                events={events}
                open={(i) => {
                  setIndex(i);
                  show("detail");
                }}
                filter="all"
                onFilter={() => {}}
              />
            ) : (
              <Empty
                db
                add={add}
                upload={upload}
                example={() => goto("scan")}
              />
            )}
          </section>
        )}
        {view === "history" && (
          <section className="panel">
            <History
              snapshot={snapshot}
              undo={(n) => {
                setBatch(n);
                show("undo");
              }}
              open={() => goto("scan")}
            />
          </section>
        )}
        <footer>
          <span>
            ClearSift <span>·</span> Data Redundancy Removal System
          </span>
          <button className="link" onClick={() => show("help")}>
            <CircleHelp />
            How it works
          </button>
        </footer>
      </main>
      {note && !modal && (
        <div className="toast" role="status">
          <Tick size={18} />
          {note}
          <button aria-label="Dismiss notification" onClick={() => setNote("")}>
            <X size={16} />
          </button>
        </div>
      )}
      {modal && (
        <Dialog
          key={modal}
          title={checkTitle}
          close={close}
          busy={busy}
          wide={modal === "inspect" && !!highlight?.matches.length}
        >
          {error && <Warning>{error}</Warning>}
          {modal === "load" && <ImportBox useScan={replace} dirty={dirty} />}
          {modal === "profile" && (
            <About count={entries.length} local={local} />
          )}
          {modal === "help" && <Help local={local} load={upload} />}
          {modal === "file" && scan && (
            <>
              <p>
                {scan.label} · {rows.length} rows ·{" "}
                {Object.keys(rows[0]).length} columns
              </p>
              <Action
                title="Import another CSV"
                desc="Choose a new file or sample data"
                icon={<FolderOpen />}
                onClick={upload}
              />
              <Action
                title="Download sample file"
                desc="Get the 24-row practice dataset"
                icon={<FileSpreadsheet />}
                onClick={() => {
                  download("students.csv", demoText);
                  close();
                }}
              />
              <Action
                title="Clear scan"
                desc="Remove this preview and start fresh"
                icon={<FileX2 />}
                onClick={() => show("clear")}
              />
            </>
          )}
          {modal === "clear" && (
            <>
              <p>
                Unsaved rows and review decisions will be cleared. Saved records
                will stay in the database.
              </p>
              <div className="actions">
                <button className="btn" onClick={close}>
                  Cancel
                </button>
                <button className="btn dark" onClick={() => replace(null)}>
                  Clear scan
                </button>
              </div>
            </>
          )}
          {modal === "add" && (
            <>
              {fromScan && scan?.sample && !dirty && (
                <label className="check">
                  <input
                    type="checkbox"
                    checked={include}
                    onChange={(e) => setInclude(e.target.checked)}
                  />
                  Include current sample rows
                </label>
              )}
              {!fromScan && dirty && (
                <Warning>
                  This starts a fresh scan and replaces unsaved rows.
                </Warning>
              )}
              <RowForm
                key={String(include)}
                initial={addHeaders}
                edit={false}
                cancel={close}
                apply={updateRow}
              />
            </>
          )}
          {modal === "edit" && highlight && (
            <>
              {highlight.issue && <Warning>{highlight.issue}</Warning>}
              <RowForm
                initial={highlight.cells}
                edit
                cancel={close}
                apply={updateRow}
              />
            </>
          )}
          {modal === "inspect" && highlight && (
            <Compare
              check={highlight}
              index={index}
              choose={decide}
              edit={() => show("edit")}
            />
          )}
          {modal === "export" && scan && (
            <>
              <p>
                Exports include the whole scan, regardless of your search or
                filter.
              </p>
              <Action
                title="Clean CSV"
                desc={sentence(clean.length) + " ready to save"}
                icon={<FileCheck2 />}
                disabled={!clean.length}
                onClick={() =>
                  exportFile(filename(scan.label) + "-clean.csv", clean)
                }
              />
              {receipt && (
                <Action
                  title="Last saved batch"
                  desc={
                    sentence(receipt.rows.length) + " added on the last save"
                  }
                  icon={<Database />}
                  onClick={() =>
                    exportFile(
                      filename(receipt.label) + "-saved.csv",
                      receipt.rows,
                    )
                  }
                />
              )}
              <Action
                title="Scan report"
                desc={rows.length + " rows with status and match details"}
                icon={<FileSearch />}
                onClick={() =>
                  exportFile(
                    filename(scan.label) + "-report.csv",
                    rows,
                    checked,
                  )
                }
              />
              <Action
                title="All current rows"
                desc="Include your edits and any flagged records"
                icon={<FileText />}
                onClick={() =>
                  exportFile(filename(scan.label) + "-all.csv", rows)
                }
              />
            </>
          )}
          {modal === "save" && scan && (
            <>
              <p>
                Add <b>{sentence(stats.unique)}</b> from {scan.label} to your{" "}
                {local ? "local" : "private cloud"} database?{" "}
                {excluded > 0 && `${excluded} flagged rows will be excluded.`}
              </p>
              <div className="breakdown">
                {[
                  ["Ready to save", stats.unique],
                  ["Duplicates", stats.duplicate],
                  ["Needs review", stats.review],
                  ["Invalid", stats.invalid],
                ].map(([k, n]) => (
                  <div key={k}>
                    <span>{k}</span>
                    <b>{n}</b>
                  </div>
                ))}
              </div>
              {scan.sample && (
                <p className="sample-note">
                  This scan includes sample data. You can undo the import from
                  History.
                </p>
              )}
              {!local && (
                <p className="small">
                  The server rechecks the entire scan and stores only approved
                  records and an import summary.
                </p>
              )}
              <div className="actions">
                <button className="btn" onClick={close} disabled={busy}>
                  Cancel
                </button>
                <button
                  disabled={busy}
                  className="btn primary"
                  onClick={() =>
                    void commit({
                      kind: "save",
                      rev: rev(snapshot),
                      scan,
                      choices,
                    })
                  }
                >
                  <Database />
                  {busy ? "Saving…" : saveLabel}
                </button>
              </div>
            </>
          )}
          {modal === "detail" && entries[index] && (
            <>
              <Fields row={entries[index].cells} />
              <p className="small">Import #{entries[index].batch}</p>
              <div className="actions">
                <button className="btn danger" onClick={() => show("remove")}>
                  <Trash2 />
                  Delete record
                </button>
                <button className="btn dark" onClick={close}>
                  Done
                </button>
              </div>
            </>
          )}
          {modal === "remove" && entries[index] && (
            <>
              <p>
                Permanently delete this record from your database? Any matching
                rows in the open scan will be checked again.
              </p>
              <Fields row={entries[index].cells} />
              <div className="actions">
                <button className="btn" disabled={busy} onClick={close}>
                  Cancel
                </button>
                <button
                  className="btn danger"
                  disabled={busy}
                  onClick={() =>
                    void commit({
                      kind: "delete",
                      rev: rev(snapshot),
                      id: entries[index].id,
                    })
                  }
                >
                  <Trash2 />
                  Delete record
                </button>
              </div>
            </>
          )}
          {modal === "undo" && (
            <>
              <p>
                Remove {sentence(remaining)} from import #{batch} (
                {events.find((e) => e.seq === batch)?.label})? Records from
                other imports will stay in the database. This cannot be undone.
              </p>
              <div className="actions">
                <button className="btn" disabled={busy} onClick={close}>
                  Cancel
                </button>
                <button
                  className="btn danger"
                  disabled={busy}
                  onClick={() =>
                    void commit({ kind: "undo", batch, rev: rev(snapshot) })
                  }
                >
                  <Undo2 />
                  Remove {sentence(remaining)}
                </button>
              </div>
            </>
          )}
        </Dialog>
      )}
    </>
  );
}
