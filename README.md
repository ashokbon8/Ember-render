# Ember

Ember is a PS02 student wellness prototype. A student can compare two weeks of voluntary records, explore the evidence behind a change and prepare an editable counseling brief. The Drift Radar rule is illustrative and has no clinical validation. Ember cannot diagnose conditions, monitor emergencies or send an alert.

## Login and privacy

Use **Create account** at `/#/login` to set your student email and a unique Ember password of at least 12 characters. Enter those two fields on future visits. Each private Site visitor can create one student login. The host checks private Site membership separately. An email is a login identifier, with no mailbox verification or email recovery in the hosted prototype. D1 stores a hashed visitor identifier, hashed email, salt, password verifier and rate-limit counters. Check-ins remain in memory until sign-out or reload.

The owner page at `/#/admin/login` requires separate provisioning. A student login cannot grant admin access.

Every page uses the light sage, cream and forest-green design. Rating illustrations retain distinct colors for each level.

## Run locally

Use Node 22.12 or newer, npm and Python 3.12. The static demo needs no account, database, model or external media. Run these commands from the project root.

```sh
npm ci
npm run build
npx vite preview --host 127.0.0.1
```

Open the printed local URL. Use `npm run dev` for Vite development. The production build includes the offline worker and the source download in About PS02. Open via localhost or HTTPS. Directly opening an HTML file from disk does not provide an origin for modules or the worker.

The browser uses sessionStorage for demo and temporary check-ins. A browser may restore closed tabs. Use End session before leaving a shared computer. No account data, tokens or Suggestion conversation are stored in that tab repository. The service worker stores only the fixed product assets. Use a separate origin for a cloud instance. Keep any production deployment private until the release checks in HANDOFF.md are complete.

## Test

```sh
npm run build:site
npm run lint
npm test
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
python -m unittest discover -s tests -v
npm run test:browser
```

The browser suite uses Chromium at /usr/bin/chromium if present. Otherwise install it with `npx playwright install chromium`. Install Poppler utilities for pdfinfo and pdftotext. The suite serves the compiled Worker in memory on a local test origin, with synthetic trusted identity headers. It uses synthetic data, including a simulated consent and streaming test. The PostgreSQL test uses PGlite with a miniature Auth schema. See HANDOFF.md for verification limits.

## Optional FastAPI and Supabase installation

For persistent student accounts with email and password, host the Python gateway and its copy of dist from `npm run build` on one dedicated HTTPS origin. Do not put server variables in Vite, Git, chat or browser code. Start with a separate authorized nonproduction project and disposable test identities.

1. Run the build. Copy .env.example to .env and keep DEMO_MODE=true during setup. The development default origin is http://localhost:8000. Set APP_BASE_URL to the exact browser origin without a path. Only loopback development uses a nonsecure cookie. Set up TLS for all other hosts.
2. Review and apply supabase/migrations/0001_ember.sql followed by 0002_owner.sql and 0003_owner_password.sql in the isolated project's SQL editor or through its migration pipeline. Both run transactionally. No real seed records are supplied. Enable the Data API for public. Never expose ember_private through PostgREST or add the wellness tables to a public subscription.
3. Enable Supabase email/password authentication with email confirmation. Use asymmetric ES256 or RS256 signing keys. Set the Auth site URL and allowlisted redirects to APP_BASE_URL. Configure the verification email link as `{{ .SiteURL }}/api/auth/confirm?token_hash={{ .TokenHash }}&type=email` and the reset email link as `{{ .SiteURL }}/api/auth/confirm?token_hash={{ .TokenHash }}&type=recovery`. Disable access logs, query logging, body capture, proxy caching and third-party metrics for authentication and API requests. Use a dedicated test inbox before enabling recovery for anyone else.
4. Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY on the server. Use a publishable key with the sb_publishable_ prefix. Keep SUPABASE_SECRET_KEY empty unless enabling reauthenticated account deletion. Only the Auth deletion operation uses this optional key. GEMINI_API_KEY is optional. The adapter uses Google Gemini 2.5 Flash. Review provider availability, data processing and retention terms before enabling it.
5. Set DEMO_MODE=false for the isolated integration test only. Start the gateway with `python -m uvicorn backend.server:app --host 127.0.0.1 --port 8000 --workers 1 --no-access-log`. Use the exact configured origin. The compiled HTML served by FastAPI activates the gateway. A standalone Vite server always runs the local interface. OAuth and persistent remember-me controls are intentionally absent.
6. Sign in as a test student. In Settings, enable history and separately choose whether to store raw reflections. AI processing also defaults off. Each cloud assistant or reflection request requires an additional review. Disabling history preserves existing rows and stops new writes. Delete reflections removes journal-only rows. Delete history also removes saved drafts. Backups follow the provider's retention policy.

### Test isolation before use

Use an empty pair of dedicated accounts. The optional `python tests/staging.py` suite uses only EMBER_TEST_URL, EMBER_TEST_PUBLISHABLE_KEY, EMBER_TEST_A_EMAIL, EMBER_TEST_A_PASSWORD, EMBER_TEST_B_EMAIL and EMBER_TEST_B_PASSWORD supplied through the test runner's secret store. It skips unless EMBER_DISPOSABLE_TEST_PROJECT=yes. It will create, change and clean up test rows. It will stop on accounts with existing check-ins, drafts or preferences. Never run this against production.

Also test two separate browser profiles. Save a stress-only check-in as A, edit the same day, reload, inspect/export it and confirm B cannot read it. Test consent refusal, stored reflection erasure, cloud connection loss, recovery, logout and session refresh. Check direct REST and RPC access using each identity. Verify hard deletion only on a separate disposable account with permission. Keep credentials out of screenshots.

### Private Sites integration

Build with `npm run build:site` to produce `dist/server/index.js`. Deploy this Worker only behind the authenticated ChatGPT Sites dispatch layer. The platform supplies verified visitor headers. An ordinary web host that accepts such headers from a client is unsafe. Bind D1 as DB for the separate student password check. The Worker returns only a verification flag. Demo and temporary sessions continue to work without a live identity request. The separate static local build has no platform sign-in.

For optional owner access through Sites, provision the gateway below on a dedicated trusted HTTPS origin. Set APP_BASE_URL on the gateway to the exact external Site origin for origin validation. Configure EMBER_ADMIN_ORIGIN in the Worker environment to the HTTPS gateway origin without a trailing slash or path. Use a dedicated gateway deployment for this integration. Restrict its external routes to `/api/config`, `/api/auth/login`, `/api/auth/mfa`, `/api/auth/logout`, `/api/admin/overview` and `/api/admin/resources`. The Worker passes only the secure gateway session cookie. Site identity headers and unrelated cookies stay on Sites. The Worker does not proxy student storage or AI requests. Keep EMBER_ADMIN_ORIGIN unset until the owner and database have passed staging verification.

### Single-owner provisioning and recovery

Administration defaults to disabled. An operator must confirm the designated owner's email and immutable Auth UUID out of band, verify email confirmation and choose the login policy through authorized Supabase maintenance. Configure EMBER_ADMIN_EMAIL, EMBER_ADMIN_USER_ID and EMBER_OWNER_LOGIN=password on the gateway. Use a unique high-entropy, randomly generated server-only EMBER_ADMIN_GATEWAY_SECRET of at least 40 characters. Never send this secret to the browser. The required singleton row in ember_private.owner_binding binds the UUID, exact lowercase confirmed email and SHA-256 digest of the UTF-8 secret. Use trusted parameterized maintenance tooling to insert the digest, never a raw secret in SQL history.

For a new password-only owner, explicitly set password_login=true in the singleton binding. This requires a verified password session with no enrolled factors. Existing owner bindings retain two-factor authentication by default. Keep EMBER_OWNER_LOGIN=totp for existing TOTP accounts. Password-only access is less resistant to credential theft. The owner signs in at /#/admin/login with their email and password. Authorization verifies the signed token, current user, active database session, authentication method, singleton and server proof. The maximum gateway session is eight hours, with a 15-minute idle limit and five-minute sign-in freshness for changes. Admin access can end earlier on token expiry. Reauthenticate to continue. Only aggregate account counts, allowlisted public settings, the licensed catalog selection and restricted audit events are available. The owner has no general read grant on student wellness data.

Revoke the old binding first during transfer. Revoke Auth sessions, invalidate gateway sessions by restarting the single worker, rotate the proof, record the change in the maintenance audit and only then bind one newly verified owner. Recovery requires operator identity verification. There is no fallback account. Successful operations age out of the database log on subsequent operations after 30 days. Configure the deployment's restricted event log sink for the same maximum retention. Logs are not tamper-proof. The prototype stores sessions and rate limits in one process. Before horizontal scaling, implement shared atomic revocation, expiry and rate limiting and repeat the full identity audit.

### Product boundaries

A professional counselling number was supplied without verification. Calling is disabled until authorized review. No general support number or private contact was supplied. A student can enter an authorized international number temporarily in the support panel. Emergency instructions are independent of configuration. No unsolicited calls are made.

The source includes a temporary generated meditation illustration because the reference images were missing. The cutout is a transparent WebP with subtle breathing motion. Three independent Three.js meshes and CSS fallback highlights create the glass spheres. The dashboard uses locally drawn SVG artwork. Fonts are Inter and Lora via Fontsource. The included media catalog documents original speech-free audio and video. Regeneration with tools_media.py requires NumPy and FFmpeg. It is unnecessary for a normal build.

### Developer references

- [Supabase Auth](https://supabase.com/docs/guides/auth)
- [Row Level Security](https://supabase.com/docs/guides/database/postgres/row-level-security)
- [API keys](https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys)
- [Verified claims](https://supabase.com/docs/reference/python/auth-getclaims)
