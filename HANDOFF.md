# Ember handoff

## Run

Use Node 24 or later and Python 3.12. Run `npm ci`, `npm run build` and `npx vite preview --host 127.0.0.1`. See README.md for the optional same-origin FastAPI installation, two-account tests, TLS, recovery links, database migrations and private owner setup. No account, hosting secret or privileged access is bundled.

## What shipped

- The private Site uses the Worker in worker/index.mjs for email and password sign-in scoped to the private Site visitor. The hosted login, admin login, dashboard, charts, settings and support pages share a light green theme. The hosted student session keeps check-ins in memory. Admin access stays locked without the verified owner gateway.
- The static site contains a working local student experience with no external service dependency. The landing page offers Aarav’s synthetic demo and a blank temporary session. No login or recovery credentials are collected in this mode.
- src/Welcome.tsx, src/Spheres.tsx and src/welcome.css provide the welcome screen, conditional auth forms, three glass meshes and reduced-motion fallback. The later dashboard screenshot guided the change from dark orange styling to sage. The generated temporary cutout in public/meditation-fallback.webp is an illustration. No reference mockup or rigged model was available.
- src/main.tsx, Art.tsx, Radar.tsx, model.ts and app.css implement check-ins, local calendar calculations, transitions, navigation and evidence. The demo responds to the local write immediately. The optional backend provides POST event streaming after a committed cloud save.
- src/Assistant.tsx, src/Panels.tsx and public/media implement private questions, local suggestions, separately consented reflections, original media, support, the grounding timer and editable print brief. Contact verification is outstanding. Dial links stay off by default.
- src/Account.tsx, src/api.ts, backend/ and supabase/migrations/ provide the account gateway, explicit consent, optional Gemini requests, owner controls and isolated tables. No pre-existing repository or student records were present.
- tests/ contains the checks. evidence/ contains example Chromium screenshots and the edited, one-page synthetic brief. The owner dashboard screenshot uses a simulated identity and synthetic totals. The production ZIP includes the project files and this evidence.

## Verification

| Check | Result | Evidence and limits |
| --- | --- | --- |
| Production build and TypeScript | Pass | npm run build:site runs tsc --noEmit, Vite and Worker bundling. The Three.js bundle loads separately. |
| Frontend lint | Pass | npm run lint |
| Analysis, local safety and PostgreSQL | Pass | npm test, 8 tests. Worker checks include missing identity, denied privilege claims, cross-origin submissions and cookie filtering. Both migrations applied in PGlite against a synthetic Auth schema. Checked two students and one owner, isolation, withdrawal, consent bypass, duplicate owner rejection and session revocation. The local safety rule averaged about 0.013 ms in one Node run of 10,000 synthetic checks. This excludes UI paint and all network latency. |
| FastAPI | Pass | python -m unittest discover -s tests -v, 11 tests. Checks include TOTP factor binding, disabled owner login and revoked session replay. Includes generated signing keys, invalid issuer, audience, signature and expiration, simulated owner identity changes, timeout, MFA level, logout, CSRF, redaction, validation, rate limiting and streaming failure. |
| Browser | Pass for covered cases | npm run test:browser, 16 Playwright tests on the compiled files in headless Chromium. The managed interactive preview relay timed out. Tests used an isolated request fixture for the compiled Worker with a synthetic platform identity. Password-only and TOTP owner login, aggregate views and inactivity expiry were simulated. One test supplies a simulated gateway and an aborted Gemini request. |
| Responsive screens | Pass for tested layouts | 320, 390, 768, 1024, 1440 and 1920 px. The welcome, admin login, dashboard and Resources fit without page overflow. Stress artwork measured 48, 64 and 88 px with a 22 px card radius. Desktop cards were 156 px high. Standard motion rendered the WebGL canvas. Reduced motion kept the static composition. |
| Workflow | Pass for tested flows | Synthetic sample, corrected weekly means, dated point focus, edit, copy, one-page A4 print, reset, safety, temporary session, reload, same-day update, deletion, tags, mobile menu, private reflection, touch, offline in-page use, media playback, switching and stopping. |
| Contacts | Partial | Tested missing configuration and normalized professional href synthetically. No real calls. No verified role, publication permission, personal contact or physical-device dialer verification. No emergency number was invented. |
| Live services and security release | Not run | No authorized live Supabase test project, confirmed owner, MFA enrollment, or Gemini key was supplied. python tests/staging.py skipped. Real email delivery, recovery, refresh, live RLS and RPC checks, owner UI, provider behavior and account deletion remain unverified. Administration is disabled here. |
| Remaining device checks | Not run | Physical phone browsers, full screen-reader audit, offline cold restart through hosting, sustained GPU frame timing, actual printers and long edited-sheet pagination across browsers. The sample PDF is verified in Chromium. |

The browser run exposed a four-pixel overflow from a rotated sphere highlight. The highlight now clips inside the sphere. The mobile chart preserves two-digit date labels and includes a date picker. Distinct Gemini controls now identify the question or reflection under review. The simulated consent test verifies no raw reflection in a check-in with journal storage off and no assistant upload on decline or an immediate-danger message.

Keep this build a private prototype. Complete the live security checks before collecting real student data. The local language matcher can miss or misinterpret distress, and model filters cannot guarantee safe or accurate output. Emergency guidance works independently of the model and the administrator.

## Two-minute judge walkthrough

1. **0–15 seconds.** Choose Continue in Demo (Aarav). Show the partial entry for today in History and return to Check-in. The three-day observation is absent.
2. **15–35 seconds.** Choose Load sample and Save Check-in. Inspect sleep averages of 7.7 h and 5.2 h. Open View updated radar, inspect the last three dates and explain that the rule uses sleep, low energy and two confirmed withdrawal-related tags. Stress has no role in it.
3. **35–60 seconds.** Generate the Counselor Handoff Brief. Remove the name, edit the opening and copy or print it. The reflection and assistant conversation are excluded.
4. **60–90 seconds.** Return to Check-in and find Suggestion. Choose “How can I manage exam stress?” and Send. Play, pause and stop each local media item. Explain that any configured Gemini request would have a separate preview.
5. **90–110 seconds.** Choose Crisis Safety Test and show the simulation label and immediate guidance. Close with Escape. Nothing was sent or called.
6. **110–120 seconds.** Reset demo. End the session and choose Temporary session to show the blank start.
