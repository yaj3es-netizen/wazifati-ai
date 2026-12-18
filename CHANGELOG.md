# Changelog

## v2.0.0 — 2026-12-18 · Wazifati AI (وظيفتي): Fursa merged in
**Fursa is now Wazifati AI.** The complete, tested Fursa v1.1.0 extension (CV parsing, bilingual keywords, live company boards, match scoring, search links, universal autofill, answer bank, free-AI rotation, apply kit, outreach, tracker, simple mode) moved into the `wazifati-ai` repository and became Wazifati AI 2.0.0, built around the promise **"one CV, one location, one click"**.
- **One-click first run:** the first screen asks for exactly three things – CV, one location (GCC list grouped by country: Saudi cities, UAE, Qatar, Kuwait, Bahrain, Oman, Remote) and one button. The CV is parsed as soon as it is chosen (pre-selects the CV's city); "Find my jobs" builds bilingual keywords, fetches the 40 public boards, ranks for the chosen place and opens the results. Progress screen with 4 stages, clear error + "Try again" when boards are unreachable, "No CV file? Enter your details" path, "Restore a backup (Wazifati AI or Fursa)".
- **One location ranking:** jobs in the chosen city first; when fewer than 5 match, the rest of the country and remote roles are added below them and the results say so. Remote roles limited to another region (e.g. "Remote – USA") are skipped. New GCC country locations (UAE, Qatar, Kuwait, Bahrain, Oman).
- **Dashboard** (`dashboard.html`, opened from the side panel header or home): KPIs (applications, this week, interviews, offers, response rate, follow-ups due), 5-column pipeline with status changes, follow-ups due / next 7 days (Gmail draft, +3 days, done), applications per week (SVG chart, 8 weeks, Sunday-start weeks), top matches from the last search (save/open), answer bank (search/add/edit/delete), export (backup JSON, tracker CSV) and import (backup incl. Fursa, tracker CSV/JSON). EN/AR RTL, light/dark, live updates. **No new permissions.**
- **Migration from Fursa:** storage schema v2 (`migrateStorage`, idempotent): Fursa v1.x data kept on an in-place update, v1.0 AI settings persisted as providers, malformed rows dropped; per-job follow-up alarms re-created after updates (Chrome clears alarms on update) and legacy `fursa-*` alarms removed; Fursa backup files (`app: "fursa"`) accepted everywhere.
- **Rebrand:** name, `_locales`, UI strings (EN/AR), new icon set (geometric W + gold "click" dot), onboarding page, help (3 new FAQs), privacy policy, store listing and images, README EN/AR, zip `wazifati-ai-2.0.0.zip`. Internal identifiers renamed (`__wazifati*`, `data-wazifati-*`, `wazifati-*` alarms).
- **UX polish:** consistent empty states (results, tracker, answers, dashboard), loading skeleton while fetching, home "Add details" notice when phone/email are missing, compact icon header (works at 320 px), Latin digits in Arabic dates/numbers for consistency, removed the unused 4-step wizard screens and 35 unused strings.
- **Local-first:** no backend; README and privacy policy state that data stays on the device and list optional cloud sync as a future item.
- **Tests:** 144 unit + browser-fixture checks (17 new), 64 E2E v1.0 flows, 48 E2E v1.1 flows (adapted to the one-click first run), 82 new E2E v2 checks (one click EN + AR with the fixture CVs, manual path with a board outage and retry, dashboard EN/AR light/dark, real in-place update from a v1.1.0 install, Fursa backup restore, zero console errors). Live: 40/40 boards OK; E2E v2 also passes against the live APIs.

## Fursa history (before the merge)

### Fursa v1.1.0 — 2026-12-17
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

### Fursa v1.0.0 — 2026-12-16
First public release.
- Side panel app with Profile, Keywords, Jobs, Tracker, Outreach and Settings tabs, English/Arabic with full RTL, light/dark theme, first-run onboarding, help/FAQ and privacy pages.
- Local CV parsing (PDF via pdf.js 4.10.38, DOCX via mammoth 1.8.0 + built-in fallback, TXT) with Gulf profile fields.
- Bilingual keyword broadening (73 job families) and city selection.
- Search links for LinkedIn, Indeed, Bayt, GulfTalent, Naukrigulf, Google Jobs and Jadarat; live jobs from 40 public Greenhouse/Lever/SmartRecruiters boards with match scores.
- On-demand autofill (Greenhouse, Lever, Workday, SmartRecruiters, generic EN/AR, iframes, shadow DOM, React inputs). It never submits.
- Tracker with reminders, dedupe and CSV/JSON import/export; outreach templates (EN/AR) via Gmail, mailto and WhatsApp; optional OpenAI-compatible AI.
- Zip SHA-256: `72aaf9312122470e19e85d7d3d32060bcd4421f47a2a2ee2a5aa19567955e67f`
