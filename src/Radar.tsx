import { useState } from "react";
import { ChartNoAxesCombined, FileText, Timer } from "lucide-react";
import { radar, pretty, type Entry, type Metric } from "./model";
import { motion } from "motion/react";
const metrics: Record<Metric, string> = {
  sleep_hours: "Sleep",
  mood: "Mood",
  energy: "Energy",
  workload: "Workload",
};
export function Radar({
  entries,
  open,
  edit,
  saved,
}: {
  entries: Entry[];
  open: (s: string) => void;
  edit: (e: Entry) => void;
  saved: boolean;
}) {
  const [metric, set] = useState<Metric>("sleep_hours"),
    [day, inspect] = useState(13);
  const {
    points,
    records,
    times,
    recent,
    previous,
    match,
    low,
    withdrawal,
    decline,
  } = radar(entries, undefined, metric);
  const max =
    metric === "sleep_hours" ? Math.max(10, ...points.map((v) => v ?? 0)) : 5;
  const unit = metric === "sleep_hours" ? "h" : "/5";
  const x = (i: number) => i * 32 + 16,
    y = (p: number) => 150 - (p / max) * 136;
  const describe = (i: number) =>
    pretty(times[i]) +
    " · " +
    (points[i] === null
      ? "Not recorded"
      : metrics[metric] + " " + points[i] + unit) +
    (records[i]?.confirmed_tags.length
      ? " · " + records[i]?.confirmed_tags.join(", ")
      : "");
  return (
    <section className="panel radar">
      <div className="section-title">
        <ChartNoAxesCombined color="var(--action)" />
        <h2>14-Day Drift Radar</h2>
      </div>
      <p className="subtle">
        {pretty(times[0])} – {pretty(times[13], true)} · Saved check-ins
      </p>
      <div className="segments">
        {(Object.keys(metrics) as Metric[]).map((m) => (
          <button key={m} aria-pressed={metric === m} onClick={() => set(m)}>
            {metrics[m]}
          </button>
        ))}
      </div>
      <div className="plot" aria-label="Explore the 14 dates">
        <svg
          viewBox="0 0 448 164"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="area" x2="0" y2="1">
              <stop stopColor="#71ae79" stopOpacity=".27" />
              <stop offset="1" stopColor="#71ae79" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0, 1, 2, 3, 4].map((i) => (
            <path
              key={i}
              stroke="#cfdeca"
              strokeDasharray="4 5"
              d={"M0 " + (14 + i * 34) + "h448"}
            />
          ))}
          <path d="M224 5V154" stroke="#85a890" strokeDasharray="3 5" />
          {points.map((v, i) => {
            const last = points[i - 1];
            if (v === null || last == null) return null;
            const line =
              "M" + x(i - 1) + " " + y(last) + "L" + x(i) + " " + y(v);
            return (
              <g key={i}>
                <path d={line + "V150H" + x(i - 1) + "Z"} fill="url(#area)" />
                <motion.path
                  d={line}
                  key={line}
                  stroke="var(--action)"
                  strokeWidth="2.8"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.4 }}
                />
              </g>
            );
          })}
        </svg>
        {points.map((v, i) => (
          <button
            className={"point " + (day === i ? "on" : "")}
            key={i}
            aria-label={describe(i)}
            onClick={() => inspect(i)}
            onFocus={() => inspect(i)}
            onPointerEnter={() => inspect(i)}
          >
            {v !== null && <i style={{ top: (y(v) / 164) * 100 + "%" }} />}
            {[0, 3, 6, 9, 13].includes(i) && <span>{times[i].slice(-2)}</span>}
          </button>
        ))}
        {!points.some((v) => v !== null) && (
          <p>No {metrics[metric].toLowerCase()} entries yet</p>
        )}
      </div>
      <div className="day-picker">
        <label>
          Inspect date
          <select value={day} onChange={(e) => inspect(Number(e.target.value))}>
            {times.map((d, i) => (
              <option key={d} value={i}>
                {pretty(d)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="readout" aria-live="polite">
        {describe(day)}
      </div>
      <div className="stats">
        {[previous, recent].map((a, i) => (
          <div key={i}>
            <small>{i ? "Latest" : "Previous"} 7 days</small>
            <strong key={a.avg}>
              {a.avg}
              {a.count ? unit : ""}
            </strong>
            <small>{a.count}/7 recorded</small>
          </div>
        ))}
      </div>
      {match && (
        <div className="observation">
          <strong>3-Day Exhaustion &amp; Withdrawal Drift</strong>
          <p>
            You logged less than five hours of sleep and energy of 2/5 or less
            on three consecutive days. You marked disconnection or withdrawal on{" "}
            {withdrawal} days.
          </p>
        </div>
      )}
      {decline && (
        <p>
          {metrics[metric]} decreased on each of the last four recorded calendar
          days.
        </p>
      )}
      <details className="evidence" key={String(match)} open={match}>
        <summary>Why am I seeing this?</summary>
        <p>
          Example rule, not clinically validated. The last three dates each need
          sleep under 5 hours and energy of 2/5 or lower ({low}/3), plus
          Disconnected or Withdrawing on at least two dates ({withdrawal}{" "}
          recorded).
        </p>
        {times.slice(-3).map((d, i) => {
          const e = records[i + 11];
          return (
            <div key={d}>
              <strong>{pretty(d)}</strong> ·{" "}
              {e?.sleep_hours != null ? e.sleep_hours + "h" : "Sleep unknown"} ·{" "}
              {e?.energy ? e.energy + "/5 energy" : "Energy unknown"} ·{" "}
              {e?.confirmed_tags.join(", ") || "No tags"}{" "}
              {e && (
                <button className="text" onClick={() => edit(e)}>
                  Edit
                </button>
              )}
            </div>
          );
        })}
      </details>
      {!match && (
        <p className="subtle">
          {low < 3
            ? "The last three days don’t all have both low sleep and low energy."
            : "Fewer than two of the last three days include a withdrawal tag."}
        </p>
      )}
      <button
        className="primary full"
        onClick={() => open("Counselor Handoff Brief")}
      >
        <FileText size={19} />
        Generate Counselor Handoff Brief
      </button>
      {(saved || match) && (
        <div className="next">
          <p>
            {match
              ? "You’ve logged several short nights."
              : entries.at(-1)?.workload === 5
                ? "You marked a heavy workload."
                : "You’ve taken a moment to check in."}{" "}
            A short pause might feel useful.
          </p>
          <button className="text" onClick={() => open("Grounding")}>
            <Timer size={18} />
            Try two-minute grounding
          </button>
        </div>
      )}
    </section>
  );
}
