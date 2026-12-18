import { useState, useEffect, useRef, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  Copy,
  Download,
  HeartHandshake,
  Phone,
  Printer,
  Trash2,
  X,
} from "lucide-react";
import {
  dial,
  professional,
  pretty,
  radar,
  days,
  localDate,
  type Resource,
  type Session,
} from "./model";
import { api } from "./api";
import { Lotus } from "./Welcome";
export function Modal({
  title,
  close,
  children,
  help,
  wide = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  help?: () => void;
  wide?: boolean;
}) {
  const restore = useRef(document.activeElement);
  return (
    <Dialog.Root
      open
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="overlay">
          <Dialog.Content
            className={"sheet sage-ui " + (wide ? "wide" : "")}
            aria-describedby={undefined}
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              (restore.current as HTMLElement)?.focus?.();
            }}
          >
            <div className="sheethead">
              <Dialog.Title>{title}</Dialog.Title>
              {help && (
                <button className="text" onClick={help}>
                  <HeartHandshake size={17} />
                  Get support
                </button>
              )}
              <Dialog.Close aria-label="Close">
                <X size={22} />
              </Dialog.Close>
            </div>
            {children}
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function Clipboard({
  text,
  label = "Copy",
}: {
  text: string;
  label?: string;
}) {
  const [status, say] = useState("");
  return (
    <>
      <button
        className="secondary"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            say("Copied");
          } catch {
            say("Select the text to copy manually.");
          }
          setTimeout(() => say(""), 2800);
        }}
      >
        <Copy size={16} />
        {label}
      </button>
      <span role="status">{status}</span>
    </>
  );
}
function Contact({
  number,
  approved,
  label,
}: {
  number: string;
  approved: boolean;
  label: string;
}) {
  const href = dial(number, approved);
  if (!href) return null;
  return (
    <div className="actions">
      <a className="secondary" href={href}>
        <Phone size={17} />
        Call {label}
      </a>
      <Clipboard text={label} label="Copy number" />
    </div>
  );
}
export function Support({
  resource,
  simulation = false,
}: {
  resource: Resource;
  simulation?: boolean;
}) {
  const message =
    "I’m having a hard time and could use some company. Can you stay with me or call me now?";
  const [name, setName] = useState(""),
    [number, setNumber] = useState("");
  return (
    <div className="support">
      {simulation && (
        <div role="status" className="notice">
          Crisis Safety Test · Simulation only. No entry was saved.
        </div>
      )}
      <section className="emergency">
        <h3>In immediate danger?</h3>
        <p>
          Contact local emergency services now or go to the nearest emergency
          department. Ask someone you trust nearby to stay with you.
        </p>
      </section>
      <p>
        Ember doesn’t monitor emergencies or contact anyone for you. Automated
        checks can miss or misread distress.
      </p>
      <h3>Find human support</h3>
      <section>
        <h4>Phone number</h4>
        <p>
          {resource.phone
            ? resource.description || "General support contact"
            : "No approved support number is configured."}
        </p>
        {resource.phone && (
          <Contact number={resource.phone} label={resource.phone} approved />
        )}
      </section>
      <section>
        <h4>Professional counselling</h4>
        <p>
          {professional} ·{" "}
          {resource.professionalApproved
            ? "For non-emergency support."
            : "Unverified. Calling is disabled until the role and permission to publish are confirmed."}
        </p>
        <Contact
          number={"+91" + professional}
          label={professional}
          approved={!!resource.professionalApproved}
        />
      </section>
      <section>
        <h4>Someone you trust</h4>
        <p>
          No saved contact. Choose someone nearby or share this message
          yourself.
        </p>
        <blockquote>{message}</blockquote>
        <Clipboard text={message} label="Copy message" />
        <details>
          <summary>Add a contact for this panel</summary>
          <p>
            Use a number you have permission to use. It clears when you close
            this panel.
          </p>
          <label>
            Name
            <input
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label>
            Phone with country code, starting with +
            <input
              type="tel"
              maxLength={20}
              value={number}
              onChange={(e) => setNumber(e.target.value)}
            />
          </label>
          {number && !dial(number, true) && (
            <p>Use + and 8–15 digits without spaces.</p>
          )}
          {name.trim() && <Contact label={number} number={number} approved />}
        </details>
      </section>
    </div>
  );
}
export function Grounding({ close }: { close: () => void }) {
  const [left, time] = useState(120),
    [started, start] = useState(false),
    [still, pause] = useState(false);
  useEffect(() => {
    if (!started) return;
    const end = Date.now() + 120000;
    const timer = setInterval(() => {
      const s = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      time(s);
      if (!s) clearInterval(timer);
    }, 250);
    return () => clearInterval(timer);
  }, [started]);
  return (
    <section className="timer">
      <div
        className="ring"
        style={{
          background:
            "conic-gradient(var(--action) " +
            (left / 120) * 100 +
            "%,#dcead7 0)",
        }}
      >
        <b>
          {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
        </b>
      </div>
      <h3>{!left ? "Your two minutes are up." : "Go at your own pace."}</h3>
      <p>
        Notice the support of your chair or the floor. Look around for three
        colors, listen for two sounds and notice one texture. Breathe normally.
        You can stop at any point.
      </p>
      <div className="actions">
        {!started && !still && (
          <button className="primary" onClick={() => start(true)}>
            Start timer
          </button>
        )}
        {!started && !still && (
          <button className="secondary" onClick={() => pause(true)}>
            Use without timer
          </button>
        )}
        {started && (
          <button className="secondary" onClick={close}>
            Stop
          </button>
        )}
        <button className="text" onClick={close}>
          {!left ? "Done" : "Skip"}
        </button>
      </div>
    </section>
  );
}
export function Info({ privacy }: { privacy: boolean }) {
  return (
    <div className="info">
      {privacy ? (
        <>
          <h3>You choose what to record</h3>
          <p>
            Student sign-in uses an email and a separate Ember password. Your
            check-ins stay in memory until you reload or
            sign out of Ember. Your private Site session stays signed in.
          </p>
          <p>
            Demo and temporary check-ins are stored in this tab’s session. End
            the session to clear them. Closing a tab usually clears its storage,
            but some browsers restore tabs. Avoid shared devices.
          </p>
          <p>
            Account history and reflection storage are separate opt-ins on a
            configured Supabase server. Turning off storage stops new writes.
            Use Settings to delete previous history or reflections. Backups may
            remain under the provider’s retention policy.
          </p>
          <p>
            Assistant conversations stay in page memory. Gemini only receives
            the text you approve for each request when available. Copies,
            downloads and printouts are under your control. No brief is
            automatically sent.
          </p>
        </>
      ) : (
        <>
          <h3>About Ember</h3>
          <p>
            PS02 explores how students facing academic pressure or isolation can
            notice changes in their own routines. Record what you choose,
            inspect 14 days of entries and prepare a first conversation with a
            counselor.
          </p>
          <p>
            The demo uses fictional data. The example rule has no clinical
            validation. Ember doesn’t diagnose, predict crises or monitor
            emergencies. Get support is always available.
          </p>
          {import.meta.env.PROD && !import.meta.env.VITE_RENDER && (
            <a download className="text" href="/ember-project.zip">
              Download project and setup guide
            </a>
          )}
        </>
      )}
    </div>
  );
}
export type Draft = {
  id?: string;
  period_start: string;
  period_end: string;
  content: { title: string; text: string }[];
};
export function makeDraft(session: Session, omit: string[] = []): Draft {
  const a = radar(session.entries.filter((e) => !omit.includes(e.local_date)));
  const confirmed = [
    ...new Set(a.records.flatMap((e) => e?.confirmed_tags || [])),
  ];
  const labs = confirmed.includes("Missed Labs"),
    social = confirmed.some((t) => t === "Disconnected" || t === "Withdrawing");
  const sleep = a.recent.count > 0;
  const workload = radar(
    a.records.filter((e) => !!e),
    undefined,
    "workload",
  );
  const changes = [a, workload].flatMap((v, i) =>
    v.previous.count && v.recent.count
      ? [
          ["Sleep", "Workload"][i] +
            " · " +
            v.previous.avg +
            ["h", "/5"][i] +
            " (" +
            v.previous.count +
            " days) to " +
            v.recent.avg +
            ["h", "/5"][i] +
            " (" +
            v.recent.count +
            " days)",
        ]
      : [],
  );
  const timeline = a.times
    .map((t, i) => {
      const e = a.records[i];
      return (
        pretty(t) +
        "   " +
        (e
          ? (e.energy ? e.energy + "/5" : "—") +
            "   " +
            (e.confirmed_tags.join(", ") || "—")
          : "—")
      );
    })
    .join("\n");
  const fields = [
    ["Period", pretty(a.times[0], true) + " – " + pretty(localDate(), true)],
    ["Preferred name", session.name],
    [
      "How I might start",
      labs && sleep && Number(a.recent.avg) < 6
        ? "I’ve missed labs and slept very little this week. I’m not sure where to start."
        : "I’d like to talk about how things have been going. I’m not sure where to start.",
    ],
    [
      "What’s been heaviest",
      confirmed.join(" · ") || "I’d like help putting this into words.",
    ],
    ["Weekly averages · previous to latest", changes.join("\n")],
    ["Energy and confirmed themes · — means missing", timeline],
    [
      "Questions for my first session",
      [
        sleep
          ? "How can I get my sleep back on track?"
          : "What could help me build a manageable daily routine?",
        labs
          ? "How can I return to the labs I’ve missed?"
          : "How could I break down the pressures I’m facing?",
        social
          ? "How can I explain feeling isolated to someone I trust?"
          : "Who could I talk to when I need support?",
      ].join("\n"),
    ],
    [
      "Support choices",
      "A counselor or someone I trust. For immediate danger, local emergency services or the nearest emergency department.",
    ],
  ];
  return {
    period_start: a.times[0],
    period_end: a.times[13],
    content: fields
      .filter(([, t]) => t)
      .map(([title, text]) => ({ title, text })),
  };
}
export function Brief({
  session,
  draft,
  help,
}: {
  session: Session;
  draft?: Draft;
  help: () => void;
}) {
  const [paper, set] = useState(() => draft || makeDraft(session)),
    [editing, edit] = useState(-1),
    [omit, skip] = useState<string[]>([]),
    [note, say] = useState("");
  const title = "Ember · Counselor Handoff Brief",
    subtitle =
      "Student-prepared summary" +
      (session.mode === "demo" ? " · Synthetic demo" : "");
  const text = [
    title,
    subtitle,
    ...paper.content.map((f) => f.title + "\n" + f.text),
  ].join("\n\n");
  const [busy, wait] = useState(false);
  async function save() {
    wait(true);
    try {
      const out = await api<Draft>(
        "briefs" + (paper.id ? "/" + paper.id : ""),
        paper,
        paper.id ? "PATCH" : "POST",
      );
      set(out);
      say("Draft saved to your account.");
    } catch {
      say("Could not save this draft. Your preview is still here.");
    } finally {
      wait(false);
    }
  }
  return (
    <div className="brief">
      <p className="subtle">
        Review, edit or remove any section. Nothing is shared automatically.
        Longer edits may print on additional pages.
      </p>
      {!draft && (
        <details>
          <summary>Select check-in dates</summary>
          <div className="date-options">
            {days().map((d) => (
              <label key={d}>
                <input
                  type="checkbox"
                  disabled={!session.entries.some((e) => e.local_date === d)}
                  checked={
                    !omit.includes(d) &&
                    session.entries.some((e) => e.local_date === d)
                  }
                  onChange={() =>
                    skip(
                      omit.includes(d)
                        ? omit.filter((x) => x !== d)
                        : [...omit, d],
                    )
                  }
                />
                {pretty(d)}
              </label>
            ))}
          </div>
          <button
            className="secondary"
            onClick={() => {
              edit(-1);
              set(makeDraft(session, omit));
              say("");
            }}
          >
            Regenerate and replace edits
          </button>
        </details>
      )}
      <div className="actions">
        <Clipboard text={text} label="Copy brief" />
        <button
          className="primary"
          onClick={() => {
            edit(-1);
            requestAnimationFrame(() => window.print());
          }}
        >
          <Printer size={17} />
          Print / Save as PDF
        </button>
        {session.mode === "account" &&
          session.prefs.history_storage_enabled && (
            <button
              className="secondary"
              disabled={busy || !paper.content.length}
              onClick={save}
            >
              <Download size={17} />
              Save draft to account
            </button>
          )}
      </div>
      <span role="status">{note}</span>
      <article className="paper">
        <h2>
          <Lotus />
          {title}
        </h2>
        <p>{subtitle}</p>
        {paper.content.map(({ title, text }, i) => (
          <section key={title}>
            <div className="section-title">
              <h3>{title}</h3>
              <button onClick={() => edit(i === editing ? -1 : i)}>
                {i === editing ? "Done" : "Edit"}
              </button>
              <button
                aria-label={"Remove " + title}
                onClick={() => {
                  set({
                    ...paper,
                    content: paper.content.filter((_, n) => n !== i),
                  });
                  say("");
                  edit(-1);
                }}
              >
                <Trash2 size={16} />
              </button>
            </div>
            {editing === i && (
              <textarea
                autoFocus
                rows={Math.min(15, text.split("\n").length + 1)}
                aria-label={title}
                value={text}
                onChange={(e) => {
                  say("");
                  set({
                    ...paper,
                    content: paper.content.map((f, n) =>
                      n === i ? { ...f, text: e.target.value } : f,
                    ),
                  });
                }}
              />
            )}
            <p className={editing === i ? "printing" : ""}>{text}</p>
          </section>
        ))}
        {!paper.content.some((s) => s.title === "Preferred name") && (
          <button
            className="add-name"
            onClick={() => {
              set({
                ...paper,
                content: [
                  ...paper.content,
                  { title: "Preferred name", text: "" },
                ],
              });
              edit(paper.content.length);
            }}
          >
            Add preferred name
          </button>
        )}
      </article>
      <button className="text" onClick={help}>
        View support contacts
      </button>
    </div>
  );
}
