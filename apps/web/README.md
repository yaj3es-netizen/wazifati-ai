# Wazifati AI · وظيفتي — web dashboard

Next.js (App Router, TypeScript, Tailwind v4) dashboard for the one-CV / one-location job assistant.
Arabic RTL by default with an English LTR toggle, IBM Plex Sans Arabic self-hosted (`app/fonts`, OFL), CSS logical
properties only, light/dark/system theme, WCAG 2.1 AA (axe-checked).

- `app/onboarding` — the 5 steps: CV → location → Gmail → WhatsApp QR → **ابدأ البحث عن وظيفة** (connections skippable).
- `app/(app)/home` — counters, pipeline, missing-fact prompts, one-tap approvals, top matches, live activity, contacts.
- `jobs`, `jobs/[id]` (score breakdown + official link + application), `approvals`, `contacts` (source evidence),
  `activity`, `settings` (language, theme, search area + Maps import, permissions, caps, notifications, connections,
  extension pairing, CV), `privacy` (consents, export, delete), `admin` (operator quotas, toggles, tuning, usage).
- `lib/api.ts` + `lib/types.ts` follow `docs/API.md`; `lib/query.ts` is a tiny SWR-style cache with polling.
- `app/api/[...path]/route.ts` proxies `/api/*` to `API_ORIGIN` when no reverse proxy is in front (dev, plain Docker).
  Behind Caddy the backend is reached directly on the same origin.

```bash
npm ci
API_ORIGIN=http://127.0.0.1:8000 npm run dev     # http://localhost:3000
npm run build && PORT=3000 API_ORIGIN=… node scripts/serve-standalone.mjs
docker build -t wazifati-web . && docker run -p 3000:3000 -e API_ORIGIN=http://api:8000 wazifati-web
```

Tests: see [TESTING.md](./TESTING.md).
