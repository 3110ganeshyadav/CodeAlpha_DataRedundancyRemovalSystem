import { useState } from "react";
import { useMemo } from "react";
import {
  Search,
  X,
  ChevronLeft,
  ChevronRight,
  Eye,
  SquarePen,
  FileSearch,
  History as HistoryIcon,
  Undo2,
  Database,
  Trash2,
  Plus,
  FileSpreadsheet,
  Upload,
} from "lucide-react";
import { Avatar, Status, groups, labels } from "./Overview";
import {
  keyName,
  details,
  type Check,
  type Group,
  type Snapshot,
  type Entry,
  type Log,
} from "../core/engine";
import { columns, valueAt } from "../core/csv";

function stamp(iso: string, dateOnly = false) {
  const date = new Date(iso);
  return (
    date.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }) +
    (dateOnly
      ? ""
      : " · " +
        date.toLocaleTimeString("en-IN", {
          hour: "numeric",
          minute: "2-digit",
        }))
  );
}
export function Records({
  checks,
  filter,
  onFilter,
  open,
  db,
  events,
}: {
  checks: Check[];
  filter: Group | "all";
  onFilter: (f: Group | "all") => void;
  open: (i: number) => void;
  db?: Entry[];
  events: Log[];
}) {
  const [query, setQuery] = useState(""),
    [page, setPage] = useState(0);
  const pass = checks
    .map((c, i) => ({ c, i }))
    .filter(
      ({ c }) =>
        (filter === "all" || c.status === filter) &&
        (!query.trim() ||
          Object.values(c.cells)
            .join(" ")
            .toLowerCase()
            .includes(query.trim().toLowerCase())),
    );
  const perPage = 10,
    max = Math.max(0, Math.ceil(pass.length / perPage) - 1),
    current = Math.min(page, max),
    from = current * perPage;
  const show = pass.slice(from, from + perPage);
  const fields = useMemo(() => columns(checks.map((c) => c.cells)), [checks]);
  const heads = fields.slice(0, 3);
  const nm = fields.findIndex((h) => keyName(h) === "name");
  if (nm >= 0) {
    heads.splice(
      0,
      heads.length,
      fields[nm],
      ...fields.filter((_, i) => i !== nm).slice(0, 2),
    );
  }
  const clear = () => {
    setQuery("");
    setPage(0);
    onFilter("all");
  };
  return (
    <>
      <div className="filters">
        {db ? (
          <strong>
            {db.length} saved record{db.length === 1 ? "" : "s"}
          </strong>
        ) : (
          <div className="tabs" aria-label="Filter records">
            {(["all", ...groups] as const).map((f) => (
              <button
                key={f}
                aria-pressed={filter === f}
                onClick={() => {
                  setPage(0);
                  onFilter(f);
                }}
              >
                {f === "all" ? "All rows" : labels[f]}
              </button>
            ))}
          </div>
        )}
        <label className="search">
          <Search size={17} />
          <input
            placeholder={db ? "Search records" : "Search rows"}
            aria-label="Search records"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
          />
          {query && (
            <button
              className="icon"
              aria-label="Clear search"
              onClick={() => {
                setQuery("");
                setPage(0);
              }}
            >
              <X size={15} />
            </button>
          )}
        </label>
      </div>
      {show.length ? (
        <>
          <div className="rows-container">
            <table className="records">
              <thead>
                <tr>
                  <th className="num">#</th>
                  {heads.map((h, j) => (
                    <th key={h} className={"col" + j} title={h}>
                      {h}
                    </th>
                  ))}
                  {db ? (
                    <>
                      <th className="saved">Date saved</th>
                      <th className="reason">Source</th>
                    </>
                  ) : (
                    <>
                      <th className="state">Status</th>
                      <th className="reason">Match details</th>
                    </>
                  )}
                  <th className="last">
                    <span className="sr">Inspect</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {show.map(({ c, i }) => {
                  const row = c.cells,
                    log = db
                      ? events.find((e) => e.seq === db[i].batch)
                      : undefined,
                    canFix = !db && c.status === "invalid";
                  const detail = details(c);
                  return (
                    <tr key={i} onClick={() => open(i)}>
                      <td className="num">{i + 1}</td>
                      {heads.map((h, j) => {
                        const v = valueAt(row, h) || "—";
                        return (
                          <td key={h} className={"col" + j} title={v}>
                            {j === 0 ? (
                              <div className="person">
                                <Avatar row={row} />
                                <div>
                                  <b>{v}</b>
                                  {heads[1] && (
                                    <small>
                                      {valueAt(row, heads[1]) || "—"}
                                    </small>
                                  )}
                                </div>
                              </div>
                            ) : (
                              v
                            )}
                          </td>
                        );
                      })}
                      {db ? (
                        <>
                          <td className="saved">
                            {log
                              ? stamp(log.time, true)
                              : "Batch #" + db[i].batch}
                          </td>
                          <td className="reason">
                            {log?.label ?? "Batch #" + db[i].batch}
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="state">
                            <Status check={c} />
                          </td>
                          <td className="reason" title={detail}>
                            {!c.matches.length && !c.issue ? (
                              <span className="muted">—</span>
                            ) : (
                              detail
                            )}
                          </td>
                        </>
                      )}
                      <td className="last">
                        <button
                          className="icon"
                          title={canFix ? "Fix row" : "View details"}
                          aria-label={`${canFix ? "Fix" : "Inspect"} ${db ? "record" : "row"} ${i + 1}`}
                        >
                          {canFix ? <SquarePen size={17} /> : <Eye size={18} />}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="pagination">
            <span>
              Showing{" "}
              <b>
                {from + 1}–{from + show.length}
              </b>{" "}
              of <b>{pass.length}</b> {db ? "records" : "rows"}
            </span>
            <div>
              <button
                className="pagebtn"
                aria-label="Previous page"
                disabled={!current}
                onClick={() => setPage(current - 1)}
              >
                <ChevronLeft size={16} />
              </button>
              <span>
                {current + 1} / {max + 1}
              </span>
              <button
                className="pagebtn"
                aria-label="Next page"
                disabled={current >= max}
                onClick={() => setPage(current + 1)}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </>
      ) : (
        <div className="empty short">
          <FileSearch />
          <h3>No matching rows</h3>
          <button className="link" onClick={clear}>
            Clear filters
          </button>
        </div>
      )}
    </>
  );
}
export function History({
  snapshot,
  undo,
  open,
}: {
  snapshot: Snapshot;
  undo: (n: number) => void;
  open: () => void;
}) {
  if (!snapshot.events.length)
    return (
      <div className="empty">
        <span className="big-icon">
          <HistoryIcon />
        </span>
        <h2>No activity yet</h2>
        <p>Saving and removing records will add entries here.</p>
        <button className="btn primary" onClick={open}>
          <FileSearch />
          Open scanner
        </button>
      </div>
    );
  return (
    <div className="history">
      {snapshot.events.map((e) => {
        const remaining = snapshot.entries.filter(
          (r) => r.batch === e.seq,
        ).length;
        return (
          <article key={e.seq}>
            <span className={"tile " + (e.kind !== "save" ? "grey" : "")}>
              {e.kind === "save" ? (
                <FileSpreadsheet />
              ) : e.kind === "delete" ? (
                <Trash2 />
              ) : (
                <Undo2 />
              )}
            </span>
            <div>
              <h3>{e.label}</h3>
              <p>
                {e.count} {e.count === 1 ? "record" : "records"}{" "}
                {e.kind === "save" ? "saved" : "removed"}
                {e.stats &&
                  ` · ${e.stats.duplicate} duplicates · ${e.stats.review} pending · ${e.stats.invalid} invalid`}
                {!!e.kept && ` · ${e.kept} verified manually`}
              </p>
              <small>
                #{e.seq} · {stamp(e.time)}
              </small>
            </div>
            {e.kind === "save" &&
              (remaining ? (
                <button className="btn compact" onClick={() => undo(e.seq)}>
                  <Undo2 />
                  Undo import
                </button>
              ) : (
                <small>Removed</small>
              ))}
          </article>
        );
      })}
    </div>
  );
}
export function Empty({
  db,
  add,
  upload,
  example,
}: {
  db?: boolean;
  add: () => void;
  upload: () => void;
  example: () => void;
}) {
  return (
    <div className="empty">
      <span className="big-icon">{db ? <Database /> : <FileSearch />}</span>
      <h2>{db ? "No saved records yet" : "Start a new scan"}</h2>
      <p>
        {db
          ? "Save verified rows from the scanner to see them here."
          : "Import a CSV or enter a record to check for duplicates."}
      </p>
      <div className="actions">
        <button className="btn" onClick={add}>
          <Plus />
          Add record
        </button>
        <button className="btn primary" onClick={upload}>
          <Upload />
          Import CSV
        </button>
      </div>
      <button className="link" onClick={example}>
        {db ? "Open scanner" : "Try sample data"}
      </button>
    </div>
  );
}
