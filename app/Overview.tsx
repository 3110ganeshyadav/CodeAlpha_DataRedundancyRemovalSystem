import { memo } from "react";
import {
  CircleCheck,
  Copy,
  CircleAlert,
  TriangleAlert,
  CheckCheck,
} from "lucide-react";
import type { Check, Group, Stats, Row } from "../core/engine";
import { keyName } from "../core/engine";

export const groups: Group[] = ["unique", "duplicate", "review", "invalid"];
export const labels = {
  unique: "Unique",
  duplicate: "Duplicates",
  review: "Needs review",
  invalid: "Invalid",
};
const icons = {
  unique: CircleCheck,
  duplicate: Copy,
  review: CircleAlert,
  invalid: TriangleAlert,
};

export function Logo() {
  return (
    <div className="brand">
      <svg width="37" height="39" viewBox="0 0 40 42" aria-hidden="true">
        <path d="M2.5 26.7 20 36l17.5-9.3v4.6L20 41 2.5 31.3Z" fill="#00695b" />
        <path d="M2.5 18.5 20 28l17.5-9.5v5L20 33 2.5 23.5Z" fill="#00a68a" />
        <path
          d="m2.8 10.9 16-9a2.6 2.6 0 0 1 2.4 0l16 9c1 .6 1 2.2 0 2.8l-16 8.9a2.6 2.6 0 0 1-2.4 0l-16-8.9c-1-.6-1-2.2 0-2.8Z"
          fill="#00be9b"
        />
        <path
          d="m12.5 12 5.3 3.2 10-6"
          fill="none"
          stroke="white"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      ClearSift
    </div>
  );
}
export function Status({ check }: { check: Check }) {
  const { status, choice } = check;
  const Icon = choice === "keep" ? CheckCheck : icons[status];
  return (
    <span className={"pill " + status}>
      <Icon size={14} strokeWidth={2.1} />
      {choice === "keep"
        ? "Verified"
        : status === "duplicate"
          ? "Duplicate"
          : labels[status]}
    </span>
  );
}
export function Avatar({ row }: { row: Row }) {
  const name =
    Object.entries(row).find(([h]) => keyName(h) === "name")?.[1] ?? "";
  if (!name.trim()) return null;
  const initials = name
    .trim()
    .split(/\s+/u)
    .slice(0, 2)
    .map((w) => Array.from(w)[0])
    .join("")
    .toUpperCase();
  const color = (name.charCodeAt(0) + name.charCodeAt(name.length - 1)) % 6;
  return (
    <span aria-hidden="true" className={"avatar av" + color}>
      {initials}
    </span>
  );
}

// A subtle field of curved dotted lines sits behind the data, never encoding it.
const Weave = memo(function Weave() {
  return (
    <svg
      className="weave"
      viewBox="0 0 1160 180"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="weave" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#65dcc5" stopOpacity=".03" />
          <stop offset=".4" stopColor="#4d9cca" stopOpacity=".24" />
          <stop offset=".72" stopColor="#5cbbcd" stopOpacity=".4" />
          <stop offset="1" stopColor="#37e2ba" stopOpacity=".85" />
        </linearGradient>
      </defs>
      {Array.from({ length: 34 }, (_, i) => (
        <path
          key={i}
          d={`M 100 ${175 - i * 1.8} C 370 ${50 + i * 4.5},530 ${245 - i * 1.7},730 ${146 + i * 1.8} S 1020 ${273 - i * 6.2},1180 ${-36 + i * 5.3}`}
          stroke="url(#weave)"
          strokeWidth="1.6"
          strokeDasharray="0.1 5.3"
          strokeLinecap="round"
          fill="none"
        />
      ))}
    </svg>
  );
});
export function Overview({
  stats,
  filter,
  onFilter,
}: {
  stats: Stats;
  filter: Group | "all";
  onFilter: (g: Group | "all") => void;
}) {
  const total = Object.values(stats).reduce((a, b) => a + b, 0);
  let offset = 0;
  return (
    <section className="overview" aria-label="Scan summary">
      <Weave />
      <button
        className="donut"
        aria-label={`Show all ${total} rows`}
        onClick={() => onFilter("all")}
      >
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle
            cx="60"
            cy="60"
            r="53"
            stroke="#ffffff18"
            fill="none"
            strokeWidth="11"
          />
          {groups.map((k) => {
            const slice = total ? (100 * stats[k]) / total : 0,
              gap = slice < 100 ? Math.min(slice * 0.2, 0.83) : 0;
            const start = offset + gap / 2;
            offset += slice;
            return slice > 0 ? (
              <circle
                key={k}
                className={k}
                cx="60"
                cy="60"
                r="53"
                fill="none"
                stroke="var(--data)"
                strokeWidth="11"
                pathLength="100"
                strokeDasharray={`${slice - gap} ${100 - slice + gap}`}
                strokeDashoffset={-start}
                transform="rotate(-90 60 60)"
              />
            ) : null;
          })}
        </svg>
        <b>{total}</b>
        <span>Total rows</span>
      </button>
      <div className="metrics">
        {groups.map((k) => {
          const pct = total ? Math.round((stats[k] / total) * 1000) / 10 : 0;
          return (
            <button
              key={k}
              className={"metric " + k}
              aria-pressed={filter === k}
              onClick={() => onFilter(filter === k ? "all" : k)}
            >
              <span className="metric-label">
                <i />
                {labels[k]}
              </span>
              <span className="metric-val">
                <b>{stats[k]}</b>
                <span>{pct}%</span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
