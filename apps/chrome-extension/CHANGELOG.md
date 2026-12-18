# Changelog – وظيفتي AI | Wazifati AI (Chrome extension)

## v1.0.0 — 2026-12-18
First release under the Wazifati AI name, built on the tested Fursa v1.1.0 engine (history below).
- **Rebrand:** "وظيفتي AI | Wazifati AI" everywhere (names, copy, store listing, privacy policy, help, welcome page); new icon set (briefcase + AI sparkle) drawn from scratch; default locale Arabic.
- **Modern, minimal, Arabic-first UI:** bundled IBM Plex Sans Arabic (OFL, no network fonts), new design tokens (deep green, one accent), logical CSS only (RTL/LTR), light/dark themes; bidi isolation for Arabic names/questions inside English text and vice versa.
- **Same 5-step setup as the web app:** upload CV → check details → where do you want to work (city chips + free text + remote) → job types → start (with optional cloud connect).
- **Toolbar popup:** one big "Fill this page" button, open the side panel, settings; shows whether the cloud is connected.
- **Options page:** language, theme, Wazifati cloud.
- **Optional "Connect to Wazifati cloud"** (matches `docs/API.md`): Sign in with Google via `chrome.identity.launchWebAuthFlow` → `POST /api/auth/extension/token`, or the dashboard pairing code → `POST /api/auth/extension/exchange`; profile sync (`/api/me`, `/api/profile`, fills only empty local fields); on an application page "Fill this page" fetches `GET /api/extension/prepared?url=` and fills the prepared profile fields, cover letter and claim-checked answers, attaches the original CV (`/api/extension/resume/{id}`) to the CV upload field, leaves "needs you" questions empty, reports `filled` and — only when the user says so — `submitted` (`POST /api/extension/sync`); `blocked_site` / `already_submitted` → nothing is filled; server down or revoked token → local fill and a clear message; disconnect → `POST /api/auth/logout`.
- **Permissions:** `identity` and the backend origin are optional and requested at runtime from the click; operator default backend set at build time (`config/extension.config.json` → `config.json`), user override in Options.
- **Tests:** all Fursa suites carried over and updated (wizard now 5 steps), new cloud unit tests (mocked fetch/chrome) and a cloud E2E against a mock backend, popup/options/side-panel screenshots in Arabic and English.

## Fursa history (predecessor)

## v1.1.0 — 2026-12-17
Simple, Arabic-first, and fills almost any form.
- **Simple mode (default):** Arabic-first 4-step wizard (CV → name/phone/email/city → job types → done) and a home screen with three big buttons (ابحث عن وظائف / عبّئ هذه الصفحة / تابع طلباتي); large fonts, tooltips, advanced tabs behind "وضع متقدم". Arabic UI by default in Arabic browsers.
- **Universal form filling:** Google Forms and Microsoft Forms adapters; generic ARIA support (radio, checkbox, switch, listbox, combobox), contenteditable, React/Angular/Vue inputs, open shadow DOM, same-origin iframes, Workday-style dropdowns; question-title matching in Arabic and English; date/time fields; never ticks consent boxes; never clicks Next/Submit.
- **Auto-fill each step** (per tab, optional): MutationObserver + URL watcher in the page for single-page forms, and background re-fill after full page loads (e.g. Google Forms "Next"); stops on tab close or switch-off.
- **Smart answer bank** ("Answers" tab): capture with consent (ask / auto / off), fuzzy Arabic/English matching (alef/ya/ta-marbuta/hamza variants, diacritics, tatweel, Arabic digits, bilingual concept map), private data refused, editable list, common questions.
- **Free AI with automatic rotation** (optional): Chrome built-in AI (Prompt API, on-device) → user's own keys for Google AI Studio (Gemini), Groq, OpenRouter (:free), Cerebras, Mistral or any OpenAI-compatible endpoint; fallback on 429/5xx/timeouts/auth errors, per-provider cooldowns and daily counters; AI drafts for open questions (highlighted), cover letter/answer polish, keywords, summary rewrite, translation. No shared keys. v1.0 AI settings migrate automatically.
- **Apply kit:** tailored cover letter + 6 screening answers + follow-up email (Gmail compose) + tracker entry with a 5-day reminder; "I applied ✓".
- **Daily nudge:** "N new jobs match you" notification once a day (opt-out).
- AI buttons for CV-summary rewrite and Arabic⇄English translation (Profile and Apply kit), shown as drafts.
- Docs: README (EN+AR) with free-AI provider guide, PRIVACY (AI providers), store listing and permission justifications updated.
- Tests: 241 checks per pass (127 unit + browser fixtures, 64 E2E v1.0 flows, 50 E2E v1.1 flows), 6 full passes on the release zip.
- Zip SHA-256: `bd2c7c111ccd0608cab59ad4a4543c30e60aa1c1f47a1fcf3f9cd82fcde3942e` (808,623 bytes, 42 files)

## v1.0.0 — 2026-12-16
First public release.
- Side panel app with Profile, Keywords, Jobs, Tracker, Outreach and Settings tabs, English/Arabic with full RTL, light/dark theme, first-run onboarding, help/FAQ and privacy pages.
- Local CV parsing (PDF via pdf.js 4.10.38, DOCX via mammoth 1.8.0 + built-in fallback, TXT) with Gulf profile fields.
- Bilingual keyword broadening (73 job families) and city selection.
- Search links for LinkedIn, Indeed, Bayt, GulfTalent, Naukrigulf, Google Jobs and Jadarat; live jobs from 40 public Greenhouse/Lever/SmartRecruiters boards with match scores.
- On-demand autofill (Greenhouse, Lever, Workday, SmartRecruiters, generic EN/AR, iframes, shadow DOM, React inputs). It never submits.
- Tracker with reminders, dedupe and CSV/JSON import/export; outreach templates (EN/AR) via Gmail, mailto and WhatsApp; optional OpenAI-compatible AI.
- Zip SHA-256: `72aaf9312122470e19e85d7d3d32060bcd4421f47a2a2ee2a5aa19567955e67f`
