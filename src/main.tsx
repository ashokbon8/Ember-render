import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { MotionConfig } from "motion/react";
import {
  Check,
  Menu,
  RotateCcw,
  LogOut,
  FileText,
  CalendarDays,
  ShieldCheck,
  FlaskConical,
} from "lucide-react";
import { hosted, gateway, api, defaults, account, saveCloud } from "./api";
import {
  blank,
  example,
  fresh,
  localDate,
  pretty,
  problem,
  danger,
  stopMedia,
  upsert,
  type Session,
  type Entry,
} from "./model";
import { Welcome, Brand, SupportButton, Foot } from "./Welcome";
import { RatingSelector, Sleep, TagGrid } from "./Art";
import { SuggestionAssistant, JournalEditor } from "./Assistant";
import { Radar } from "./Radar";
import { Modal, Info, Support, Grounding, Brief, type Draft } from "./Panels";
import { Admin, Settings } from "./Account";
import "./welcome.css";
import "./app.css";

const nav = {
  "check-in": "Check-in",
  history: "History",
  radar: "Radar",
  resources: "Resources",
  settings: "Settings",
};
const route = () =>
  location.hash.startsWith("#/")
    ? location.hash.slice(2)
    : location.pathname === "/index.html"
      ? ""
      : location.pathname.slice(1);
function navigate(path: string) {
  if (route() === path) window.scrollTo(0, 0);
  else location.hash = "/" + path;
}
const key = "ember-tab-v1";
function restore(): Session | null {
  try {
    const s = JSON.parse(sessionStorage.getItem(key) || "null");
    if (
      s &&
      ["demo", "guest"].includes(s.mode) &&
      Array.isArray(s.entries) &&
      s.entries.every((e: Entry) => !problem(e))
    )
      return { ...s, prefs: fresh(false).prefs, cloudDates: [] };
  } catch {
    /* session storage may be blocked */
  }
  return null;
}
function App() {
  const [page, go] = useState(route),
    [s, setSession] = useState(restore),
    [config, configure] = useState(defaults),
    [pending, wait] = useState(gateway || hosted);
  const [quiet, reduce] = useState(false),
    [panel, open] = useState(""),
    [support, show] = useState(""),
    [draft, selectDraft] = useState<Draft>(),
    [reset, restart] = useState(0);
  const [notice, say] = useState(""),
    [error, fail] = useState(""),
    [saved, success] = useState(false),
    [busy, saving] = useState(false);
  const [deleting, remove] = useState<Entry>(),
    [today, setDay] = useState(localDate()),
    [entry, setEntry] = useState<Entry>(
      () => s?.entries.find((e) => e.local_date === today) || blank(),
    );
  const controller = useRef<AbortController | null>(null),
    revision = useRef(0);
  const signedIn = s?.mode === "site" || s?.mode === "account",
    cloud = s?.mode === "account",
    demo = s?.mode === "demo",
    persist = cloud && s.prefs.history_storage_enabled;
  const [noMotion, setNoMotion] = useState(
    matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const motion = !quiet && !noMotion;
  const currentRevision = revision.current;
  function update(next: Session) {
    if (currentRevision !== revision.current) return;
    if (next.mode === "demo" || next.mode === "guest") {
      try {
        sessionStorage.setItem(key, JSON.stringify(next));
      } catch {
        fail("Tab storage unavailable. This session is in memory only.");
      }
    }
    setSession(next);
  }
  function resetEditor(next: Session | null) {
    setEntry(
      next?.entries.find((e) => e.local_date === localDate()) || blank(),
    );
    say("");
    fail("");
    success(false);
  }
  function start(next: Session) {
    stopMedia();
    controller.current?.abort();
    saving(false);
    restart((n) => n + 1);
    resetEditor(next);
    update(next);
    revision.current++;
    open("");
    show("");
    selectDraft(undefined);
    remove(undefined);
    navigate("check-in");
  }
  function clear() {
    revision.current++;
    stopMedia();
    controller.current?.abort();
    saving(false);
    open("");
    show("");
    selectDraft(undefined);
    remove(undefined);
    resetEditor(null);
    setSession(null);
    try {
      sessionStorage.removeItem(key);
    } catch {
      /* in-memory mode */
    }
    navigate("");
  }
  async function end() {
    const returnToAdmin = page.startsWith("admin/") || page === "admin";
    const signout =
      cloud || ((gateway || hosted) && page.startsWith("admin/") && !s);
    clear();
    if (returnToAdmin) navigate("admin/login");
    if (signout)
      try {
        await api("auth/logout", {});
      } catch {
        open("Sign-out incomplete");
      }
  }
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const mq = () => setNoMotion(media.matches);
    function change() {
      stopMedia();
      go(route());
      open("");
      show("");
      selectDraft(undefined);
      window.scrollTo(0, 0);
    }
    window.addEventListener("hashchange", change);
    media.addEventListener("change", mq);
    const clock = setInterval(() => setDay(localDate()), 15000);
    if (gateway || hosted) {
      const rev = revision.current;
      api<typeof defaults>("config")
        .then(async (c) => {
          configure(c);
          if (
            !s &&
            c.cloud &&
            !route().startsWith("admin/") &&
            route() !== "new-password"
          ) {
            const result = await api<{ signed_in: boolean }>("session");
            if (result.signed_in) {
              const next = await account();
              if (revision.current === rev) {
                update(next);
                resetEditor(next);
                if (!route()) navigate("check-in");
              }
            }
          }
        })
        .catch(() => {})
        .finally(() => wait(false));
    }
    return () => {
      clearInterval(clock);
      media.removeEventListener("change", mq);
      window.removeEventListener("hashchange", change);
    };
  }, []);
  useEffect(() => {
    if (
      entry.local_date !== today &&
      !entry.id &&
      problem(entry) &&
      !entry.journal_text
    )
      setEntry(s?.entries.find((e) => e.local_date === today) || blank(today));
  }, [today]);
  useEffect(() => {
    document.documentElement.dataset.quiet = String(!motion);
    document.title = page
      ? "Ember · " +
        (nav[page as keyof typeof nav] ||
          (
            {
              login: "Student login",
              register: "Registration",
              recover: "Password recovery",
              "new-password": "New password",
              local: "Local sessions",
              "admin/login": "Admin login",
            } as Record<string, string>
          )[page] ||
          (page.startsWith("admin/") ? "Administration" : "Page not found"))
      : "Ember — AI Mental Wellness Platform";
  }, [page, motion]);
  const help = (sim = false) => {
    stopMedia();
    show(sim ? "simulation" : "support");
  };
  function more(which: string) {
    if (which === "Get support") {
      help();
      return;
    }
    stopMedia();
    selectDraft(undefined);
    open(which);
  }
  function change(data: Partial<Entry>) {
    setEntry((e) => ({ ...e, ...data }));
    say("");
    fail("");
    success(false);
  }
  function edit(e: Entry) {
    setEntry(e);
    say("");
    fail("");
    success(false);
    navigate("check-in");
  }
  function commit(next: Entry, inCloud: boolean, urgent = false) {
    if (!s) return;
    const updated = {
      ...s,
      entries: upsert(s.entries, next),
      cloudDates: inCloud
        ? [...new Set([...s.cloudDates, next.local_date])]
        : s.cloudDates,
    };
    update(updated);
    setEntry(next);
    success(!urgent);
    say(
      inCloud
        ? "Saved to Supabase."
        : signedIn
          ? "Saved in memory for this session."
          : "Saved to this tab.",
    );
  }
  async function save(temporary = false) {
    if (busy || !s) return;
    const e = {
      ...entry,
      journal_text: entry.journal_text?.trim() ? entry.journal_text : null,
    };
    const urgent = danger(e.journal_text || "");
    if (urgent) help();
    if (!todayEntry && !s.entries.some((r) => r.local_date === e.local_date)) {
      fail("The day changed. Return to today before saving.");
      return;
    }
    const issue = problem(e);
    if (issue) {
      fail(issue);
      return;
    }
    fail("");
    say("");
    if (urgent) {
      fail("Your draft is still here and has not been submitted.");
      return;
    }
    if (!persist || temporary) {
      commit(e, false);
      return;
    }
    if (
      !s.prefs.journal_storage_enabled &&
      s.entries.find((v) => v.local_date === e.local_date)?.journal_text &&
      s.cloudDates.includes(e.local_date)
    ) {
      fail(
        "A reflection may be stored for this day. Restore journal permission or delete stored reflections in Settings before updating.",
      );
      return;
    }
    const ac = new AbortController();
    controller.current = ac;
    saving(true);
    let completed = false;
    try {
      await saveCloud(
        {
          ...e,
          journal_text: s.prefs.journal_storage_enabled ? e.journal_text : null,
        },
        ac.signal,
        (v) => {
          if (!ac.signal.aborted) {
            completed = true;
            commit({ ...v, journal_text: e.journal_text }, true);
          }
        },
        () => help(),
      );
    } catch {
      if (!completed && !ac.signal.aborted)
        fail(
          "Cloud unavailable — unsaved. Retry or keep this draft in memory.",
        );
    } finally {
      if (controller.current === ac) saving(false);
    }
  }
  async function deleteEntry() {
    if (!s || !deleting || busy) return;
    const d = deleting.local_date;
    saving(true);
    const rev = revision.current;
    try {
      if (cloud && s.cloudDates.includes(d))
        await api("checkins/" + deleting.id, {}, "DELETE");
      if (revision.current !== rev) return;
      const next = {
        ...s,
        entries: s.entries.filter((e) => e.local_date !== d),
        cloudDates: s.cloudDates.filter((t) => t !== d),
      };
      update(next);
      if (entry.local_date === d) resetEditor(next);
      remove(undefined);
      open("");
      say("Entry deleted.");
      success(false);
    } catch {
      fail("Deletion not confirmed. Check your connection and retry.");
    } finally {
      saving(false);
    }
  }
  const active = s && Object.hasOwn(nav, page),
    admin = /^admin\/(dashboard|users|resources|settings|audit-logs)$/.test(
      page,
    );
  const welcome =
    ["", "login", "admin", "admin/login"].includes(page) ||
    (admin && (!config.admin || !!s)) ||
    (!s &&
      (["local", "register", "recover", "new-password"].includes(page) ||
        (Object.hasOwn(nav, page) && page !== "resources")));
  const routes = Object.entries(nav).map(([k, label]) => (
    <a
      key={k}
      href={"#/" + k}
      aria-current={page === k ? "page" : undefined}
      onClick={() => open("")}
    >
      {label}
    </a>
  ));
  const status = demo
    ? "Synthetic demo"
    : persist
      ? "Cloud history"
      : s?.mode === "site"
        ? "Signed in · Session only"
        : "Temporary session";
  const todayEntry = entry.local_date === today;
  const saveArea = (
    <div className="save-area">
      <div className="actions">
        <button className="primary" disabled={busy} onClick={() => void save()}>
          {saved && <Check size={18} />}
          {busy
            ? "Saving…"
            : error.includes("Cloud unavailable")
              ? "Retry save"
              : "Save Check-in"}
        </button>
        {busy && (
          <button
            className="secondary"
            onClick={() => {
              controller.current?.abort();
              saving(false);
              fail("Save interrupted. Check History after reconnecting.");
            }}
          >
            Cancel
          </button>
        )}
        {error && persist && (
          <button className="secondary" onClick={() => void save(true)}>
            Keep temporarily
          </button>
        )}
        {!todayEntry && (
          <button
            className="text"
            onClick={() =>
              edit(s?.entries.find((e) => e.local_date === today) || blank())
            }
          >
            Back to today
          </button>
        )}
        <span role="status">{notice}</span>
        {saved && (
          <button className="text" onClick={() => navigate("radar")}>
            View updated radar
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
    </div>
  );
  const ai = !!(cloud && config.ai && s.prefs.ai_processing_enabled);
  const radar = s && (
    <Radar entries={s.entries} open={more} edit={edit} saved={saved} />
  );
  const brandNew = !s && !admin && page !== "resources";
  useEffect(() => {
    if (!s) return;
    const el = document.querySelector(".stress_level");
    if (!el) return;
    let visible = true;
    const paint = () =>
      el.classList.toggle(
        "paused",
        document.hidden ||
          !visible ||
          document.activeElement?.matches(
            "input:not([type=radio]),textarea",
          ) === true,
      );
    const observer = new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting;
      paint();
    });
    observer.observe(el);
    const events = ["visibilitychange", "focusin", "focusout"];
    events.forEach((k) => document.addEventListener(k, paint));
    return () => {
      observer.disconnect();
      events.forEach((k) => document.removeEventListener(k, paint));
    };
  }, [reset, !!s]);
  return (
    <MotionConfig reducedMotion={motion ? "never" : "always"}>
      {welcome ? (
        <Welcome
          config={config}
          current={s}
          end={() => void end()}
          start={start}
          more={more}
          motion={motion}
          page={page}
        />
      ) : (
        <div className="sage-ui app">
          <header className="top">
            <div>
              <Brand dashboard={!!s} />
              {s && <nav>{routes}</nav>}
              <div className="actions">
                <SupportButton open={() => help()} />
                {s && (
                  <>
                    <button
                      className="exit"
                      onClick={() => void end()}
                      title={signedIn ? "Sign out" : "End session"}
                      aria-label={signedIn ? "Sign out" : "End session"}
                    >
                      <LogOut size={20} />
                    </button>
                    <button
                      className="menu"
                      aria-label="Open navigation"
                      onClick={() => more("Menu")}
                    >
                      <Menu />
                    </button>
                  </>
                )}
              </div>
            </div>
          </header>
          <main
            className={"workspace " + (page === "check-in" ? "" : "narrow")}
            key={reset}
          >
            {active && s && (
              <div className="welcome-row">
                <div>
                  <span className="mode">
                    <ShieldCheck size={16} />
                    {status}
                    {demo ? " · Final-year student" : ""}
                  </span>
                  {page === "check-in" && (
                    <h1>
                      {s.name ? "Welcome, " + s.name : "How are you today?"}
                    </h1>
                  )}
                </div>
                <div className="actions">
                  {demo && (
                    <>
                      <button
                        className="secondary"
                        onClick={() => help(danger("I am in immediate danger"))}
                      >
                        <FlaskConical size={16} />
                        Crisis Safety Test
                      </button>
                      <button
                        className="secondary"
                        onClick={() => start(fresh(true))}
                      >
                        <RotateCcw size={16} />
                        Reset demo
                      </button>
                    </>
                  )}
                  {page !== "radar" && (
                    <button
                      className="secondary brief-short"
                      onClick={() => more("Counselor Handoff Brief")}
                    >
                      <FileText size={16} />
                      Counselor brief
                    </button>
                  )}
                </div>
              </div>
            )}
            {config.resources.announcement && (
              <p className="notice">{config.resources.announcement}</p>
            )}
            {s && (
              <div hidden={page !== "check-in"} className="dash-grid">
                <section className="panel checkin">
                  <div className="section-title">
                    <h2>30-second check-in</h2>
                    <span className="subtle flex items-center gap-2">
                      <CalendarDays size={16} />
                      {pretty(entry.local_date, true)}
                    </span>
                  </div>
                  <p className="subtle">
                    Every field is optional. Only saved entries update the
                    radar.
                  </p>
                  {demo && (
                    <div className="sample">
                      <strong>Aarav’s fictional update</strong>
                      <button
                        className="secondary"
                        disabled={busy}
                        onClick={() => {
                          setEntry(example());
                          success(false);
                          fail("");
                          say("Sample loaded · unsaved");
                        }}
                      >
                        Load sample
                      </button>
                    </div>
                  )}
                  {demo &&
                    entry.journal_text === example().journal_text &&
                    !saved && (
                      <p className="notice">
                        {entry.journal_text} · {entry.sleep_hours}h sleep ·
                        Energy {entry.energy}/5 · Workload {entry.workload}/5
                      </p>
                    )}
                  {saveArea}
                  <div className="controls" inert={busy}>
                    <RatingSelector
                      field="stress_level"
                      entry={entry}
                      change={change}
                    />
                    <RatingSelector
                      field="mood"
                      entry={entry}
                      change={change}
                    />
                    <RatingSelector
                      field="energy"
                      entry={entry}
                      change={change}
                    />
                    <Sleep entry={entry} change={change} />
                    <RatingSelector
                      field="workload"
                      entry={entry}
                      change={change}
                    />
                    <TagGrid
                      value={entry.confirmed_tags}
                      set={(confirmed_tags) => change({ confirmed_tags })}
                    />
                    <JournalEditor
                      key={entry.local_date}
                      set={(v) => change({ journal_text: v || null })}
                      value={entry.journal_text || ""}
                      confirmed={entry.confirmed_tags}
                      add={(t) =>
                        change({ confirmed_tags: [...entry.confirmed_tags, t] })
                      }
                      urgent={() => help()}
                      cloud={ai}
                      stored={!!(persist && s.prefs.journal_storage_enabled)}
                    />
                  </div>
                  {saveArea}
                  <SuggestionAssistant
                    cloud={ai}
                    media={config.resources.media}
                    urgent={() => help()}
                  />
                </section>
                {page === "check-in" && <aside>{radar}</aside>}
              </div>
            )}
            {page === "radar" && s && radar}
            {page === "history" && s && (
              <div className="panel stack">
                <h1>History</h1>
                <p className="subtle">
                  One check-in per local date. Editing a day replaces its saved
                  values.
                </p>
                <span role="status">{notice}</span>
                {!s.entries.length && (
                  <p>
                    No check-ins yet.{" "}
                    <a className="text" href="#/check-in">
                      Start a check-in
                    </a>
                  </p>
                )}
                {[...s.entries].reverse().map((e) => (
                  <section className="history" key={e.local_date}>
                    <div className="section-title">
                      <h3>{pretty(e.local_date, true)}</h3>
                      <button className="text" onClick={() => edit(e)}>
                        Edit
                      </button>
                      <button
                        className="text"
                        onClick={() => {
                          remove(e);
                          fail("");
                          more("Delete entry");
                        }}
                      >
                        Delete
                      </button>
                    </div>
                    <p>
                      {[
                        e.stress_level && "Stress " + e.stress_level + "/5",
                        e.mood && "Mood " + e.mood + "/5",
                        e.energy && "Energy " + e.energy + "/5",
                        e.sleep_hours != null
                          ? "Sleep " + e.sleep_hours + "h"
                          : null,
                        e.bedtime_local && "Bedtime " + e.bedtime_local,
                        e.workload && "Workload " + e.workload + "/5",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    <small>{e.confirmed_tags.join(" · ")}</small>
                    {e.journal_text && (
                      <details>
                        <summary>Private reflection</summary>
                        <p>{e.journal_text}</p>
                      </details>
                    )}
                  </section>
                ))}
              </div>
            )}
            {page === "resources" && (
              <div className="panel stack">
                <h1>Resources</h1>
                <Support resource={config.resources} />
              </div>
            )}
            {page === "settings" && s && (
              <Settings
                s={s}
                config={config}
                update={(next) => {
                  update(next);
                  if (next.entries !== s.entries) resetEditor(next);
                }}
                end={() => void end()}
                motion={!quiet}
                toggle={() => reduce(!quiet)}
                openDraft={(d) => {
                  selectDraft(d);
                  open("Counselor Handoff Brief");
                }}
              />
            )}
            {admin && config.admin && (
              <Admin
                key={page}
                page={page.split("/")[1]}
                end={() => void end()}
              />
            )}
            {!active && page !== "resources" && !(admin && config.admin) && (
              <div className="panel stack">
                <h1>{pending ? "Opening Ember…" : "Page not found"}</h1>
                <a className="text" href={brandNew ? "#/" : "#/check-in"}>
                  {s ? "Back to dashboard" : "Back to Ember"}
                </a>
              </div>
            )}
          </main>
          <Foot more={more} />
        </div>
      )}
      {panel && (
        <Modal
          title={panel}
          wide={panel === "Counselor Handoff Brief"}
          close={() => open("")}
          help={() => help()}
        >
          {panel === "Menu" ? (
            <nav>
              {routes}
              <button onClick={() => void end()}>
                {signedIn ? "Sign out" : "End session"}
              </button>
            </nav>
          ) : panel === "Counselor Handoff Brief" && s ? (
            <Brief session={s} draft={draft} help={() => help()} />
          ) : panel === "Grounding" ? (
            <Grounding close={() => open("")} />
          ) : panel === "Delete entry" ? (
            <div className="stack">
              <p>
                Remove {deleting && pretty(deleting.local_date)} from history
                and the radar? Review or remove any saved drafts in Settings
                separately.
              </p>
              <p>{error}</p>
              <button
                className="primary"
                disabled={busy}
                onClick={() => void deleteEntry()}
              >
                Confirm deletion
              </button>
            </div>
          ) : panel === "Sign-out incomplete" ? (
            <p>
              Your screen is clear, but server sign-out was not confirmed.
              Reconnect and sign out again before leaving a shared device.
            </p>
          ) : (
            <Info privacy={panel === "Privacy"} />
          )}
        </Modal>
      )}
      {support && (
        <Modal title="Get support" close={() => show("")}>
          <Support
            resource={config.resources}
            simulation={support === "simulation"}
          />
        </Modal>
      )}
    </MotionConfig>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
if (import.meta.env.PROD && !gateway && "serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js").catch(() => {});
