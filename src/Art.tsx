import { useId } from "react";
import { Check } from "lucide-react";
import { tags, type Rating, type Entry } from "./model";

const labels = {
  stress_level: [
    "Normal",
    "Low Stress",
    "Slightly Stressed",
    "Stressed",
    "High Stress",
  ],
  mood: ["Very low", "Low", "Okay", "Good", "Great"],
  energy: ["Exhausted", "Low Energy", "Moderate", "Energetic", "Fully Charged"],
  workload: ["Very Light", "Light", "Moderate", "Heavy", "Overloaded"],
};
export const colors = ["#F5F2E7", "#F3D66B", "#F2B45D", "#E58A4B", "#D96A65"];
const battery = ["#f36c67", "#ff9e54", "#ffe477", "#b2e575", "#52d493"];
function Face({ v, color }: { v: number; color: string }) {
  const id = useId();
  const m = [
    "M35 59Q50 77 65 59",
    "M38 64H62",
    "M37 69Q50 53 63 69",
    "M35 68Q39 58 45 63Q50 66 55 62Q61 58 65 68",
    "M31 72C36 45 64 45 69 72C69 78 31 78 31 72Z",
  ][v];
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <radialGradient id={id} cx=".41" cy=".29" r=".73">
          <stop stopColor="#fff" stopOpacity=".51" />
          <stop offset=".47" stopColor={color} />
          <stop offset=".76" stopColor={color} />
          <stop offset=".96" stopColor="#943e17" stopOpacity=".48" />
          <stop offset="1" stopColor="#fff" stopOpacity=".36" />
        </radialGradient>
        <linearGradient id={id + "h"} x2="0" y2="1">
          <stop stopColor="#fff" stopOpacity=".82" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <circle cx="50" cy="50" r="46" fill={color} />
      <circle cx="50" cy="50" r="46" fill={"url(#" + id + ")"} />
      <ellipse
        cx="44"
        cy="21"
        rx="28"
        ry="13"
        transform="rotate(-13 44 21)"
        fill={"url(#" + id + "h)"}
      />
      {[0, 1].map((i) => (
        <g key={i} transform={i ? "translate(100) scale(-1 1)" : ""}>
          {v >= 2 && (
            <path
              d="M21 35Q34 35 40 26"
              stroke="#512918"
              strokeWidth="4"
              fill="none"
              strokeLinecap="round"
            />
          )}
          {v < 3 ? (
            <g className="blink">
              <ellipse cx="33" cy="45" rx="5.5" ry="8" fill="#3b281e" />
              <circle cx="31.5" cy="42" r="1.9" fill="#fff" />
            </g>
          ) : (
            <path
              d="M24 41L40 48L24 52"
              stroke="#49271d"
              strokeWidth="5"
              strokeLinejoin="round"
              strokeLinecap="round"
              fill="none"
            />
          )}
          <ellipse
            cx="23"
            cy="59"
            rx="8"
            ry="4.3"
            fill="#e35948"
            opacity=".24"
          />
        </g>
      ))}
      <path
        d={m}
        stroke="#482716"
        strokeWidth="4.6"
        strokeLinecap="round"
        fill={v === 4 ? "#56201c" : "none"}
      />
      {v === 4 && <path d="M36 72Q50 62 64 72Q50 76 36 72" fill="#ff9380" />}
    </svg>
  );
}
function Battery({ i }: { i: number }) {
  const id = useId(),
    amount = [0.1, 0.25, 0.5, 0.75, 1][i] * 58;
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <linearGradient id={id}>
          <stop stopColor="#a5aeac" />
          <stop offset=".12" stopColor="#3f4a51" />
          <stop offset=".4" stopColor="#839398" />
          <stop offset=".85" stopColor="#1b2028" />
          <stop offset="1" stopColor="#889395" />
        </linearGradient>
      </defs>
      <rect
        x="40"
        y="7"
        width="20"
        height="10"
        rx="4"
        fill={"url(#" + id + ")"}
      />
      <rect
        x="24"
        y="14"
        width="52"
        height="79"
        rx="13"
        fill={"url(#" + id + ")"}
        stroke="#a7b6b9"
        strokeWidth="2"
      />
      <rect x="28" y="19" width="44" height="69" rx="11" fill="#192029" />
      <g className="charge">
        <rect
          x="31"
          y={84 - amount}
          width="38"
          height={amount}
          rx="6"
          fill={battery[i]}
        />
        <ellipse cx="50" cy={84 - amount} rx="18" ry="4" fill={battery[i]} />
        <ellipse
          cx="50"
          cy={84 - amount}
          rx="18"
          ry="4"
          fill="#fff"
          opacity=".38"
        />
      </g>
      <rect
        x="33"
        y="22"
        width="7"
        height="57"
        rx="4"
        fill="#fff"
        opacity=".36"
      />
      {i === 4 && (
        <path
          className="bolt"
          d="M54 32L37 55H48L44 72L64 47H52Z"
          fill="white"
        />
      )}
    </svg>
  );
}
function Books({ i }: { i: number }) {
  const id = useId(),
    color = battery[4 - i];
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor="#fff" stopOpacity=".6" />
          <stop offset=".3" stopColor={color} />
          <stop offset="1" stopColor="#000" stopOpacity=".42" />
        </linearGradient>
      </defs>
      {Array.from({ length: i + 1 }, (_, n) => (
        <g
          className="book"
          style={{ animationDelay: n * 0.04 + "s" }}
          key={n}
          transform={"translate(" + (n % 2 ? 6 : 0) + "," + (72 - 15 * n) + ")"}
        >
          <path d="M7 6L27 0H88L72 6Z" fill={color} />
          <rect x="7" y="6" width="66" height="14" rx="4" fill={color} />
          <rect
            x="7"
            y="6"
            width="66"
            height="14"
            rx="4"
            fill={"url(#" + id + ")"}
          />
          <path
            d="M71 7L88 1V14L71 20Z"
            fill="#fcf1d6"
            stroke={color}
            strokeWidth="2"
          />
          <path d="M72 12L87 6M72 15L87 9" stroke="#b3987b" />
          <path d="M15 6V19M19 6V19M61 6V19" stroke="#ffe8b8" strokeWidth="2" />
          {i === 4 && n === 4 && (
            <path d="M21 3L32 -7L77 -2L67 4L69 11L20 6" fill="#fcf7ee" />
          )}
        </g>
      ))}
    </svg>
  );
}
export function RatingSelector({
  field,
  entry,
  change,
}: {
  field: Rating;
  entry: Entry;
  change: (data: Partial<Entry>) => void;
}) {
  const title = {
    stress_level: "Stress Level",
    energy: "Energy",
    mood: "Mood",
    workload: "Workload",
  }[field];
  return (
    <fieldset className={"rating " + field}>
      <legend>{title}</legend>
      {entry[field] !== null && (
        <button
          className="clear"
          onClick={() => change({ [field]: null })}
          aria-label={"Clear " + title}
        >
          Clear
        </button>
      )}
      <div className="five">
        {labels[field].map((label, i) => {
          const color =
            field === "stress_level"
              ? colors[i]
              : field === "workload"
                ? battery[4 - i]
                : battery[i];
          return (
            <label key={label} className="rate">
              <input
                type="radio"
                className="visually-hidden"
                name={field}
                value={i + 1}
                checked={entry[field] === i + 1}
                onChange={() => change({ [field]: i + 1 })}
              />
              <Check className="tick" size={16} />
              {field === "mood" ? (
                <b aria-hidden="true">{i + 1}</b>
              ) : (
                <span className="art">
                  {field === "energy" ? (
                    <Battery i={i} />
                  ) : field === "workload" ? (
                    <Books i={i} />
                  ) : (
                    <Face v={i} color={color} />
                  )}
                </span>
              )}
              <span className="rating-label">
                {field !== "mood" && <>{i + 1} · </>}
                {label}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
export function Moon() {
  const id = useId();
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#fff8cc" />
          <stop offset=".7" stopColor="#ffbe55" />
          <stop offset="1" stopColor="#d36d25" />
        </linearGradient>
      </defs>
      <path
        d="M48 8A43 43 0 1 0 93 62A37 37 0 0 1 48 8"
        fill={"url(#" + id + ")"}
      />
      <path
        fill="#fff0ae"
        d="M74 7Q74 24 90 24Q74 25 74 41Q73 25 58 24Q73 23 74 7M56 34Q56 44 66 44Q56 44 56 55Q55 44 46 44Q55 43 56 34"
      />
    </svg>
  );
}
function Clock({ time }: { time: string | null }) {
  const [h, m] = (time || "00:00").split(":").map(Number);
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <path
        d="M30 79L23 91M70 79L77 91M50 25V11"
        stroke="#ccc"
        strokeWidth="7"
        strokeLinecap="round"
      />
      <path
        d="M9 34A17 17 0 0 1 36 12ZM91 34A17 17 0 0 0 64 12Z"
        fill="#ffab78"
      />
      <circle
        cx="50"
        cy="53"
        r="35"
        fill="#ffe9cf"
        stroke="#ff8951"
        strokeWidth="8"
      />
      <circle
        cx="50"
        cy="53"
        r="30"
        stroke="#dea686"
        fill="none"
        strokeWidth="2"
      />
      {time &&
        [(h % 12) * 30 + m * 0.5, m * 6].map((a, i) => (
          <path
            key={i}
            d={"M50 53V" + (i ? 30 : 37)}
            strokeLinecap="round"
            style={{
              transform: "rotate(" + a + "deg)",
              transformOrigin: "50px 53px",
              transition: "transform .36s",
            }}
            stroke="#312639"
            strokeWidth="5"
          />
        ))}
      <circle cx="50" cy="53" r="4" fill="#e17738" />
    </svg>
  );
}
export function Sleep({
  entry: e,
  change,
}: {
  entry: Entry;
  change: (data: Partial<Entry>) => void;
}) {
  const s = e.sleep_hours,
    b = e.bedtime_local,
    h = Number(b?.slice(0, 2));
  return (
    <div className="sleep-row">
      <div>
        <div className="section-title">
          <label htmlFor="sleep">Sleep duration</label>
          {s !== null && (
            <button
              className="text"
              onClick={() => change({ sleep_hours: null })}
            >
              Clear
            </button>
          )}
        </div>
        <div className="with-art">
          <Moon />
          <div>
            <input
              id="sleep"
              type="number"
              min="0"
              max="24"
              step="any"
              placeholder="—"
              value={s ?? ""}
              onChange={(ev) =>
                change({
                  sleep_hours:
                    ev.target.value === "" ? null : ev.target.valueAsNumber,
                })
              }
            />{" "}
            hrs
          </div>
        </div>
        <input
          aria-label="Sleep hours slider"
          type="range"
          min="0"
          max="24"
          step=".25"
          value={s ?? 0}
          aria-valuetext={s === null ? "Not set" : s + " hours"}
          onPointerUp={(ev) => {
            if (s === null)
              change({ sleep_hours: ev.currentTarget.valueAsNumber });
          }}
          onChange={(ev) => change({ sleep_hours: ev.target.valueAsNumber })}
        />
      </div>
      <div>
        <div className="section-title">
          <label htmlFor="bed">Bedtime</label>
          {b && (
            <button
              className="text"
              onClick={() => change({ bedtime_local: null })}
            >
              Clear
            </button>
          )}
        </div>
        <div className="with-art">
          <Clock time={b} />
          <input
            id="bed"
            type="time"
            value={b ?? ""}
            onChange={(ev) =>
              change({ bedtime_local: ev.target.value || null })
            }
          />
        </div>
        <small>
          {b
            ? (h % 12 || 12) + b.slice(2) + (h >= 12 ? " PM" : " AM") + " · "
            : ""}
          Local time
        </small>
      </div>
    </div>
  );
}
const pictures = [
  "M12 26L34 8L86 22L66 41L14 31ZM12 48L32 30L86 44L66 63L14 53ZM12 70L32 52L86 66L66 85L14 75Z",
  "M53 12L87 32L73 36L42 85C32 99 8 87 17 68L50 22Z",
  "",
  "",
  "M17 15H80V87H17ZM29 6H36V23H29ZM60 6H67V23H60Z",
  "M12 89V12H72V89ZM37 20L86 8V94L37 85Z",
  "M14 34A17 17 0 1 1 48 34A17 17 0 1 1 14 34M53 34A17 17 0 1 1 87 34A17 17 0 1 1 53 34M6 64Q10 40 50 59Q85 39 94 64V84H6Z",
  "M5 43L50 5L95 43L86 48V87H14V48Z",
  "M50 87C-49 23 37 -11 50 27C67 -11 145 23 50 87",
  "M22 12H78V29Q78 56 56 64V77H75V89H25V77H44V64Q22 56 22 29Z",
];
export function SymbolArt({ i }: { i: number }) {
  const id = useId();
  if (i === 2) return <Face v={2} color="#ffd57a" />;
  if (i === 3) return <Moon />;
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <linearGradient id={id} x2=".6" y2="1">
          <stop stopColor="white" />
          <stop
            offset=".47"
            stopColor={
              [
                "#89b9ff",
                "#6af7cf",
                "",
                "",
                "#ffce65",
                "#e39568",
                "#b69cf7",
                "#ff937e",
                "#ff798c",
                "#ffdc54",
              ][i]
            }
          />
          <stop
            offset="1"
            stopColor={
              [
                "#4878ca",
                "#4382bf",
                "",
                "",
                "#e77e39",
                "#915535",
                "#7055d9",
                "#e65043",
                "#d52069",
                "#ed7b0f",
              ][i]
            }
          />
        </linearGradient>
      </defs>
      {i === 9 && (
        <path
          fill="none"
          stroke="#ffbc43"
          strokeWidth="7"
          d="M25 22H9Q7 53 38 53M75 22H91Q93 53 62 53"
        />
      )}
      <path
        d={pictures[i]}
        fill={"url(#" + id + ")"}
        strokeLinejoin="round"
        strokeWidth="4"
        stroke={"url(#" + id + ")"}
      />
      {i === 4 && (
        <path
          d="M28 36H66M28 49H66M28 62H55"
          stroke="#946232"
          strokeWidth="5"
        />
      )}
      {i === 7 && <path d="M38 88V56H62V88" fill="#fff1cb" />}
      {i === 5 && <circle cx="49" cy="52" r="5" fill="#ffe785" />}
      {i === 1 && <path d="M56 28L39 55" stroke="white" strokeWidth="6" />}
      {i === 6 && (
        <path
          d="M20 59Q42 82 77 56"
          fill="none"
          stroke="#ffdda4"
          strokeWidth="9"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}
export function TagGrid({
  value,
  set,
}: {
  value: readonly string[];
  set: (ts: Entry["confirmed_tags"]) => void;
}) {
  return (
    <div>
      <div className="section-title">
        <h3>What’s on your mind?</h3>
        <small>{value.length} selected</small>
        {value.length > 0 && (
          <button className="text" onClick={() => set([])}>
            Clear All
          </button>
        )}
      </div>
      <div className="five taggrid">
        {tags.map((t, i) => (
          <button
            key={t}
            aria-pressed={value.includes(t)}
            onClick={() =>
              set(
                tags.filter((a) =>
                  a === t ? !value.includes(a) : value.includes(a),
                ),
              )
            }
          >
            <Check className="tick" size={15} />
            <SymbolArt i={i} />
            {t}
          </button>
        ))}
      </div>
    </div>
  );
}
