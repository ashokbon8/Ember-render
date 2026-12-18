import { useEffect, useState } from "react";
import {
  ShieldCheck,
  LogOut,
  Users,
  Server,
  Database,
  Sparkles,
} from "lucide-react";
import { api, type Config } from "./api";
import {
  pretty,
  problem,
  type Session,
  type Preferences,
  type Resource,
} from "./model";
import type { Draft } from "./Panels";
export function Settings({
  s,
  config,
  update,
  end,
  motion,
  toggle,
  openDraft,
}: {
  s: Session;
  config: Config;
  update: (s: Session) => void;
  end: () => void;
  motion: boolean;
  toggle: () => void;
  openDraft: (d: Draft) => void;
}) {
  const cloud = s.mode === "account";
  const site = s.mode === "site";
  const [name, setName] = useState(s.name),
    [notice, say] = useState(""),
    [busy, wait] = useState(false),
    [drafts, setDrafts] = useState<Draft[]>([]),
    [confirm, ask] = useState(""),
    [password, verify] = useState("");
  useEffect(() => {
    if (cloud)
      api<Draft[]>("briefs")
        .then(setDrafts)
        .catch(() => say("Could not load saved drafts."));
  }, [cloud]);
  async function act(fn: () => Promise<void>, message: string) {
    wait(true);
    say("");
    try {
      await fn();
      say(message);
    } catch {
      say("Change not confirmed. Check your connection or sign in again.");
    } finally {
      wait(false);
    }
  }
  const prefs = s.prefs;
  function setPrefs(k: keyof Preferences) {
    const p = { ...prefs, [k]: !prefs[k] };
    if (!p.history_storage_enabled) p.journal_storage_enabled = false;
    void act(async () => {
      await api("preferences", p, "PATCH");
      update({ ...s, prefs: p });
    }, "Privacy choices updated. Existing records are unchanged.");
  }
  function remove() {
    void act(async () => {
      if (confirm === "Delete account") {
        await api("account", { password }, "DELETE");
        end();
        return;
      }
      const raw = confirm === "Delete reflections";
      if (cloud) await api(raw ? "journals" : "history", {}, "DELETE");
      update({
        ...s,
        entries: raw
          ? s.entries
              .map((e) => ({ ...e, journal_text: null }))
              .filter((e) => !problem(e))
          : [],
        cloudDates: raw
          ? s.cloudDates.filter((t) =>
              s.entries.some(
                (e) =>
                  e.local_date === t && !problem({ ...e, journal_text: null }),
              ),
            )
          : [],
      });
      if (!raw) setDrafts([]);
      ask("");
    }, "Deletion completed.");
  }
  async function download() {
    const data = cloud
      ? await api("export")
      : { mode: s.mode, name: s.name, checkins: s.entries };
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
    );
    a.download = "ember-export.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  return (
    <div className="panel stack">
      <h1>Settings</h1>
      <h3>Profile</h3>
      <label>
        Preferred name
        <input
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <button
        className="secondary"
        disabled={busy}
        onClick={() =>
          act(async () => {
            if (cloud)
              await api(
                "profile",
                {
                  preferred_name: name.trim(),
                  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
                },
                "PATCH",
              );
            update({ ...s, name: name.trim() });
          }, "Name updated.")
        }
      >
        Save name
      </button>
      <label>
        <input type="checkbox" checked={!motion} onChange={toggle} /> Reduce
        motion
      </label>
      <h3>Privacy and storage</h3>
      {cloud ? (
        <>
          <p>
            Cloud saves go to Supabase. Turning storage off keeps old records
            available for export and deletion. New check-ins stay in memory.
            Editing a stored reflection while journal storage is off requires
            removing it or restoring permission first.
          </p>
          {(
            [
              [
                "history_storage_enabled",
                "Save my wellness history to my account",
              ],
              [
                "journal_storage_enabled",
                "Include raw private reflections in cloud history",
              ],
              [
                "ai_processing_enabled",
                "Offer Google Gemini for selected text after individual consent",
              ],
            ] as const
          ).map(([k, label]) => (
            <label key={k}>
              <input
                type="checkbox"
                disabled={
                  busy ||
                  (k === "journal_storage_enabled" &&
                    !prefs.history_storage_enabled) ||
                  (k === "ai_processing_enabled" && !config.ai)
                }
                checked={prefs[k]}
                onChange={() => setPrefs(k)}
              />
              {label}
            </label>
          ))}
          {!config.ai && (
            <small>Gemini is unavailable. Local guidance is active.</small>
          )}
          <h3>Saved brief drafts</h3>
          {!drafts.length && <p>No saved drafts.</p>}
          {drafts.map((d) => (
            <div key={d.id} className="actions">
              <button className="text" onClick={() => openDraft(d)}>
                Review {pretty(d.period_end, true)}
              </button>
              <button
                disabled={busy}
                className="secondary"
                onClick={() =>
                  act(async () => {
                    await api("briefs/" + d.id, {}, "DELETE");
                    setDrafts(drafts.filter((a) => a.id !== d.id));
                  }, "Draft removed.")
                }
              >
                Delete draft
              </button>
            </div>
          ))}
        </>
      ) : site ? (
        <p>
          You’re signed in to Ember. Check-ins and reflections stay in
          page memory. Refreshing or signing out of Ember clears them. Your
          ChatGPT session stays signed in.
        </p>
      ) : (
        <p>
          {s.mode === "demo"
            ? "Your demo starts with fictional check-ins."
            : "Your temporary check-ins start blank."}{" "}
          Records stay in this tab until you end your session. Account history
          and cloud AI are off.
        </p>
      )}
      <div className="actions">
        <button
          className="secondary"
          disabled={busy}
          onClick={() =>
            act(download, "Export prepared. Keep your downloaded file private.")
          }
        >
          Export {cloud ? "account" : "session"} data
        </button>
        {[
          "Delete reflections",
          "Delete history",
          ...(cloud && config.deletion ? ["Delete account"] : []),
        ].map((title) => (
          <button
            key={title}
            disabled={busy}
            className="text"
            onClick={() => ask(title)}
          >
            {title}
          </button>
        ))}
      </div>
      {confirm && (
        <div className="notice">
          <h3>{confirm}?</h3>
          <p>
            {confirm === "Delete account"
              ? "Your login, check-ins, preferences and saved drafts will be removed."
              : confirm === "Delete history"
                ? "All saved check-ins and brief drafts will be removed."
                : "Raw reflections will be removed. Previously saved briefs will remain."}{" "}
            This cannot be undone. Provider backups may remain for a retention
            period.
          </p>
          {confirm === "Delete account" && (
            <label>
              Re-enter your password
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => verify(e.target.value)}
              />
            </label>
          )}
          <div className="actions">
            <button className="primary" disabled={busy} onClick={remove}>
              Confirm deletion
            </button>
            <button
              className="text"
              onClick={() => {
                ask("");
                verify("");
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
      <div role="status">{notice}</div>
      <button className="secondary" onClick={end}>
        {cloud || site ? "Sign out" : "End session"}
      </button>
    </div>
  );
}
type Stats = {
  users: number;
  database: string;
  ai: string;
  resources: Resource;
  logs: { event: string; created_at: string }[];
};
const ownerPages = {
  dashboard: "Overview",
  users: "Accounts",
  resources: "Resources",
  settings: "Settings",
  "audit-logs": "Audit log",
};
export function Admin({ page, end }: { page: string; end: () => void }) {
  const [stats, load] = useState<Stats>(),
    [r, setResource] = useState<Resource>({}),
    [deadline, setDeadline] = useState(0),
    [submitting, setSubmitting] = useState(false),
    [note, say] = useState(""),
    [verified, check] = useState(false);
  useEffect(() => {
    let alive = true;
    say("");
    check(false);
    load(undefined);
    api<Stats>("admin/overview")
      .then((v) => {
        if (alive) {
          load(v);
          setResource(v.resources);
          setDeadline(Date.now() + 900000);
        }
      })
      .catch(() => {
        if (alive)
          say(
            "Owner access unavailable. Sign in with your authenticator to continue.",
          );
      });
    return () => {
      alive = false;
    };
  }, [page]);
  useEffect(() => {
    if (!stats || !deadline) return;
    const timeout = setTimeout(end, Math.max(0, deadline - Date.now()));
    const confirm = () => {
      if (Date.now() >= deadline) end();
    };
    document.addEventListener("visibilitychange", confirm);
    return () => {
      clearTimeout(timeout);
      document.removeEventListener("visibilitychange", confirm);
    };
  }, [deadline, stats, end]);
  function edit(next: Resource) {
    check(false);
    say("");
    setResource(next);
  }
  if (!stats)
    return (
      <div className="panel stack">
        <h1>Admin access</h1>
        <p role="status">{note || "Verifying access…"}</p>
        {note && (
          <a className="primary" href="#/admin/login">
            Admin login
          </a>
        )}
      </div>
    );
  return (
    <div className="panel stack owner-panel">
      <div className="owner-title">
        <div>
          <span className="mode">
            <ShieldCheck size={18} /> Verified owner · Private session
          </span>
          <h1>Ember administration</h1>
        </div>
        <button className="secondary" onClick={end}>
          <LogOut size={16} />
          End owner session
        </button>
      </div>
      <nav aria-label="Administration" className="actions">
        {Object.entries(ownerPages).map(([p, label]) => (
          <a
            aria-current={p === page ? "page" : undefined}
            className="secondary"
            key={p}
            href={"#/admin/" + p}
          >
            {label}
          </a>
        ))}
      </nav>
      {page === "dashboard" && (
        <>
          <h2>Platform overview</h2>
          <div className="owner-grid">
            <section>
              <Users />
              <h3>Registered accounts</h3>
              <strong>{stats.users.toLocaleString()}</strong>
            </section>
            <section>
              <Server />
              <h3>Application API</h3>
              <p>Responding</p>
            </section>
            <section>
              <Database />
              <h3>Database</h3>
              <p>{stats.database}</p>
            </section>
            <section>
              <Sparkles />
              <h3>Gemini</h3>
              <p>{stats.ai}</p>
            </section>
          </div>
          <h3>Session security</h3>
          <p>
            Owner access closes after 15 minutes without an admin request.
            Changes require a fresh sign-in within the last 5 minutes.
          </p>
        </>
      )}
      {page === "users" && (
        <>
          <h2>Registered accounts</h2>
          <p className="notice">{stats.users.toLocaleString()} total</p>
          <p>
            Only the account count is available. Individual profiles, check-ins,
            reflections and briefs stay private.
          </p>
        </>
      )}
      {page === "audit-logs" && (
        <>
          <h2>Recent admin activity</h2>
          {stats.logs?.length ? (
            stats.logs.map((l, i) => (
              <div className="owner-event" key={i}>
                <strong>
                  {(
                    {
                      mfa: "Two-factor sign-in",
                      overview: "Overview requested",
                      update: "Public settings updated",
                      logout: "Session closed",
                    } as Record<string, string>
                  )[l.event] || "Admin event"}
                </strong>
                <time dateTime={l.created_at}>
                  {new Date(l.created_at).toLocaleString()}
                </time>
              </div>
            ))
          ) : (
            <p>No recent activity.</p>
          )}
        </>
      )}
      {["resources", "settings"].includes(page) && (
        <fieldset className="stack" disabled={submitting}>
          {page === "settings" ? (
            <>
              <h2>Public settings</h2>
              <label>
                Announcement
                <input
                  value={r.announcement || ""}
                  maxLength={200}
                  onChange={(e) => edit({ ...r, announcement: e.target.value })}
                />
              </label>
            </>
          ) : (
            <>
              <h2>Public support and media</h2>
              <label>
                Approved public support phone
                <input
                  value={r.phone || ""}
                  onChange={(e) => edit({ ...r, phone: e.target.value })}
                />
              </label>
              <label>
                Support contact description
                <input
                  value={r.description || ""}
                  maxLength={120}
                  onChange={(e) => edit({ ...r, description: e.target.value })}
                />
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={!!r.professionalApproved}
                  onChange={(e) =>
                    edit({ ...r, professionalApproved: e.target.checked })
                  }
                />{" "}
                Enable verified professional counselling contact
              </label>
              <label>
                Licensed media
                <select
                  value={r.media || "both"}
                  onChange={(e) =>
                    edit({ ...r, media: e.target.value as Resource["media"] })
                  }
                >
                  <option value="both">Both sets</option>
                  <option value="dew">A quiet morning</option>
                  <option value="dusk">Evening keys</option>
                </select>
              </label>
            </>
          )}
          <label>
            <input
              type="checkbox"
              checked={verified}
              onChange={(e) => check(e.target.checked)}
            />{" "}
            I verified every active contact’s ownership, role and permission to
            publish.
          </label>
          <button
            disabled={!verified || submitting}
            className="primary"
            onClick={async () => {
              setSubmitting(true);
              try {
                await api(
                  "admin/resources",
                  { resources: r, verified },
                  "PATCH",
                );
                setDeadline(Date.now() + 900000);
                say("Configuration saved.");
                check(false);
              } catch {
                say("Review values or sign in again.");
              } finally {
                setSubmitting(false);
              }
            }}
          >
            {submitting ? "Saving…" : "Save public settings"}
          </button>
        </fieldset>
      )}
      {note && <p role="status">{note}</p>}
    </div>
  );
}
