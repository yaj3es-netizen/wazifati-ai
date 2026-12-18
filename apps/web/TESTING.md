# Testing the Wazifati AI web dashboard (`apps/web`)

Everything here runs locally with no network access to Google, Meta or job boards.

| Layer | Command | What it proves |
|---|---|---|
| Types | `npm run typecheck` | `tsc --noEmit`, strict mode + `noUncheckedIndexedAccess`. API types in `lib/types.ts` mirror `docs/API.md`. |
| Lint | `npm run lint` | `eslint-config-next` (core-web-vitals + TypeScript + jsx-a11y) with **zero warnings**, plus a custom rule that rejects physical-direction Tailwind classes (`ml-`, `pr-`, `left-`, `text-right`, …) so layouts stay RTL-safe (logical `ms-/me-/ps-/pe-/start-/end-` only). |
| Build | `npm run build` | `next build` with `output: "standalone"` (the Docker artefact). |
| Bundle | `npm run bundle` | Gzip totals + the *real* first-load JS per route, measured in Chromium against the production server. Writes `bundle-report.json`; fails if any route exceeds `BUNDLE_BUDGET_KB` (default 200 kB gzip). |
| E2E | `npm run test:e2e` | Playwright against the production standalone server, wired to a contract mock of the backend. |

## The contract mock (`mock/`)

`mock/server.mjs` implements every endpoint in `docs/API.md` (same paths, shapes, error envelope `{"error":{"code","message"}}`,
CSRF header rule, `Idempotency-Key`, 401/403/404/409/422/429/503 codes). It is **test-only**; the app never imports it.
Each test seeds its own isolated session, so tests run in parallel:

```
POST /__mock/seed {"scenario":"fresh|full|empty|quota","admin":true,"fail":{"/api/dashboard/stats":1},"features":{"whatsapp":false}}
POST /__mock/whatsapp-connect {"token":"…"}   # simulates the user sending the wa.me opt-in message
GET  /__mock/log?token=…                       # requests seen (used to assert CSRF + Idempotency-Key headers)
```

Fixture data lives in `mock/fixtures.mjs`.

## Suites (`e2e/`)

| File | Covers |
|---|---|
| `onboarding.spec.ts` | Arabic end-to-end 5 steps (CV drag/drop input → location autocomplete → Gmail OAuth round-trip → WhatsApp QR/wa.me opt-in → **ابدأ البحث عن وظيفة**), unsupported file, keyboard combobox, “use my location” (geolocation), English flow with skipped connections, start disabled until CV+location, server without Gmail/WhatsApp keys. Asserts the CSRF header on every mutation and the Idempotency-Key on `search/start`. |
| `dashboard.spec.ts` | Home counters/pipeline/matches/activity/contacts, approve-all in one tap, missing-facts prompt, pause/resume/run-now with live step progress, error state + retry, empty states, auth redirect, jobs filters (URL-synced), score breakdown, official link (`target=_blank rel=noopener`), needs-info answers, mark submitted, prepare on demand, link-only portals, 404 job, edit/reject/approve single email, contact evidence + do-not-contact, activity paging, language toggle (dir/lang switch + persistence), dark mode persistence, permissions + cap + `scope_missing`, extension pairing code, Maps import, privacy consent withdraw/export/delete, operator quotas/toggles/usage and non-operator refusal. |
| `a11y.spec.ts` | axe-core WCAG 2.0/2.1 A+AA on every page in Arabic and English, three pages in dark mode, skip-link + keyboard reachability of “Approve all”. |
| `screens.spec.ts` | Screenshots of every page, Arabic + English, desktop (1366×900, full page) and mobile (Pixel 7) into `screenshots/{desktop,mobile}/`, plus a hard check that no page scrolls horizontally (RTL overflow guard). |
| `real-backend.spec.ts` | Only when `REAL_API` is set: the same onboarding against the **real FastAPI backend** (real CV parsing of `backend/tests/fixtures/cv-*.pdf`, real pipeline on recorded HTTP fixtures), then every dashboard page must load without an error state; axe + overflow on Home; screenshots in `screenshots/real-backend/`. |

## Running

```bash
cd apps/web
npm ci
npx playwright install chromium
npm run typecheck && npm run lint && npm run build && npm run test:e2e
```

Playwright starts the mock (`:4010`) and the standalone server (`:3100`, `API_ORIGIN=http://127.0.0.1:4010`) itself.
Run a subset with `npx playwright test e2e/a11y.spec.ts --project=desktop`.

### Against the real backend

```bash
# terminal 1 — backend on SQLite with recorded HTTP fixtures (no network)
cd backend
export DATABASE_URL=sqlite:////tmp/wz.db HTTP_FIXTURES_DIR=$PWD/tests/fixtures/http RUN_JOBS_INLINE=true \
       SECRET_KEY=local-e2e-secret-0123456789abcdef DEV_MODE=true
python -c "from app import models; from app.db import create_all; create_all()"
uvicorn app.main:app --port 8765
# terminal 2
cd apps/web && REAL_API=http://127.0.0.1:8765 npx playwright test --project=real-backend
```

### Clean passes in a constrained sandbox

`scripts/pass.sh <n> <phase…>` runs one phase at a time (`static`, `build`, `bundle`, `e2e-flows`, `e2e-a11y`,
`e2e-screens`, `e2e-real`), logs to `test-output/pass<n>-<phase>.log` and appends a summary line to `test-output/passes.txt`.
The `build` phase rebuilds from scratch (`rm -rf .next`) and restarts the servers.

## Visual review checklist (screenshots are inspected by hand)

RTL mirroring (sidebar on the right, arrows flipped, switches move the right way, score ring runs counter-clockwise),
mixed Arabic/English strings isolated with `<bdi>`/FSI so names and numbers keep their order, no clipped or truncated
labels at 412 px, sticky bars not covering content, dark-mode contrast.
