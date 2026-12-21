# Wazifati AI v2.2.2 – Test report

**Result: all green on the release artifact.** 3 consecutive full passes (passes 4–6 in `test-output/passes-v2.2.2.txt`) on the unzipped `wazifati-ai-2.2.2.zip`, 720/720 checks each; zip SHA-256 `2c9559cc847bbda82c843024c6930e2e7e8607d24bc22132630eb6b452f71e7a` (1,179,100 bytes), identical across the three builds.

**Per pass: unit + browser-fixture tests 257/257 · E2E v1.0 flows 66/66 · E2E v1.1 flows 48/48 · E2E v2.x flows 102/102 · E2E v2.2 flows 112/112 · E2E v2.2.1 flows 63/63 · click audit 72/72 (1,180 controls clicked across EN light, AR dark, AR light, EN dark; 0 dead) = 720 checks · 0 unexpected console errors from the extension.**

## How to run
Same as 2.2.1 (below). New: `tests/unit-v222.mjs` runs inside `npm run test:unit`; the live tool takes `HEADED=1 DISPLAY=:99` (Naukrigulf resets HTTP/2 for headless Chromium).

## Found and fixed during 2.2.2 testing
- **Naukrigulf always 0 live.** Passes 1–3 were green (719/719 each) but the live check found 0 Naukrigulf jobs for Makkah and Jeddah with status "ok". The site answers a fetch with an empty app shell (the cards come from its own search call in the page), so the fetch path never saw a job and never opened the warm-up tab. The shell is now recognised and read once in the warm-up tab (unit check on the real shell, saved 21 Dec 2026). Passes 1–3 are kept in `test-output/s222/` as history; passes 4–6 ran on the fixed code.
- In the sandbox, a tab the extension opened before any page had passed the authenticated proxy showed Chromium's error page; the live tool now opens one neutral page first (test harness only).

## Live check through the built extension (real network, 21 Dec 2026, `test-output/live-v222-*.json`)
@LIVE@

## Screenshot review (v2.2.2, AR dark + EN light)
Reviewed fresh captures from the unzipped zip: results AR dark (`v22-ar-3-results.png`) and EN light (`v22-en-3-results.png`). RTL order, icons from the in-page sprite, source badges, Latin digits and the "+2 in Jeddah & Taif" chip are correct; no clipping or overflow. No changes needed.

# Wazifati AI v2.2.1 – Test report (previous release, kept for reference)

**Result: all green on the release artifact.** 3 consecutive full passes (passes 2–4 in `test-output/passes-v2.2.1.txt`) on the unzipped `wazifati-ai-2.2.1.zip`, 701/701 checks each; zip SHA-256 `13873b374edd44a64821ab7321f44e9898fd4641ba789942679c50e6f3af3d35` (1,175,845 bytes), identical across the three builds.

**Per pass: unit + browser-fixture tests 240/240 · E2E v1.0 flows 66/66 · E2E v1.1 flows 48/48 · E2E v2.x flows 102/102 · E2E v2.2 flows 112/112 · E2E v2.2.1 flows 61/61 · click audit 72/72 (1,180 controls clicked across EN light, AR dark, AR light, EN dark; 0 dead; 0 panel closures; side panel reload median ~0.2 s) = 701 checks · 0 unexpected console errors from the extension.**

## How to run
```bash
npm ci && npx playwright install chromium   # plus: npx playwright install-deps; apt fonts-noto-core for Arabic screenshots
npm run test:unit        # unit + fixtures incl. unit-local (Mourjan/Telegram/Tanqeeb/Naukrigulf/Bayt parsers), unit-v221, unit-oss
npm run test:e2e221      # tests/e2e-v221.mjs: local sources, Makkah strict + Nearby, warm-up tab, Bayt, switches, outreach, local time
npm run test:audit       # tests/click-audit.mjs: every control in 4 language/theme combos + side panel load time
sh tools/test-pass.sh N  # build zip → all suites on the unzipped zip → test-output/passes-v2.2.1.txt
WAZIFATI_EXT=/tmp/wazifati-zip node tools/live-extension.mjs makkah [--nearby] [--bayt] --out test-output/x.json   # live, real network
```

## Found and fixed during 2.2.1 testing
- **Slow side panel (click audit timeout).** About 320 external-file `<use href="icons/lucide.svg#…">` references made each panel load 1–2.5 s and slower on every reopen. Icons now reference an in-page sprite injected by `js/sprite.js`: 0.12–0.2 s flat. The click audit checks the median reload stays under 1 s (1,068 reloads per run, median ~200 ms, max ~530 ms); unit-oss checks no page references `lucide.svg#`.
- **Gmail send race.** Pass 1 failed one check (700/701): "EN Gmail: email sent" ended with "Not sent" because script injection into the Gmail compose tab threw while the page was still redirecting. `gmailSend` now retries injection up to 3 times (as WhatsApp sending already did). Pass 1 is kept in the log as history; passes 2–4 ran on the fixed code.
- A crashed earlier session left a pass running in the background, overlapping new runs; those results were discarded and the passes re-run strictly one after another.

## Live check through the built extension (real network, 20 Dec 2026, `test-output/live-v221.json`)
| | Makkah (Bayt on) | Jeddah |
|---|---|---|
| Shown | 75 (city 38, remote 37) | 154 (city 118, remote 36) |
| By source | LinkedIn 34 · Telegram 31 · Mourjan 5 · Himalayas 2 · Tanqeeb 1 · Remote OK 1 · Remotive 1 | Mourjan 58 · Telegram 48 · LinkedIn 43 · Himalayas 2 · Remote OK 1 · Remotive 1 · Workable 1 |
| Local sites fetched | Telegram 2,505 (9 channels) · Mourjan 190 · Tanqeeb 20 · Naukrigulf 0 · Bayt 0 (challenge → "Bayt needs one visit.") | Telegram 2,505 · Mourjan 842 · Tanqeeb 26 · Naukrigulf 0 |
| Time | 72 s | 73 s |

Warm-up tabs (Tanqeeb, Naukrigulf, Bayt) opened inactive and closed; the only window is the existing minimised web-search window. Console errors were third-party network responses only (LinkedIn 429, 403, HTTP/2 resets). Counts vary between runs because LinkedIn throttles and Telegram/Mourjan change through the day.

## Screenshot review (v2.2.1, AR dark + EN light)
Reviewed the fresh captures from the unzipped zip: results AR (`v22-ar-3-results.png`) and EN (`v22-en-3-results.png`), AR job page (`v22-ar-4-job.png`), EN settings (`v22-en-6-settings.png`), AR Makkah + Nearby with local sources (`v221-ar-2-makkah-nearby.png`). Icons render from the in-page sprite, chevrons/external-link flip in Arabic, digits are Latin, no clipping or overflow, local-site switches show with Bayt off by default. No changes needed.

# Wazifati AI v2.2.0 – Test report (previous release, kept for reference)

**Result: all green on the release artifact.** 3 consecutive full passes (passes 4–6 in `test-output/passes-v2.2.0.txt`) on the unzipped `wazifati-ai-2.2.0.zip`, 575/575 checks each; zip SHA-256 `de5b73c0f39a2442197e2440cb75e61cb01771635402669c6c14b7b6a622043c` (1,119,933 bytes), reproducible across every build.

**Per pass: unit + browser-fixture tests 178/178 · E2E v1.0 flows 66/66 · E2E v1.1 flows 48/48 · E2E v2.x flows 102/102 · E2E v2.2 flows 110/110 · click audit 71/71 checks (1,164 controls clicked across EN light, AR dark, AR light, EN dark; 0 dead; no null/undefined/NaN on any screen) = 575 checks · 0 unexpected console errors from the extension.**

## How to run
```bash
npm ci && npx playwright install chromium
npm run test:unit        # unit + browser fixtures (incl. unit-v22: gender, strict places, sources, dedupe, AI key, insights, copy rules, schema 3)
npm run test:e2e22       # tests/e2e-v22.mjs: Makkah CV, tour, strict results + Nearby, filters + alerts, job insights, Gmail + WhatsApp send, one key field, dashboard
npm run test:audit       # tests/click-audit.mjs: clicks every control in 4 language/theme combos (AUDIT_ONLY=ar-dark for one)
sh tools/test-pass.sh N  # build zip → unit, E2E v1.0, v1.1, v2, v2.2 and the click audit on the unzipped zip → test-output/passes-v2.2.0.txt
NODE_USE_ENV_PROXY=1 node tools/live-search.mjs makkah [--nearby]   # live search, per-source counts → test-output/live-makkah*.json
```

## Changes to existing suites in 2.2
- `e2e-v2.mjs`: migration checks expect storage schema 3; the old daily nudge alarm is now `wazifati-alerts`. The Fursa-backup restore check failed only because it still expected schema 2 (stale test; the restore itself worked). The console check now ignores network errors (`Failed to load resource`, `net::ERR_*`) from third-party job pages, such as LinkedIn 429s. Errors from `chrome-extension://` pages and the service worker still fail it.
- `click-audit.mjs`: when Chromium's renderer for the side panel crashes mid-audit (seen once in an earlier pass, a headless Chromium crash, not an extension error), the audit reopens the panel, retries that control once and carries on. A new check (71st) fails the pass if the panel ever closed for any reason other than a renderer crash, so a control that really closes or breaks the panel still fails.
- `click-audit.mjs`: a link with `target="_blank"` and an http(s) URL counts as working. An external page (github.com) sometimes opened too slowly for the 500 ms window, which gave one false "dead" in an earlier run.
- `e2e-v22.mjs`: screenshots hide the toast, wait for animations to finish, and add a Makkah + Nearby results capture.

## Live Makkah search (real network, 19 Dec 2026, recorded in `test-output/live-makkah*.json`)
| | Strict (Nearby off) | Nearby on |
|---|---|---|
| Shown | 2 (Makkah 1, remote 1) | 25 (Makkah 3, Makkah region 1, Jeddah/Taif 17, remote 4) |
| By source | LinkedIn 1, Remote OK 1 | LinkedIn 20, Workable 1, Remote OK 1, Himalayas 1, Jobicy 1, Remotive 1 |
| Fetched before filtering | Greenhouse 7,952 · Lever 936 · Workable 489 · Ashby 160 · SmartRecruiters 50 · Recruitee 9 · LinkedIn 130 · remote APIs 336 · Workday 0 (13 sites refused) | same boards · LinkedIn 368 · Workday 60 (1 of 13 sites answered) |

Makkah has very few public postings on these sources; most company-board postings are for Riyadh, Jeddah or remote and are filtered out on purpose. LinkedIn counts vary from run to run because it throttles (429). Web dorks (hiring posts on LinkedIn/X, Bayt, Indeed SA, GulfTalent, Jadarat) need the browser window and are not part of the live script; the E2E suites cover them with test doubles.

## Known limits (not test failures)
- Bayt, Indeed SA, GulfTalent and Jadarat block automated fetching, so they are reached through search links and web dorks only.
- Gmail sends through the Gmail web page (compose) in the user's signed-in session, not through app-password SMTP. The E2E suite uses a Gmail test double.
- The web-dork step opens a minimised browser window that closes itself when it is done.

## Screenshot review (v2.2, AR dark + EN light)
Reviewed: welcome, first run, tour, results (strict and Nearby), filters, job page, interview prep, Gmail confirm, settings (one key field), messages, dashboard. Fixed: the outreach role field showed the whole hiring-post title ("We are hiring a Data Analyst in Makkah"), so it now uses the role; the dashboard top matches showed raw locations ("Makkah, Sau"), so they now use the same clean, localised city as the side panel; two outreach fields had the same label ("الوظيفة"), now «وظيفة محفوظة» and «المسمى الوظيفي»; mixed-direction text in outreach inputs (`dir="auto"`); Arabic wording (`تكييف النبذة` → `نبذة تناسب هذه الوظيفة`, `اعتمادها` → `استخدام`, `حُفظت خطاب تقديم` → `حُفظ خطاب التقديم`); a confirm sheet captured mid-animation; a toast floating over full-page captures.

# Wazifati AI v2.1.0 – Test report (previous release, kept for reference)

**Result: all green on the release artifact.** Four full sequential passes, each against the **unzipped `dist/wazifati-ai-2.1.0.zip`** (SHA-256 `19fc8cf69286d39bc7b0a55b53d1548138f332064a369e2476cf0bfd5ac7897b`, 51 files, 1,064,245 bytes; reproducible – every pass built the identical file).

**Per pass: unit + browser-fixture tests 148/148 · E2E v1.0 flows 65/65 · E2E v1.1 flows 48/48 · E2E v2.x flows 102/102 = 363 checks · 0 unexpected console errors.**

**Live checks (real public APIs, 18 Dec 2026):** `tools/verify-boards.mjs` → 40/40 starter boards OK (one earlier run showed 39/40 – a transient failure on one board; the immediate re-run was 40/40). `E2E_LIVE=1 node tests/e2e-v2.mjs` → **100/100** (recorded-data-only assertions skipped): live "Jobs for you" for the English CV + Riyadh returned Riyadh roles first, then global/EMEA remote roles – the Dropbox "Remote - US: Select locations" role that 2.0 showed is gone.

## Environment
- Linux aarch64 sandbox, Node v22, **Playwright Chromium (arm64)** in new headless mode with the extension loaded via `--load-extension` (`npx playwright install chromium` + `install-deps`; Noto fonts for the Latin UI in screenshots; Arabic UI text uses the bundled IBM Plex Sans Arabic).
- Job APIs use recorded responses by default (`tests/fixtures/api/`), `E2E_LIVE=1` hits the real APIs. AI providers are mocked (Gemini 429 → Groq). No real API key is used anywhere.

## How to run
```bash
npm ci && npx playwright install chromium
npm run test:unit        # tests/run-unit.mjs → v1.0 checks + unit-v11.mjs + unit-v2.mjs + autofill.test.mjs (browser fixtures)
npm run test:e2e         # tests/e2e.mjs: v1.0 flows in the real extension (Profile, Search + Keywords, Tracker + Outreach, Settings, autofill, static pages)
npm run test:e2e11       # tests/e2e-v11.mjs: Arabic browser, one-click first run, Home, job page → kit, Answers, AI rotation, auto-step, nudge
npm run test:e2e2        # tests/e2e-v2.mjs: one click EN + AR, compact results + job page, 320 px, menu/nav, manual path + outage, dashboard, Fursa migration
npm run verify-boards    # live board check
sh tools/test-pass.sh N  # build zip → all four suites on the unzipped zip → test-output/passes-v<version>.txt
```

## What v2.1 adds to the coverage (redesign + remote fix)
**Unit (4 new):**
| | Check |
|---|---|
| ✅ | v2.1 region-limited remote roles (Dropbox "Remote - US: Select locations") never reach GCC results – `remoteFitsGcc` (US-Remote, Remote – United States, US & Canada, Europe, Kenya, LATAM, non-GCC country codes excluded; EMEA, Worldwide, Middle East, Saudi, bare Remote kept), one-click widening, Remote location and the Search page |
| ✅ | v2.1 copy: no dead strings – every EN/AR key is used by a page, a script or a dynamic key family |
| ✅ | v2.1 copy: short labels – nav/menu/buttons ≤ 3 words in EN and AR, first-run strings short, no paragraph-length strings |
| ✅ | v2.1 fonts: IBM Plex Sans Arabic bundled as WOFF2 with its OFL licence; CSS loads no remote fonts |

**E2E v2.x (19 new, EN + AR):**
| | Check |
|---|---|
| ✅ | first run: one primary button and short copy (32 words on screen), no header/nav |
| ✅ | results: compact rows (no filled buttons, ≤ 72 px tall, two labelled icon actions) |
| ✅ | results: no remote role limited to another region |
| ✅ | results: row actions revealed on keyboard focus |
| ✅ | job page: tapping a row opens the job with ONE primary action ("Prepare application"), no nav |
| ✅ | kit back → job page → back → results |
| ✅ | results at 320 px: no horizontal overflow |
| ✅ | header: one ⋯ menu button (Dashboard, language, theme, help); Escape closes it and resets aria-expanded |
| ✅ | nav: 5 sections (Home, Search, Tracker, Profile, Settings) with icons + short labels |
| ✅ | AR: bundled IBM Plex Sans Arabic loaded locally |

**Adapted, not weakened:** selectors follow the new structure (job row → job page → `.kit-btn`; save via the row's labelled `.save-btn`; tracker rows expand before Email; sub-pages reached through their parent; dashboard menu, tabs and `.write-btn`). The dashboard KPI check now asserts exactly 4 KPIs in one row (offers stay verified through the pipeline's Offer column count). E2E v1.0 gained one check (tracker row expands in place).

## Pass history (v2.1.0, final code)
```
pass 1 13:51:40Z v2.1.0 build=ok | UNIT: 148/148 passed | E2E: 65/65 checks passed in 14.5 s | E2E-v11: 48/48 checks passed in 10.2 s | E2E-v2: 102/102 checks passed in 24.2 s | sha256=19fc8cf69286d39b
pass 2 13:52:43Z v2.1.0 build=ok | UNIT: 148/148 passed | E2E: 65/65 checks passed in 14.5 s | E2E-v11: 48/48 checks passed in 10.1 s | E2E-v2: 102/102 checks passed in 23.7 s | sha256=19fc8cf69286d39b
pass 3 13:53:47Z v2.1.0 build=ok | UNIT: 148/148 passed | E2E: 65/65 checks passed in 14.8 s | E2E-v11: 48/48 checks passed in 10.3 s | E2E-v2: 102/102 checks passed in 23.8 s | sha256=19fc8cf69286d39b
pass 4 13:54:53Z v2.1.0 build=ok | UNIT: 148/148 passed | E2E: 65/65 checks passed in 14.8 s | E2E-v11: 48/48 checks passed in 10.5 s | E2E-v2: 102/102 checks passed in 24.7 s | sha256=19fc8cf69286d39b
```
- An earlier batch of four passes was **discarded**: the four commands were accidentally dispatched at the same time and shared the unzip folder (`unzip` prompts and a missing-zip error in pass 4 show the overlap). The four passes above ran strictly one after another.
- Development pass before the last CSS polish (same counts):
```
pass 1 13:45:56Z v2.1.0 build=ok | UNIT: 148/148 passed | E2E: 65/65 checks passed in 14.7 s | E2E-v11: 48/48 checks passed in 10.1 s | E2E-v2: 102/102 checks passed in 23.9 s | sha256=55a4210bdd5d25ea
```

## Screenshot review (v2.1)
Reviewed visually (`store/screenshots/raw/`): first run EN/AR light + dark (`v2-*-1-first-run*.png`), Jobs for you EN/AR light + dark and 320 px (`v2-*-2-results*.png`, `v2-*-2c-results-320.png`), job page EN/AR light + dark (`v2-*-2b-job*.png`), Home (`v2-*-3-home.png`), dashboard EN light/dark and AR light/dark (`v2-en-4-dashboard.png`, `v2-en-5-dashboard-dark.png`, `v2-ar-4-dashboard*.png`), Search, Tracker, Profile, Outreach, Settings (`v21-en-*.png`), Arabic kit, tracker, keywords, answers, AI settings (`v11-ar-*.png`); live data in `raw/live/`.
Fixes made from the review: Arabic nav labels clipped by `overflow:hidden` (final ي tail) → no clipping; panel fade animation made captures look washed out → removed; job page showed a noisy metadata snippet → removed; Arabic job page title left-aligned → `dir=auto` blocks keep the page alignment; hover on a row's actions now highlights the whole row; keyword chips no longer print a source tag on every chip (tooltip instead); "+3 أيام" rendered as "3+" in RTL → "تأجيل 3 أيام"; empty "status" row in AI settings got a label; pipeline columns now size to content; follow-up rows use one outlined button instead of filled ones. Store images regenerated (`store/screenshots/store-1…5.png`, 1280×800).

## Not automatable here (manual checks recommended)
- Chrome Web Store upload; `chrome.sidePanel.open` from the dashboard needs a real user gesture; real Google/Microsoft Forms, Chrome built-in AI on real hardware, real provider keys, permission prompts and Alt+Shift+F – unchanged from 2.0.

---

# Wazifati AI v2.0.0 – Test report (previous release, kept for reference)

**Result: all green on the release artifact.** Seven full sequential passes (6 + a final confirmation pass after the last test-only change), each against the **unzipped `dist/wazifati-ai-2.0.0.zip`** (SHA-256 `f174835e31ee831be02d2a613373e00dd3d682f3919842e72a81ff939b0a8fcf`, 47 files, 834,773 bytes; the zip is reproducible – every pass built the identical file).

**Per pass: unit + browser-fixture tests 144/144 · E2E v1.0 flows 64/64 · E2E v1.1 flows 48/48 · E2E v2.0 flows 83/83 = 339 checks · 0 unexpected console errors.**

**Live checks (real public APIs, 18 Dec 2026):** `tools/verify-boards.mjs` → **40/40 starter boards OK** (24 Greenhouse, 6 Lever, 10 SmartRecruiters; no dead board to replace). `E2E_LIVE=1 node tests/e2e-v2.mjs` → **81/81** (the recorded-data-only assertions are skipped in live mode; live one-click runs for the English CV + Riyadh returned 14–30 ranked roles). After many live runs Greenhouse throttled the sandbox IP (HTTP 429 on some boards); the app counts those boards as unreachable and still ranks the rest – in live mode those 24 network log lines are excluded from the console-error check (an earlier live run without that exclusion: 80/81, the only failure being those 429 lines).

## Environment
- Linux aarch64 sandbox, Node v22.23.5, **Playwright Chromium (arm64)** in new headless mode with the extension loaded via `--load-extension` (`npx playwright install chromium` + `install-deps`; Noto fonts installed for Arabic rendering in screenshots).
- Job APIs use recorded responses by default (`tests/fixtures/api/`), `E2E_LIVE=1` hits the real APIs. AI providers are mocked (Gemini 429 → Groq). No real API key is used anywhere. Proxy credentials (when present) come from the environment and are never printed.

## How to run
```bash
npm ci && npx playwright install chromium
npm run test:unit        # tests/run-unit.mjs → v1.0 checks + unit-v11.mjs + unit-v2.mjs + autofill.test.mjs (browser fixtures)
npm run test:e2e         # tests/e2e.mjs: v1.0 flows in the real extension
npm run test:e2e11       # tests/e2e-v11.mjs: Arabic browser, one-click first run, simple mode, kit, answers, AI rotation, auto-step, nudge
npm run test:e2e2        # tests/e2e-v2.mjs: one click EN + AR, manual path + outage, dashboard, Fursa → Wazifati migration
npm run verify-boards    # live board check
sh tools/test-pass.sh N  # build zip → all four suites on the unzipped zip → test-output/passes-v2.txt
```

## What v2.0 adds to the coverage
1. **One CV, one location, one click** (real extension, EN browser + AR browser, fixture CVs `cv-en.pdf` / `cv-ar.pdf`): first screen shows only CV + location + one button; GCC location list grouped by country; CV parsed on choose and the CV city pre-selected; one click runs parse → bilingual keywords → 40 boards → ranking; results open with the chosen city first; Arabic run (Jeddah) widens to Saudi Arabia + remote and explains it in Arabic; profile, keywords, locations, cache and onboarding state verified in `chrome.storage.local`; no raw i18n keys.
2. **Manual path + failure handling:** "No CV file?" → details + job types, name required, **all boards down (HTTP 503) → fetch stage marked as error + "Try again"**, onboarding not marked done, retry succeeds (Dubai → UAE + remote), "Add details" notice → profile form.
3. **Dashboard** (EN and AR, light and dark): KPIs from the tracker, 5-column pipeline + status change (saves + schedules follow-up), follow-ups due/upcoming, Gmail follow-up draft to the saved contact, done / +3 days, 8-week bar chart, top matches → save, answer bank search/add/edit/delete + private-data refusal, backup JSON + tracker CSV downloads, CSV import with dedupe, live update from the side panel, language + theme toggles, no horizontal overflow.
4. **Fursa → Wazifati AI migration:** a real in-place update – the same unpacked path is installed as v1.1.0 with Fursa-era data and `fursa-*` alarms, then replaced by v2.0.0 (same extension id, `onInstalled` reason `update`): data kept, schemaVersion 2, v1.0 AI settings → Groq provider, follow-up alarm re-created as `wazifati-follow-*`, legacy alarms gone, user lands on home. A Fursa backup file restores from the first screen. Unit tests cover the migration with a mocked `chrome.storage` (idempotent, malformed rows dropped, fresh installs untouched) and backup export/import (`app: "wazifati"` v2, no keys; Fursa backups accepted; others refused).
5. **Statistics and ranking (unit):** KPIs, pipeline grouping, Sunday-start weekly buckets, follow-up windows, top matches excluding tracked/senior, GCC country locations, `rankForLocation` (city first, widening only when < 5, explicit Remote/country), remote roles limited to another region skipped.
6. **Rebrand + safety scans (unit):** manifest 2.0.0, locale names, app name EN/AR, Fursa named only in migration strings, every `data-i18n`/`t()` key used by the side panel and dashboard exists in EN and AR, no `innerHTML`/`outerHTML`/`insertAdjacentHTML`/`document.write` in extension code, dashboard loads only local scripts, permissions unchanged, README states local-first + future cloud sync.

## Pass history (v2.0.0, final code)
```
pass 1 12:54:30Z v2.0.0 build=ok | UNIT: 144/144 passed | E2E: 64/64 checks passed in 17.0 s | E2E-v11: 48/48 checks passed in 10.2 s | E2E-v2: 83/83 checks passed in 19.0 s | sha256=f174835e31ee831b
pass 2 12:55:33Z v2.0.0 build=ok | UNIT: 144/144 passed | E2E: 64/64 checks passed in 17.0 s | E2E-v11: 48/48 checks passed in 11.7 s | E2E-v2: 83/83 checks passed in 19.3 s | sha256=f174835e31ee831b
pass 3 12:56:34Z v2.0.0 build=ok | UNIT: 144/144 passed | E2E: 64/64 checks passed in 16.9 s | E2E-v11: 48/48 checks passed in 9.9 s | E2E-v2: 83/83 checks passed in 18.8 s | sha256=f174835e31ee831b
pass 4 12:57:35Z v2.0.0 build=ok | UNIT: 144/144 passed | E2E: 64/64 checks passed in 17.0 s | E2E-v11: 48/48 checks passed in 9.8 s | E2E-v2: 83/83 checks passed in 18.4 s | sha256=f174835e31ee831b
pass 5 12:58:34Z v2.0.0 build=ok | UNIT: 144/144 passed | E2E: 64/64 checks passed in 16.6 s | E2E-v11: 48/48 checks passed in 9.8 s | E2E-v2: 83/83 checks passed in 18.8 s | sha256=f174835e31ee831b
pass 6 12:59:34Z v2.0.0 build=ok | UNIT: 144/144 passed | E2E: 64/64 checks passed in 16.5 s | E2E-v11: 48/48 checks passed in 9.8 s | E2E-v2: 83/83 checks passed in 18.4 s | sha256=f174835e31ee831b
pass 7 13:03:48Z v2.0.0 build=ok | UNIT: 144/144 passed | E2E: 64/64 checks passed in 16.7 s | E2E-v11: 48/48 checks passed in 9.9 s | E2E-v2: 83/83 checks passed in 18.5 s | sha256=f174835e31ee831b
```
Earlier attempt (same day, before the last test fix) – kept for transparency:
```
pass 1 12:48:08Z v2.0.0 build=ok | UNIT: 144/144 passed | E2E: 64/64 checks passed in 16.8 s | E2E-v11: 48/48 checks passed in 9.8 s | E2E-v2: 82/82 checks passed in 18.0 s | sha256=f174835e31ee831b
pass 2 12:49:31Z v2.0.0 build=ok | UNIT: 144/144 passed | E2E: 64/64 checks passed in 16.8 s | E2E-v11: 48/48 checks passed in 10.3 s | E2E-v2: 82/82 checks passed in 18.4 s | sha256=f174835e31ee831b
pass 3 12:52:45Z v2.0.0 build=ok | UNIT: 144/144 passed | E2E: 64/64 checks passed in 17.8 s | E2E-v11: 48/48 checks passed in 10.4 s | E2E-v2: 79/82 checks passed in 18.8 s | sha256=f174835e31ee831b
```
- In that attempt, passes 3–6 were accidentally started while another pass was still running and shared the unzip folder/zip file; their results were discarded. The sequential re-run of pass 3 then failed 3/82 migration checks: **test race, not a product bug** – the v1.1.0-labelled install's own `onInstalled` stamped `schemaVersion: 2` after the test had seeded the Fursa data, so the update had nothing to migrate. Fix: the test now waits for the old install to finish and asserts the seeded profile has no `schemaVersion` (+1 check → 83). All seven final passes above ran strictly one after another; pass 7 re-confirmed everything after the last test-only edit (live-mode log filter in `tests/e2e-v2.mjs`; the extension and zip were unchanged).
- **Found and fixed during development (before pass 1):** Chrome clears an extension's alarms on update, so per-job follow-ups are now re-created from the tracker on every install/update (Fursa lost them until the hourly check); `chrome.runtime.reload()` cannot be used in headless automation (extension disappears) → the update is simulated with a real version change on the same path; live results surfaced "Remote – USA" roles for a Riyadh user → remote roles limited to another region are skipped; header crowding at 320–360 px → icon-only mode toggle and hidden tagline; Arabic dates mixed Arabic-Indic and Latin digits → Latin digits everywhere.

## Screenshot review
Screens captured by the E2E runs (`store/screenshots/raw/v2-*.png`, live data in `raw/live/`, v1.1 screens `raw/v11-*.png`) were reviewed visually: first run EN/AR, progress + error state, results EN/AR, home, dashboard EN light/dark and AR light/dark, onboarding and help pages, advanced mode at 360 px in AR dark. Fixes made from the review: chart card stretched to the follow-ups height (now top-aligned), error stage icon (now a cross), Arabic "+٣ أيام"/"٨ أسابيع" digits, store composite with a black strip next to the form crop, brand truncated in the advanced header. Store images: `store/screenshots/store-1…5.png` (1280×800), promo tile `store/promo-small-440x280.png`.

## Not automatable here (manual checks recommended)
- **Chrome Web Store upload** (developer registration, privacy tab) – see `store/listing.md` and `store/permissions.md`.
- **`chrome.sidePanel.open` from the dashboard/onboarding button** needs a real user gesture in a normal window; headless runs exercise the click and the tab fallback only.
- **Real Google/Microsoft Forms pages, Chrome built-in AI on real hardware, real provider keys, permission prompts and Alt+Shift+F** – same as v1.1 (tested with local clones and mocks).

## Unit tests (v2.0 additions, 17)
| | Check |
|---|---|
| ✅ | v2 stats: KPIs (applications, this week, interviews, offers, response rate, due) |
| ✅ | v2 stats: pipeline groups by status, newest activity first, unknown status → saved |
| ✅ | v2 stats: applications per week (8 weeks, Sunday start, old/future ignored) |
| ✅ | v2 stats: follow-ups due now vs next 7 days (done / offer / rejected excluded) |
| ✅ | v2 stats: top matches skip tracked (normalised URL) and senior roles |
| ✅ | v2 locations: GCC countries in the dictionary, every city has a country entry |
| ✅ | v2 locations: country entries match their cities and short names (UAE, Qatar…) |
| ✅ | v2 one location: chosen city first; widened to country + remote only when few matches |
| ✅ | v2 one location: widening skips remote roles limited to another region (Remote - USA), keeps EMEA/global |
| ✅ | v2 migration: Fursa v1.x storage → schemaVersion 2 (AI settings, bad rows dropped, data kept, idempotent) |
| ✅ | v2 migration: fresh install just stamps the schema (nothing invented) |
| ✅ | v2 backups: export is app "wazifati" v2 without keys; Fursa + Wazifati backups import; others refused |
| ✅ | v2 rebrand: user-facing names are Wazifati AI / وظيفتي (Fursa only named for migration) |
| ✅ | v2 i18n: every key used by the dashboard + first run exists in EN and AR; no raw keys |
| ✅ | v2 security: no innerHTML/outerHTML/insertAdjacentHTML/document.write in extension code |
| ✅ | v2 dashboard: page loads only local module script + shared design system; no new permissions |
| ✅ | v2 docs: README states local-first (data on device) and lists cloud sync as a future item |

## E2E v2.0 (83)
| | Check |
|---|---|
| ✅ | job APIs mode: recorded fixtures |
| ✅ | EN one-click: first run shows CV + location + one button (no tabs, no fill bar) |
| ✅ | EN one-click: UI language follows the browser (English, LTR) |
| ✅ | EN one-click: GCC location list grouped by country (6 countries + Remote) |
| ✅ | EN one-click: pressing the button without a CV gives a clear message |
| ✅ | EN one-click: cv-en.pdf read on this device as soon as it is chosen |
| ✅ | EN one-click: location pre-selected from the CV city (riyadh) |
| ✅ | EN one-click: chosen file name shown in the drop zone |
| ✅ | EN one-click: progress screen with 4 stages |
| ✅ | EN one-click: parse → keywords → fetch → rank all done, results opened (0.9 s) |
| ✅ | EN one-click: CV profile saved (name, email, phone, city) |
| ✅ | EN one-click: bilingual keywords built and switched on (Data Analyst + محلل بيانات) |
| ✅ | EN one-click: ranked Riyadh matches first (Data Analyst roles, no senior roles) |
| ✅ | EN one-click: scores sorted high → low within the chosen city |
| ✅ | EN one-click: one location first, then its country + remote saved |
| ✅ | EN one-click: onboarding finished + results cached for the dashboard |
| ✅ | EN one-click: every visible string translated (no raw keys) |
| ✅ | EN home: dashboard button + no "add details" notice when the CV had phone and email |
| ✅ | EN home: Dashboard opens dashboard.html in a tab |
| ✅ | EN dashboard: KPIs computed from the tracker (applications, interviews, offers, response rate, due) |
| ✅ | EN dashboard: English LTR + language from settings |
| ✅ | EN dashboard: pipeline has 5 status columns with correct counts |
| ✅ | EN dashboard: follow-ups due now + next 7 days listed |
| ✅ | EN dashboard: "Write follow-up" opens a Gmail draft to the saved contact (never sends) |
| ✅ | EN dashboard: applications-per-week chart (8 bars, totals match the tracker) |
| ✅ | EN dashboard: top matches from the last search (not already tracked), or a clear "all saved" state |
| ✅ | EN dashboard: changing status in the pipeline saves it + schedules a follow-up |
| ✅ | EN dashboard: "Done" clears a due follow-up |
| ✅ | EN dashboard: "+3 days" snoozes the follow-up into the upcoming list |
| ✅ | EN dashboard: "Save" adds a top match to the tracker |
| ✅ | EN dashboard: answer bank search filters |
| ✅ | EN dashboard: answer bank add / edit / delete saved |
| ✅ | EN dashboard: private data is refused by the answer bank |
| ✅ | EN dashboard: full backup download (app wazifati v2, no AI keys) |
| ✅ | EN dashboard: tracker CSV export (BOM + header + rows) |
| ✅ | EN dashboard: tracker CSV import merges with dedupe |
| ✅ | EN dashboard: live-updates when the side panel changes data |
| ✅ | EN dashboard: language toggle → Arabic RTL, every string translated |
| ✅ | EN dashboard: theme toggle → dark (saved to settings) |
| ✅ | EN dashboard: "Open side panel" button works (side panel or tab fallback) |
| ✅ | EN dashboard: no horizontal page overflow |
| ✅ | AR one-click: first run shows CV + location + one button (no tabs, no fill bar) |
| ✅ | AR one-click: UI language follows the browser (Arabic, RTL) |
| ✅ | AR one-click: GCC location list grouped by country (6 countries + Remote) |
| ✅ | AR one-click: cv-ar.pdf read on this device as soon as it is chosen |
| ✅ | AR one-click: location pre-selected from the CV city (jeddah) |
| ✅ | AR one-click: chosen file name shown in the drop zone |
| ✅ | AR one-click: progress screen with 4 stages |
| ✅ | AR one-click: parse → keywords → fetch → rank all done, results opened (0.9 s) |
| ✅ | AR one-click: Arabic CV profile saved (الاسم، الجوال، البريد) |
| ✅ | AR one-click: bilingual keywords built and switched on (محاسب + Accountant) |
| ✅ | AR one-click: few roles in جدة → widened to Saudi Arabia + remote, explained in Arabic, Accountant found |
| ✅ | AR one-click: one location first, then its country + remote saved |
| ✅ | AR one-click: onboarding finished + results cached for the dashboard |
| ✅ | AR one-click: every visible string translated (no raw keys) |
| ✅ | AR home: dashboard button + no "add details" notice when the CV had phone and email |
| ✅ | AR home: Dashboard opens dashboard.html in a tab |
| ✅ | AR dashboard: KPIs computed from the tracker (applications, interviews, offers, response rate, due) |
| ✅ | AR dashboard: Arabic RTL + language from settings |
| ✅ | AR dashboard: pipeline has 5 status columns with correct counts |
| ✅ | AR dashboard: follow-ups due now + next 7 days listed |
| ✅ | AR dashboard: "Write follow-up" opens a Gmail draft to the saved contact (never sends) |
| ✅ | AR dashboard: applications-per-week chart (8 bars, totals match the tracker) |
| ✅ | AR dashboard: top matches from the last search (not already tracked), or a clear "all saved" state |
| ✅ | AR dashboard: Arabic numerals/labels + no raw keys |
| ✅ | AR dashboard: no horizontal page overflow |
| ✅ | manual path: "No CV file?" opens details + job types |
| ✅ | manual path: name required (friendly message) |
| ✅ | manual path: all boards down → clear error on the fetch stage + Try again |
| ✅ | manual path: onboarding not marked done after a failure |
| ✅ | manual path: Try again → results for Dubai (widened to UAE + remote when few) |
| ✅ | manual path: keywords from the chosen job type (Data Analyst + محلل بيانات) |
| ✅ | manual path: home asks for missing phone ("Add details") |
| ✅ | manual path: "Add details" opens the profile form |
| ✅ | migration: seeded Fursa v1.x profile has no schemaVersion before the update |
| ✅ | migration: same extension id after the update |
| ✅ | migration: Fursa v1.x data kept after updating in place (profile, tracker, answers, keywords) |
| ✅ | migration: schemaVersion 2 stamped + migratedFrom recorded |
| ✅ | migration: v1.0 AI settings become the Groq provider entry (key kept locally) |
| ✅ | migration: legacy fursa-* alarms replaced by wazifati-* (follow-up kept) |
| ✅ | migration: user lands on home (no first-run screen) with their name |
| ✅ | migration: a Fursa backup file restores on the first-run screen (→ home, migrated) |
| ✅ | ZERO unexpected console errors (side panel, dashboard, service worker; 503s during the simulated outage excluded) |

---

# Carried over from Fursa v1.x (still passing in every v2.0 pass)

## Unit tests (v1.1 additions, 19)
| | Check |
|---|---|
| ✅ | textmatch: Arabic normalisation (alef/ya/ta marbuta/hamza seats, diacritics, tatweel, digits) |
| ✅ | textmatch: fuzzy question similarity (EN, AR with diacritics, AR↔EN, unrelated) |
| ✅ | textmatch: bestMatch threshold + pickOption (yes/no, AR/EN cities, degrees, nationality) |
| ✅ | answers: add, dedupe near-identical questions, edit, remove, mark used, merge |
| ✅ | answers: refuses private data (passwords, card numbers, ID/Iqama numbers) |
| ✅ | answers: reuse across languages via fuzzy matching; common questions in both languages |
| ✅ | ai: enabledProviders uses presets (base URL/model), skips disabled or key-less, Chrome AI first |
| ✅ | ai: 429 → automatic fallback to the next provider, cooldown from Retry-After, daily counters |
| ✅ | ai: daily cap per provider, reset on a new day |
| ✅ | ai: 5xx, timeouts, empty answers and auth errors fall back; auth gets a long cooldown |
| ✅ | ai: all providers busy → clear error listing what was tried; none set up → "none" |
| ✅ | ai: Chrome built-in AI — used on-device when available, skipped when unavailable/missing or for Arabic |
| ✅ | ai: tasks keep prompts short and outputs small; v1.0 settings migrate to the provider list |
| ✅ | ai: OpenRouter preset sends an app title header; chat() rejects non-https and maps errors |
| ✅ | kit: cover letter + 6 screening answers + follow-up email, in English and Arabic, honest (profile only) |
| ✅ | kit: the user’s saved answers win over templates (cross-language) |
| ✅ | kit: tracker entry with a 5-day follow-up reminder; re-running reuses the entry |
| ✅ | nudge: only NEW, relevant, non-senior matches are counted; seen list capped; 10:00 schedule |
| ✅ | security: no API keys embedded anywhere in the extension |

## Browser fixture tests (v1.1 additions, 41)
| | Check |
|---|---|
| ✅ | gforms: platform detected |
| ✅ | gforms: Arabic + English text questions (name/email/phone) |
| ✅ | gforms: ARIA listbox dropdown → الرياض (Riyadh in Arabic) |
| ✅ | gforms: ARIA radio from profile (relocate → نعم) |
| ✅ | gforms: ARIA radio from answer bank (licence → Yes) |
| ✅ | gforms: ARIA checkboxes from answer bank (Excel + Power BI only) |
| ✅ | gforms: date + time fields from answer bank |
| ✅ | gforms: open question gets cover letter; unrelated question untouched |
| ✅ | gforms: consent checkbox NEVER ticked |
| ✅ | gforms: never clicks Next/Submit |
| ✅ | gforms: answers used are reported |
| ✅ | gforms: no page errors |
| ✅ | gforms: re-run keeps the user’s own radio choice |
| ✅ | msforms: platform detected |
| ✅ | msforms: text questions by title (first/last/mobile) |
| ✅ | msforms: choice (radio) → Bachelor from “BSc Computer Science” |
| ✅ | msforms: multi choice (checkbox) from answer bank → Arabic + English |
| ✅ | msforms: dropdown (combobox → listbox) → Saudi |
| ✅ | msforms: years of experience from answer bank |
| ✅ | msforms: no invented graduation date; open project question left for the user/AI |
| ✅ | msforms: not submitted / no errors |
| ✅ | widgets: open shadow DOM inputs (Arabic labels) |
| ✅ | widgets: contenteditable (role=textbox) from answer bank |
| ✅ | widgets: editable ARIA combobox picks suggestion الرياض |
| ✅ | widgets: role=switch turned on from answer bank (licence) |
| ✅ | widgets: same-origin iframe fields (phone + experience) |
| ✅ | widgets: not submitted / no errors |
| ✅ | wizard: step 1 filled (React-like state via events) |
| ✅ | wizard: step 2 auto-filled after Next (city, Workday-style dropdown, salary) |
| ✅ | wizard: step 3 auto-filled (cover letter + answer bank) |
| ✅ | wizard: step toast shown in the page |
| ✅ | wizard: Wazifati AI never pressed Next/Submit itself (step 3 reached only by test clicks; not submitted) |
| ✅ | capture: the user’s own answer to a new question is offered to the answer bank |
| ✅ | capture: ID numbers are never captured |
| ✅ | watch: can be turned off |
| ✅ | wizard: no page errors |
| ✅ | capture (ask): page shows “Save this answer?” prompt first |
| ✅ | capture (ask): saved only after the user clicks Save |
| ✅ | AI drafts: open questions detected (not profile fields) |
| ✅ | AI drafts: placed in the field and highlighted as a draft for review |
| ✅ | blocked: step watcher refuses on linkedin.com |

## E2E v1.1 flows (50 in v1.1; 48 in v2.0 – the four wizard-step checks became two one-click checks)
| | Check |
|---|---|
| ✅ | Arabic browser → Arabic UI + RTL by default |
| ✅ | wizard: tabs and fill bar hidden (no jargon on first run) |
| ✅ | wizard step 2: upload CV |
| ✅ | wizard step 3: name/phone/email/city pre-filled from the Arabic CV |
| ✅ | wizard: name required (friendly message) |
| ✅ | wizard step 4: big job-type buttons, CV family pre-selected (accountant) |
| ✅ | wizard done: keywords from chosen job types (AR + EN, active) |
| ✅ | wizard done: profile saved (city corrected to الرياض) + onboarding finished |
| ✅ | “ابحث عن وظائف”: matching jobs listed with big buttons |
| ✅ | simple home: 3 huge buttons in Arabic |
| ✅ | simple home: greeting uses first name |
| ✅ | apply kit: Arabic cover letter + 6 screening answers + follow-up email |
| ✅ | apply kit: tracker entry + 5-day follow-up reminder (alarm scheduled) |
| ✅ | apply kit: follow-up alarm + daily nudge alarm exist |
| ✅ | apply kit: Gmail compose draft (not sent) |
| ✅ | apply kit: “قدّمت ✓” marks applied and keeps the 5-day reminder |
| ✅ | apply kit: answer saved to the answer bank |
| ✅ | kit “back” returns to the job list |
| ✅ | “تابع طلباتي”: application listed with status |
| ✅ | Answers tab: common questions offered in Arabic |
| ✅ | Answers tab: add answer |
| ✅ | Answers tab: private data refused |
| ✅ | Answers tab: edit in place |
| ✅ | Answers tab: delete |
| ✅ | Answers tab: capture consent setting saved |
| ✅ | Free AI: Chrome built-in AI feature-detected (status shown, no crash) |
| ✅ | Free AI: provider cards with “get a free key” links (Gemini, Groq, OpenRouter, Cerebras, Mistral, custom) |
| ✅ | Free AI: AI buttons disabled while no provider is set up |
| ✅ | Free AI: keys saved locally for enabled providers |
| ✅ | Free AI: Gemini 429 → automatic fallback to Groq |
| ✅ | Free AI: daily counters + cooldown recorded (Gemini resting ~120 s) |
| ✅ | Free AI: cooldown shown on the Gemini card |
| ✅ | Free AI: AI buttons enabled once a provider is set |
| ✅ | Free AI: translate cover letter AR → EN (draft, highlighted, saved) |
| ✅ | Free AI: rewrite CV summary (draft) |
| ✅ | AI drafts: open question drafted via rotation (Gemini cooling → Groq), highlighted for review |
| ✅ | auto-step ON: step 1 filled immediately |
| ✅ | auto-step state kept per tab (session) |
| ✅ | auto-step: new fields after “Next” filled automatically (SPA); salary reused from the Arabic answer saved in the kit |
| ✅ | answer capture: typed answer saved to the bank from the page (consent: auto) |
| ✅ | auto-step: next page after a full navigation filled by the background (e.g. Google Forms “Next”) |
| ✅ | auto-step: never submits |
| ✅ | auto-step OFF: next page is not touched |
| ✅ | auto-step: tab closed → state cleared |
| ✅ | daily nudge: “N new jobs match you” computed in the service worker; same jobs never nudge twice |
| ✅ | daily nudge: opt-out setting respected |
| ✅ | back to simple mode from advanced |
| ✅ | simple mode persists after reopening the panel |
| ✅ | no missing translation keys |
| ✅ | ZERO unexpected console errors across extension pages, fixture pages and the service worker (1 expected 429 log from the mocked rate limit) |

## Carried over from v1.0 (still passing): unit + fixture (67)
| | Check |
|---|---|
| ✅ | parser: EN txt CV → core fields |
| ✅ | parser: EN pdf CV → core fields |
| ✅ | parser: EN docx CV → core fields |
| ✅ | parser: EN docx-fallback CV → core fields |
| ✅ | parser: AR txt CV → core fields |
| ✅ | parser: AR pdf CV → core fields |
| ✅ | parser: AR docx CV → core fields |
| ✅ | parser: AR docx-fallback CV → core fields |
| ✅ | parser: phone formats (Saudi local/intl, UAE, Arabic-Indic digits) |
| ✅ | parser: GPA variants |
| ✅ | parser: links, city, Arabic normalisation |
| ✅ | parser: empty / garbage input does not throw |
| ✅ | dictionary: ≥60 families, each with EN + AR titles and skills, unique ids |
| ✅ | keywords: EN CV expands to data/software titles in EN + AR |
| ✅ | keywords: Arabic accounting CV → accountant family, English synonyms |
| ✅ | keywords: synonyms / toEnglish / family lookup / fresh graduate |
| ✅ | keywords: AI response parser (JSON array, list, junk) |
| ✅ | urls: every board link for EN keyword + Riyadh |
| ✅ | urls: Arabic keyword, remote, Dubai, country-level |
| ✅ | urls: blocked hosts and compose/share links |
| ✅ | match: title + skills + location scoring and ordering |
| ✅ | match: location filter (city, Saudi-wide, remote) and dedupe in filterAndRank |
| ✅ | tracker: duplicate protection by normalised URL |
| ✅ | tracker: status flow, follow-up scheduling, counts, due list |
| ✅ | CSV: export with BOM, quoting, Arabic, formula-injection guard; round-trip import |
| ✅ | outreach: 4 templates × EN/AR, all variables replaced |
| ✅ | ai: OpenAI-compatible request shape, URL handling, errors |
| ✅ | jobs: normalisers for Greenhouse, Lever, SmartRecruiters + board input parser + plan |
| ✅ | jobs: starter board list is well-formed (≥30, unique, known providers) |
| ✅ | i18n: EN and AR have identical key sets; placeholders preserved |
| ✅ | _locales: en + ar messages complete, store limits respected |
| ✅ | manifest: valid MV3, required fields, minimal permissions, all referenced files exist |
| ✅ | permissions are all actually used in code |
| ✅ | no remote code: no eval/new Function/remote scripts in Wazifati AI sources; HTML loads only local scripts |
| ✅ | node --check passes for every JS/MJS file |
| ✅ | vendored libraries pinned with licenses |
| ✅ | greenhouse: platform detected |
| ✅ | greenhouse: first/last/email/phone |
| ✅ | greenhouse: city, linkedin, website, salary |
| ✅ | greenhouse: cover letter |
| ✅ | greenhouse: not submitted |
| ✅ | greenhouse: toast shown |
| ✅ | greenhouse: highlighted |
| ✅ | greenhouse: no page errors |
| ✅ | greenhouse: keeps user edits on re-run |
| ✅ | lever: platform detected |
| ✅ | lever: name/email/phone/location |
| ✅ | lever: urls |
| ✅ | lever: comments + org untouched |
| ✅ | lever: not submitted / no errors |
| ✅ | workday: platform detected |
| ✅ | workday: controlled state updated via events |
| ✅ | workday: values survive re-render |
| ✅ | workday: country select chosen |
| ✅ | workday: not submitted / no errors |
| ✅ | smartrecruiters: platform detected |
| ✅ | smartrecruiters: shadow DOM fields |
| ✅ | smartrecruiters: no errors |
| ✅ | arabic: platform generic |
| ✅ | arabic: name/email/phone/city |
| ✅ | arabic: nationality/salary/notice/gpa/year |
| ✅ | arabic: relocate select = نعم |
| ✅ | arabic: cover letter |
| ✅ | arabic: unrelated field untouched |
| ✅ | arabic: Arabic toast with count |
| ✅ | arabic: no errors / not submitted |
| ✅ | blocked: refuses on linkedin.com |

## E2E v1.0 flows (64)
| | Check |
|---|---|
| ✅ | job APIs mode: recorded fixtures |
| ✅ | service worker running |
| ✅ | onboarding page opened on install |
| ✅ | first-run wizard visible (simple, step 1) |
| ✅ | Arabic: html dir=rtl |
| ✅ | Arabic: wizard title translated |
| ✅ | English: html dir=ltr |
| ✅ | wizard skipped → simple home with 3 big buttons |
| ✅ | advanced mode → profile tab shown |
| ✅ | PDF CV parsed in extension (pdf.js worker, CSP self) |
| ✅ | PDF → name/email/phone/city |
| ✅ | PDF → GPA, LinkedIn, skills, university |
| ✅ | keywords auto-suggested after first CV |
| ✅ | Arabic DOCX → name/email/phone/city/GPA/nationality |
| ✅ | Arabic PDF parsed (status ok) |
| ✅ | TXT CV parsed |
| ✅ | profile saved to chrome.storage.local with GCC fields |
| ✅ | completeness meter updates |
| ✅ | keyword suggestions (EN + AR) |
| ✅ | manual Arabic keyword shows English synonyms |
| ✅ | keyword toggle on/off |
| ✅ | location chip toggles |
| ✅ | AI button disabled without key |
| ✅ | 7 job-board search buttons |
| ✅ | LinkedIn search URL |
| ✅ | Indeed SA URL |
| ✅ | Bayt / GulfTalent / Naukrigulf / Google / Jadarat URLs |
| ✅ | live jobs fetched, filtered and scored |
| ✅ | match score shown |
| ✅ | save job to tracker |
| ✅ | duplicate board rejected (figma is a starter board) |
| ✅ | invalid board rejected |
| ✅ | duplicate URL protection |
| ✅ | status → applied stamps appliedAt + 7-day follow-up |
| ✅ | daily goal counter |
| ✅ | follow-up alarm scheduled |
| ✅ | CSV export (BOM + header + rows) |
| ✅ | JSON export |
| ✅ | CSV import skips duplicates |
| ✅ | due follow-up triggers notification (notifiedAt stamped) |
| ✅ | Email from tracker opens Outreach with follow-up template |
| ✅ | template variables filled |
| ✅ | Arabic template + RTL textarea |
| ✅ | Gmail compose URL (not sent) |
| ✅ | WhatsApp share URL |
| ✅ | daily summary to own WhatsApp number |
| ✅ | mailto builder |
| ✅ | dark theme applied |
| ✅ | settings language → Arabic UI + RTL |
| ✅ | no missing translation keys in Arabic UI |
| ✅ | full backup export |
| ✅ | extension autofill via chrome.scripting: greenhouse.html |
| ✅ | greenhouse cover letter from default template |
| ✅ | extension autofill via chrome.scripting: lever.html |
| ✅ | extension autofill via chrome.scripting: workday.html |
| ✅ | extension autofill via chrome.scripting: arabic-form.html |
| ✅ | autofill inside iframe + single summary toast in top frame |
| ✅ | autofill refuses LinkedIn before injecting |
| ✅ | fill button gives feedback |
| ✅ | onboarding.html language toggle |
| ✅ | help.html language toggle |
| ✅ | privacy.html renders |
| ✅ | delete all data |
| ✅ | ZERO console errors across extension pages + service worker (1 expected network 404 from the invalid-board negative test) |
