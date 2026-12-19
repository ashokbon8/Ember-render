import {
  Component,
  lazy,
  Suspense,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  ArrowRight,
  Eye,
  EyeOff,
  HeartHandshake,
  LockKeyhole,
  Mail,
  ShieldCheck,
  Sprout,
  Trophy,
  UserRound,
} from "lucide-react";
import { fresh, type Session } from "./model";
import { account, api, hosted, type Config } from "./api";
const Spheres = lazy(() => import("./Spheres"));
class SceneBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
export function Lotus() {
  return (
    <svg
      viewBox="0 0 72 56"
      className="lotus"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M36 1C24 13 23 27 36 41C49 27 48 13 36 1Z" />
      <path
        d="M10 12C10 30 19 41 33 44C24 34 23 28 23 21Q18 15 10 12M62 12C62 30 53 41 39 44C48 34 49 28 49 21Q54 15 62 12"
        opacity=".88"
      />
      <path
        d="M0 30C7 48 22 55 36 49C50 55 65 48 72 30L60 34Q51 47 36 47Q21 47 12 34Z"
        opacity=".73"
      />
    </svg>
  );
}
export function Brand({ dashboard = false }: { dashboard?: boolean }) {
  return (
    <a
      className="brand"
      aria-label="Ember home"
      href={dashboard ? "#/check-in" : "#/"}
    >
      <Lotus />
      <span>
        Ember{!dashboard && <small>AI Mental Wellness Platform</small>}
      </span>
    </a>
  );
}
export function SupportButton({ open }: { open: () => void }) {
  return (
    <button onClick={open} className="help">
      <HeartHandshake size={20} />
      Get support
    </button>
  );
}
export function Foot({ more }: { more: (s: string) => void }) {
  return (
    <footer>
      <button onClick={() => more("Privacy")}>Privacy</button>
      <span />
      <button onClick={() => more("About PS02")}>About PS02</button>
      <span />
      <button onClick={() => more("Get support")}>Get support</button>
    </footer>
  );
}
type LoginProps = {
  config: Config;
  start: (s: Session) => void;
  more: (s: string) => void;
  motion: boolean;
  page: string;
  current: Session | null;
  end: () => void;
};
function Auth({
  start,
  page,
  admin,
  locked = false,
}: {
  locked?: boolean;
  start: (s: Session) => void;
  page: string;
  admin: boolean;
}) {
  const [email, setEmail] = useState(""),
    [pw, setPw] = useState(""),
    [see, setSee] = useState(false),
    [busy, setBusy] = useState(false),
    [notice, say] = useState("");
  const [factor, setFactor] = useState(""),
    [otp, setOtp] = useState("");
  const [ownerSetupCode, setOwnerSetupCode] = useState("");
  const [authenticatorKey, setAuthenticatorKey] = useState("");
  const signup = page === "register",
    reset = page === "recover",
    change = page === "new-password";
  const title = admin
    ? "Admin login"
    : signup
      ? "Create account"
      : reset
        ? "Reset password"
        : change
          ? "New password"
          : "Welcome back";
  const action = signup
    ? "Create account"
    : reset
      ? "Send recovery email"
      : change
        ? "Update password"
        : factor
          ? "Verify code"
          : "Sign in";
  async function submit() {
    if (busy || locked) return;
    setBusy(true);
    say("");
    try {
      if (hosted && !admin) {
        const user = await api<{ verified: boolean }>(
          signup ? "site/register" : "site/login",
          { email: email.trim(), password: pw },
        );
        if (!user.verified) throw Error();
        start({
          ...fresh(false),
          mode: "site",
          name: email.trim().split("@")[0].slice(0, 60),
        });
        return;
      }
      if (factor) {
        await api("auth/mfa", { factor, code: otp });
        location.hash = "/admin/dashboard";
        return;
      }
      const path = signup
        ? "signup"
        : reset
          ? "recover"
          : change
            ? "password"
            : "login";
      const res = await api<{
        factor?: string;
        verified?: boolean;
        authenticator_key?: string;
      }>(
        "auth/" + path,
        change
          ? { password: pw }
          : reset
            ? { email }
            : {
                email,
                password: pw,
                owner: admin,
                ...(admin && ownerSetupCode
                  ? { owner_setup_code: ownerSetupCode }
                  : {}),
              },
      );
      if (reset || signup) {
        say("If eligible, check your email for the next step.");
        setPw("");
        return;
      }
      if (change) {
        say("Password updated. Sign in again.");
        setPw("");
        return;
      }
      if (admin) {
        if (res.verified === true) {
          location.hash = "/admin/dashboard";
          return;
        }
        if (!res.factor) throw Error();
        setFactor(res.factor);
        setAuthenticatorKey(res.authenticator_key || "");
        setOwnerSetupCode("");
        setPw("");
        return;
      }
      start(await account());
    } catch {
      say(
        "Unable to continue. Check your details and connection, then try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="auth-form"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <h2>{title}</h2>
      <p>
        {factor
          ? "Enter the six-digit code from your authenticator."
          : signup
            ? "Use a new Ember password of at least 12 characters."
            : reset
              ? "Enter your account email."
              : change
                ? "Choose at least 10 characters."
                : admin
                  ? "Only the verified owner can continue."
                  : "Sign in to your student account"}
      </p>
      {authenticatorKey && (
        <div className="security-box">
          <p>
            In your authenticator app, add a time-based account named Ember and
            enter this setup key. Then enter the six-digit code below.
          </p>
          <code style={{ overflowWrap: "anywhere" }}>{authenticatorKey}</code>
          <p>Keep this setup key private.</p>
        </div>
      )}
      {factor ? (
        <label>
          Authenticator code
          <input
            inputMode="numeric"
            pattern="[0-9]{6}"
            required
            value={otp}
            autoComplete="one-time-code"
            onChange={(e) => setOtp(e.target.value)}
          />
        </label>
      ) : (
        <>
          {!change && (
            <label>
              Email address
              <div>
                <Mail size={19} />
                <input
                  disabled={locked}
                  type="email"
                  value={email}
                  autoComplete="username"
                  required
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </label>
          )}
          {!reset && (
            <label>
              Password
              <div>
                <LockKeyhole size={19} />
                <input
                  disabled={locked}
                  type={see ? "text" : "password"}
                  autoComplete={
                    signup || change ? "new-password" : "current-password"
                  }
                  minLength={signup || change ? 12 : 1}
                  maxLength={128}
                  required
                  value={pw}
                  onChange={(e) => setPw(e.target.value)}
                />
                <button
                  type="button"
                  disabled={locked}
                  aria-label={see ? "Hide password" : "Show password"}
                  onClick={() => setSee(!see)}
                >
                  {see ? <EyeOff /> : <Eye />}
                </button>
              </div>
            </label>
          )}
        </>
      )}
      {admin && !factor && !locked && (
        <details>
          <summary>First-time owner setup</summary>
          <label>
            Owner setup code
            <input
              type="password"
              maxLength={128}
              autoComplete="off"
              value={ownerSetupCode}
              onChange={(event) => setOwnerSetupCode(event.target.value)}
            />
          </label>
        </details>
      )}
      {!hosted && !admin && !reset && !signup && !change && (
        <a href="#/recover">Forgot password?</a>
      )}
      {notice && <p role="status">{notice}</p>}
      {locked && (
        <p className="lock-note">
          <strong>Admin access is locked</strong>
          <br />
          Owner setup is required before sign-in.{" "}
          {import.meta.env.PROD && !import.meta.env.VITE_RENDER && (
            <a href="/ember-project.zip" download>
              Download setup guide and source
            </a>
          )}
        </p>
      )}
      <button disabled={busy || locked} className="enter">
        {busy ? "Please wait…" : action}
        <ArrowRight />
      </button>
      <div className="auth-links">
        {!admin && (
          <a href={signup || reset || change ? "#/" : "#/register"}>
            {signup || reset || change ? "Sign in" : "Create account"}
          </a>
        )}
        {admin ? (
          <a href="#/login">Back to student login</a>
        ) : (
          <a href="#/admin/login">
            <ShieldCheck size={16} /> Admin login
          </a>
        )}
        {(admin || signup || !hosted) && (
          <a href="#/local">Demo & temporary session</a>
        )}
      </div>
    </form>
  );
}
function AccessCard({
  config,
  start,
  page,
  current,
  end,
}: Pick<LoginProps, "config" | "start" | "page" | "current" | "end">) {
  const admin =
    page === "admin/login" || page.startsWith("admin/") || page === "admin";
  if (current)
    return (
      <div className="session-return">
        <div className="crest">
          <i />
          <Lotus />
          <i />
        </div>
        <h2>{admin ? "Admin login" : "Welcome back"}</h2>
        <p>
          {admin
            ? "End your current session before switching to admin login."
            : "A session is already open in this tab."}
        </p>
        <a className="enter" href="#/check-in">
          Return to dashboard
        </a>
        <button className="switch-login" onClick={end}>
          End session and {admin ? "open admin login" : "sign in again"}
        </button>
      </div>
    );
  if (admin)
    return (
      <Auth key={page} page={page} start={start} admin locked={!config.admin} />
    );
  if (page !== "local" && config.cloud)
    return <Auth key={page} page={page} start={start} admin={false} />;
  const site = hosted && page !== "local";
  if (site && page === "register")
    return <Auth key={page} page={page} start={start} admin={false} />;
  return (
    <>
      {site ? (
        <>
          <Auth page="login" start={start} admin={false} />
          <div className="divider">or continue without signing in</div>
        </>
      ) : (
        <>
          <div className="crest">
            <i />
            <Lotus />
            <i />
          </div>
          <h2>Choose a session</h2>
        </>
      )}
      <div className="choices">
        <button
          className="choice"
          aria-label="Continue in Demo (Aarav)"

          onClick={() => start(fresh(true))}
        >
          <span className="choice-icon">
            <UserRound />
          </span>
          <span>
            <strong>Continue in Demo (Aarav)</strong>
            <small>Explore fictional check-ins</small>
          </span>
        </button>
        <button
          className="choice"
          aria-label="Start temporary session"

          onClick={() => start(fresh(false))}
        >
          <span className="choice-icon lilac">
            <Sprout />
          </span>
          <span>
            <strong>Temporary session</strong>
            <small>Start with a blank check-in</small>
          </span>
        </button>
      </div>
      {!site && (
        <div className="login-footer">
          {page === "local" && (hosted || config.cloud) && (
            <a href="#/login">Student login</a>
          )}
          <a href="#/admin/login">
            <ShieldCheck size={18} />
            Admin login
          </a>
        </div>
      )}
    </>
  );
}
export function Welcome({
  config,
  start,
  more,
  motion,
  page,
  current,
  end,
}: LoginProps) {
  const [gl, setGl] = useState(false),
    [typing, setTyping] = useState(false);
  useEffect(() => {
    if (!motion) return;
    try {
      const context = document
        .createElement("canvas")
        .getContext("webgl2", { failIfMajorPerformanceCaveat: true });
      if (context) {
        context.getExtension("WEBGL_lose_context")?.loseContext();
        setGl(true);
      }
    } catch {
      /* the static highlights stay visible */
    }
  }, [motion]);
  return (
    <div
      className={"welcome " + (typing ? "still" : "")}
      onFocus={(e) => setTyping(e.target.tagName === "INPUT")}
      onBlur={() => setTyping(false)}
      onPointerMove={(e) => {
        if (!typing && motion && e.pointerType === "mouse") {
          e.currentTarget.style.setProperty(
            "--light",
            (e.clientX / innerWidth) * 100 + "%",
          );
          e.currentTarget.style.setProperty(
            "--offset",
            (e.clientX / innerWidth - 0.5) * 7 + "px",
          );
        }
      }}
    >
      <div className="aurora" aria-hidden="true" />
      <header className="welcome-head">
        <Brand />
        <div className="head-right">
          <span className="badge">
            <Trophy size={17} />
            PS02 – Hackathon
          </span>
          <SupportButton open={() => more("Get support")} />
        </div>
      </header>
      <main className="split">
        <section className="intro">
          <div className="intro-copy">
            <h1>
              Find Your Inner{" "}
              <em>
                Calm
                <svg viewBox="0 0 165 20" aria-hidden="true">
                  <path d="M2 15Q72 -8 161 9Q99 1 7 18Z" />
                  <path d="M28 18Q95 4 151 13Q91 8 28 18Z" />
                </svg>
              </em>
            </h1>
            <p>A little space for yourself, every day.</p>
          </div>
          <div className="portrait" aria-hidden="true">
            <div className="halo" />
            <div className="floor" />
            <img src="/meditation-fallback.webp" alt="" fetchPriority="high" />
            <div className="orb orange large" />
            <div className="orb orange small" />
          </div>
        </section>
        <div className="card-place">
          <div className="orb sage" aria-hidden="true" />
          <section className="glass">
            <AccessCard
              key={page}
              current={current}
              end={end}
              config={config}
              start={start}
              page={page}
            />
          </section>
        </div>
      </main>
      <Foot more={more} />
      {gl && motion && (
        <SceneBoundary>
          <Suspense fallback={null}>
            <Spheres active={!typing} />
          </Suspense>
        </SceneBoundary>
      )}
    </div>
  );
}
