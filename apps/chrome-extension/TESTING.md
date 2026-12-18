# وظيفتي AI | Wazifati AI – Chrome extension · Test report

**Result: all green on the release artifact.** Five clean passes, each one: build `dist/wazifati-extension-1.0.0.zip` → unzip into a fresh folder → run every suite against the **unzipped zip**.

| | |
|---|---|
| Artifact | `dist/wazifati-extension-1.0.0.zip` – 1,098,072 bytes (1.05 MB, limit 2 MB), 62 files |
| SHA-256 | `c40d6b9d2c18ca34fe6117e5c89d6143dc2838387218e61115fa6f64750ad606` (identical in all 5 passes – reproducible build) |
| Per pass | unit + browser fixtures **142/142** · E2E core **64/64** · E2E simple mode / 5-step setup **54/54** · E2E Wazifati cloud **33/33** = **293 checks** |
| Console | **0 unexpected console errors** in every suite (extension pages, popup, options, side panel, service worker, fixture pages) |
| Real backend | optional contract check against the real FastAPI backend (temp SQLite): **12/12** (`tests/integration-backend.mjs`) |

## Pass history
```
pass 1 00:29:15Z v1.0.0 build=ok sha256=c40d6b9d2c18ca34fe6117e5c89d6143dc2838387218e61115fa6f64750ad606 | UNIT: 142/142 passed | E2E: 64/64 checks passed in 18.9 s | E2E-v11: 54/54 checks passed in 15.0 s | E2E-cloud: 33/33 checks passed in 21.0 s
pass 2 00:30:24Z v1.0.0 build=ok sha256=c40d6b9d2c18ca34fe6117e5c89d6143dc2838387218e61115fa6f64750ad606 | UNIT: 142/142 passed | E2E: 64/64 checks passed in 18.3 s | E2E-v11: 54/54 checks passed in 11.9 s | E2E-cloud: 33/33 checks passed in 19.1 s
pass 3 00:31:27Z v1.0.0 build=ok sha256=c40d6b9d2c18ca34fe6117e5c89d6143dc2838387218e61115fa6f64750ad606 | UNIT: 142/142 passed | E2E: 64/64 checks passed in 17.2 s | E2E-v11: 54/54 checks passed in 11.3 s | E2E-cloud: 33/33 checks passed in 18.8 s
pass 4 00:32:32Z v1.0.0 build=ok sha256=c40d6b9d2c18ca34fe6117e5c89d6143dc2838387218e61115fa6f64750ad606 | UNIT: 142/142 passed | E2E: 64/64 checks passed in 17.2 s | E2E-v11: 54/54 checks passed in 11.1 s | E2E-cloud: 33/33 checks passed in 18.2 s
pass 5 00:33:39Z v1.0.0 build=ok sha256=c40d6b9d2c18ca34fe6117e5c89d6143dc2838387218e61115fa6f64750ad606 | UNIT: 142/142 passed | E2E: 64/64 checks passed in 17.4 s | E2E-v11: 54/54 checks passed in 11.7 s | E2E-cloud: 33/33 checks passed in 22.1 s
```

## How to run
```bash
npm ci && npx playwright install chromium        # Linux: npx playwright install-deps chromium
npm run test:unit         # tests/run-unit.mjs (+ unit-v11.mjs, unit-cloud.mjs, autofill.test.mjs browser fixtures)
npm run test:e2e          # tests/e2e.mjs        core flows in the real extension
npm run test:e2e-simple   # tests/e2e-v11.mjs    fresh Arabic browser: 5-step setup, simple mode, kit, answers, AI rotation, auto-step
npm run test:e2e-cloud    # tests/e2e-cloud.mjs  Wazifati cloud against a mock backend + AR/EN screenshots
sh tools/test-pass.sh N   # one full pass on the release zip → test-output/passes.txt  (stages a|b|c for 2-minute sandboxes)
node tests/integration-backend.mjs http://127.0.0.1:8000   # optional: real backend (guest + pairing code, no Google keys)
```

## Environment
Linux aarch64 sandbox, Node 22, Playwright Chromium (new headless) with the extension loaded via `--load-extension`. The E2E copy of the extension gets `http://127.0.0.1/*` (and, for the cloud suite, `identity`) as granted permissions to stand in for the user's runtime grants – automation cannot click Chrome's permission prompt. Job APIs use recorded responses; AI providers are mocked; no real key or account is used.

## What was carried over from Fursa v1.1.0 (241 checks) and what changed
- All Fursa suites run unchanged in substance after the rebrand (identifiers `__fursa*` → `__wazifati*`, `data-fursa-*` → `data-wazifati-*`, alarm/message names, backup format `app: "wazifati"`; Fursa backups are still accepted on import).
- **Setup is now 5 steps (like the web app):** the simple-mode suite checks step labels "الخطوة n من 5", the new **"أين تريد أن تعمل؟"** step (city chips, CV city pre-selected, city required, search locations = Riyadh + Saudi Arabia + remote) and the last step (ready + optional cloud card + «ابدأ البحث عن وظيفة»): 50 → **54** checks.
- **Static checks updated:** manifest (`version 1.0.0`, popup, options, `optional_permissions: ["identity"]`, runtime-only backend origins, no `oauth2` / `externally_connectable` / web-accessible resources), every permission used in code (incl. `chrome.identity.launchWebAuthFlow`), i18n key parity for side panel + popup + options, no remote code / inline scripts in any page.
- Unit + fixtures: 127 → **142** (15 new cloud/design tests below).

## New: Wazifati cloud – unit tests (mocked `chrome.*` and `fetch`)
| | Check |
|---|---|
| ✅ | cloud: backend address normalised (https only, localhost http, /api and trailing slash removed, no credentials) |
| ✅ | cloud: Google OAuth URL for launchWebAuthFlow + redirect parsing (token, state check, cancel, missing token) |
| ✅ | cloud: api() follows the error contract and sends Bearer + Idempotency-Key, never cookies |
| ✅ | cloud: sign in with Google → launchWebAuthFlow → POST /api/auth/extension/token → session stored |
| ✅ | cloud: Google client id falls back to config.json; none anywhere → clear "use a pairing code" error |
| ✅ | cloud: pairing code → POST /api/auth/extension/exchange (normalised code; wrong/expired → not_found) |
| ✅ | cloud: profile sync maps the backend Profile and never overwrites what the user typed locally |
| ✅ | cloud: a revoked token (401) is forgotten; the extension keeps working locally |
| ✅ | cloud: prepared application → profile fields, cover letter, answers (needs_user skipped), statuses |
| ✅ | cloudfill: plan for a tab – off / blocked board (no request) / ready + CV / not_found / server down → local |
| ✅ | cloudfill: smartFill never fills an already-submitted or blocked application; reports "filled" once |
| ✅ | cloud: disconnect calls /api/auth/logout and forgets the token even when the server is down |
| ✅ | cloud: the session token is never put in a backup file; config.json holds no secrets |
| ✅ | cloud: every endpoint the extension calls exists in docs/API.md with the same method |
| ✅ | design: IBM Plex Sans Arabic bundled (OFL), no remote fonts, logical CSS only (RTL-safe) |

## New: Wazifati cloud – E2E (real extension + mock backend implementing docs/API.md)
The mock serves `GET /api/config`, a stand-in for Google's consent page (redirects to `https://<id>.chromiumapp.org/#access_token=…`), `POST /api/auth/extension/token|exchange`, `POST /api/auth/logout`, `GET /api/me`, `GET /api/profile`, `GET /api/extension/prepared`, `GET /api/extension/resume/r1` (a real PDF), `POST /api/extension/sync`, and an employer form fixture (`tests/fixtures/cloud-apply.html`).

| | Check |
|---|---|
| ✅ | options (AR): cloud card shows “not connected”, server prefilled from operator config |
| ✅ | Google sign-in: launchWebAuthFlow used the client id from GET /api/config, token response, state |
| ✅ | Google sign-in: POST /api/auth/extension/token with the Google access token → session stored |
| ✅ | profile sync: GET /api/me + /api/profile with Bearer; fills gaps, keeps what the user typed |
| ✅ | options: connected state (email, sync, dashboard, disconnect) + status message |
| ✅ | no cookies are ever sent to the backend (Bearer only) |
| ✅ | options (EN): LTR + English copy |
| ✅ | popup (AR): RTL, cloud chip “السحابة متصلة”, one big Fill button |
| ✅ | prepared fill: profile fields from the cloud (first/last/email/phone) |
| ✅ | prepared fill: cloud cover letter + claim-checked answers placed |
| ✅ | prepared fill: “needs you” question left empty, consent box NOT ticked |
| ✅ | prepared fill: original CV attached to the Resume/CV file input (change event fired) |
| ✅ | NEVER submits: the form was not submitted |
| ✅ | popup reports what came from the cloud + lists the question that still needs the user |
| ✅ | GET /api/extension/prepared?url=<tab URL> + resume download, both with Bearer |
| ✅ | POST /api/extension/sync “filled” event (application id, URL, idempotency key) |
| ✅ | user pressed Submit, then “I submitted it” → sync “submitted” (on the user’s word only) |
| ✅ | already_submitted → nothing filled, clear message |
| ✅ | not_found → filled from the profile on this device (synced email), message says so |
| ✅ | LinkedIn: refused locally, backend never asked, nothing filled |
| ✅ | side panel home (AR): “السحابة متصلة” chip |
| ✅ | side panel “Fill this page” uses the prepared application too (+ CV) |
| ✅ | side panel settings: Wazifati cloud card (connected) |
| ✅ | side panel (EN): LTR, “Cloud connected” |
| ✅ | popup (EN): English copy, LTR |
| ✅ | backend unreachable → still fills from this device + tells the user |
| ✅ | revoked token (401) → local fill, token forgotten, user asked to sign in again |
| ✅ | options after revocation: shows “not connected” again |
| ✅ | pairing code: wrong code → friendly “wrong or expired” message |
| ✅ | pairing code: POST /api/auth/extension/exchange {code:"7K3M9Q"} → connected |
| ✅ | disconnect: POST /api/auth/logout, token removed, local profile kept (works offline) |
| ✅ | popup after disconnect: “يعمل على هذا الجهاز” |
| ✅ | ZERO unexpected console errors (extension pages, popup, options, fixture pages, service worker) |

The only console lines in this suite are Chrome's network log of the three deliberately failing requests (connection refused while the server is "down", the 401 of the revoked token, the 404 of the wrong pairing code); the test filters exactly those and fails on anything else.

## Contract with the backend
- `docs/API.md` (written by the backend agent) was read and matched: §2 extension auth (`/api/auth/extension/token`, `/exchange`, `/pair`, `/logout`), `Me`, `Profile`, §11 extension endpoints (`prepared` statuses `ready | needs_info | not_found | blocked_site | already_submitted`, `profile_fields`, `resume.download_url`, `answers[].needs_user`, sync events with `idempotency_key`), error shape `{"error":{"code","message"}}`, Bearer auth (CSRF-exempt).
- A unit test parses `docs/API.md` and fails if any endpoint the extension calls is missing or has another method.
- The backend routes in `backend/app/api/auth.py` and `system.py` were also read: the pairing code must be exactly 6 characters (the extension now enforces that too).
- `tests/integration-backend.mjs` ran the extension's own cloud client against the real backend (uvicorn + temp SQLite, guest account + pairing code): **12/12** – pair, wrong code → `not_found`, single-use code, exchange, `/api/me` + `/api/profile`, `prepared` (`not_found` shape, LinkedIn → `blocked_site`), `planFill` → local fill, `sync`, `answer`, logout.

## Screenshot review (inspected one by one)
AR + EN captures in `store/screenshots/raw/`: `ar-popup.png`, `ar-popup-filled.png`, `ar-popup-offline.png`, `en-popup.png`, `ar-options.png`, `ar-options-connected.png`, `en-options.png`, `en-options-connected.png`, `ar-sidepanel.png`, `ar-sidepanel-settings.png`, `en-sidepanel.png`, plus the setup/simple-mode captures `v11-ar-wizard-*.png`, `v11-ar-*.png`, `v11-en-*.png`, and the filled employer form `cloud-form-filled.png`. Store images (1280×800 `store/screenshots/store-1..5.png`, promo 440×280) are rendered from them in Chromium with the bundled font.

Fixes made from the review:
1. First icon draft used the letter «و», which reads as "9" at small sizes → replaced with a briefcase + AI sparkle mark (crisp at 16 px).
2. Pillow could not shape Arabic for the promo tile (letters out of order) → store artwork is now rendered in Chromium (`tools/store-images.mjs`).
3. An English screening question inside an Arabic status line was scrambled by the bidi algorithm (`?licence` at the line start) → questions that need the user are listed one per line with `dir="auto"`, and names inside translated strings are wrapped in Unicode isolates.
4. After switching the side panel to English, the cloud result kept its Arabic text → cleared on language change.
5. In advanced mode the tagline was truncated next to the mode switch → tagline hidden there.
6. The "on this device / cloud connected" chip still showed above the job list → hidden in sub-views.
7. The options page repeated the "Wazifati cloud" heading above the card that already has it → removed.
8. `sidePanel.open()` was called after an `await` (would lose the user gesture in real Chrome) → the window id is resolved at load and `open()` is called synchronously in the click.

## Not automatable here (manual checks recommended before store upload)
- **Real Google sign-in:** the flow is verified end to end with a stand-in consent page and the real `chrome.identity.launchWebAuthFlow`; with real Google the operator must register `https://<extension-id>.chromiumapp.org/` on the OAuth client (README → operator section).
- **Chrome permission prompts** (`identity`, backend origin, per-site access), the toolbar popup opened by a real click (tests open `popup.html` as a page and point "the active tab" at the form), and <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>F</kbd>.
- **CV attachment on real ATS pages:** verified on a standard `<input type=file>`; some ATS upload widgets (drag-and-drop zones that only accept trusted drops) may ignore programmatic files – the user then attaches the CV by hand.
- Live Google Forms / Microsoft Forms markup, Chrome built-in AI on real hardware and real AI provider keys (same as Fursa v1.1).
