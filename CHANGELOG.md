# Changelog — وظيفتي AI | Wazifati AI Platform

The platform (backend + dashboard + connected extension) lives on the `platform` branch and is tagged `platform-v*`.
The standalone extension on `main` keeps its own `v*` tags (see `CHANGELOG.md` on `main`).

## platform-v0.1.0 — 2026-12-19

First release of the full stack.

### Backend (FastAPI, `backend/`)
- 16+ data models (PostgreSQL + pgvector; SQLite for local runs), Alembic migration, RQ worker, APScheduler re-runs.
- Agents: CV parser (AR/EN, PDF/DOCX/TXT, LLM evidence-checked), location intelligence (Google Places or OpenStreetMap Overpass), company research (official careers pages), job discovery (Greenhouse, Lever, Ashby, Workable, SmartRecruiters, GCC sources, SearXNG), job matching (score breakdown, pgvector embeddings with Gemini), recruiter finder (evidence-backed, verified only), application writer (facts from the CV only), Gmail agent (approval queue, daily caps), WhatsApp agent (official Cloud API templates, signed webhooks), application tracker.
- Free LLM rotation (Gemini → Groq → OpenRouter, cooldown on 429) with a no-AI template fallback.
- Per-user daily quotas editable live in `/admin`; PDPL consents, export and delete.
- Live check: 1,679 GCC jobs pulled from real sources.

### Dashboard (Next.js, `apps/web/`)
- 5-step onboarding (CV → location → Gmail → WhatsApp → Start), home, jobs, approvals (one-tap batch), contacts with source evidence, activity, settings (search area, Maps import, permissions, caps, extension pairing), privacy, admin.
- Arabic RTL by default + English, light/dark, WCAG 2.1 AA (axe), no horizontal scroll on mobile.

### Chrome extension (`apps/chrome-extension/`, v1.0.0)
- Built on Fursa v1.1.0; works offline; optional cloud connection (Google sign-in or pairing code) fills prepared applications and attaches the CV; never auto-submits.
- Release zip `apps/chrome-extension/dist/wazifati-extension-1.0.0.zip`, SHA-256 `c40d6b9d2c18ca34fe6117e5c89d6143dc2838387218e61115fa6f64750ad606`.

### Fixed in this release
- **Jeddah employer search came back empty** when the first public Overpass mirror was down: every category query waited on the dead mirror and the search ended with zero employers. Mirrors now fail over with a 10-minute cooldown for a failed mirror, one retry round, a third mirror (`overpass.kumi.systems`), a 6-hour result cache, and an `osm_unavailable` reason when every mirror is down. Live re-check: 40 Jeddah employers on each of two runs.
- `alembic upgrade head` failed on SQLite (`CREATE EXTENSION vector`); the extension is now created on PostgreSQL only, so the README's local setup works.

### Pending on operator keys
- Live Gmail send, WhatsApp Business Cloud API and Google Maps (Places) verification need the operator's Google Cloud and Meta app keys. All three are covered by tests on recorded responses; free fallbacks (OpenStreetMap, SearXNG, wa.me links) work without keys.
