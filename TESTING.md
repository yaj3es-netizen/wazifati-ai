# Test results — platform-v0.1.0 (2026-12-18/19, Asia/Riyadh)

## Backend (`backend/`, pytest, no network — recorded HTTP fixtures)
- 3 consecutive full runs: **90 passed, 1 skipped** each (~16 s). Log: `backend/test-output/passes.txt`.
- The skip is `test_alembic_upgrade_matches_models`, which needs a PostgreSQL server (`TEST_DATABASE_URL`); the sandbox has none. The SQLite migration path is covered by the new `test_alembic_upgrade_on_sqlite`.
- New tests: Overpass mirror failover + cache (`test_overpass_failover_parks_dead_mirror_and_caches`), `osm_unavailable` reason, SQLite migration.

## Live workflow (real network, no operator keys)
Real backend on SQLite, guest account, `cv-en.pdf`, location «جدة / Jeddah» 25 km, Start:

| Step | Result |
|---|---|
| CV parse | titles Data Analyst / Teaching Assistant / Intern |
| location_intelligence (OSM Overpass) | 29 Jeddah employers found, 27 added, 6 with websites |
| company_research | 4 company sites crawled, 1 careers page, 2 jobs |
| job_discovery | 43 boards, 7,505 postings, 1,670 GCC, 1,428 new |
| job_matching | 1,430 jobs, 250 scored, 17 matched, 5 qualified (top 64) |
| recruiter_finder | 1 verified contact |
| application_writer | 5 applications prepared |
| gmail_agent / whatsapp_agent | skipped: not connected (operator keys pending) |
| google_search | skipped: no SearXNG in the sandbox (runs in docker-compose) |

Whole pipeline: 4 min 53 s, status `ok`.
Jeddah employer search on its own (live, two runs): 40 employers each time after the failover fix (was 0 when the first mirror was down).

## Dashboard (`apps/web/`, `scripts/pass.sh 2 …`)
| Phase | Result |
|---|---|
| static (tsc + eslint, 0 warnings) | pass |
| build (clean `next build`) | pass |
| bundle budget | pass |
| e2e-flows (onboarding + dashboard) | 28 passed |
| e2e-a11y (axe WCAG 2.1 AA, AR/EN, dark) | 24 passed |
| e2e-screens (desktop + mobile, no RTL overflow) | 38 passed |
| e2e-real (against the real FastAPI backend) | 2 passed |

Screenshots in `apps/web/screenshots/` were reviewed by hand.

## Chrome extension (`apps/chrome-extension/`, v1.0.0)
- Release zip unchanged: SHA-256 `c40d6b9d2c18ca34fe6117e5c89d6143dc2838387218e61115fa6f64750ad606`.
- Earlier: 5 identical full passes of 293 checks; 12/12 contract checks against the real backend (see its TESTING.md).
- Re-run for this release: unit suite 142/142.

## Pending on operator keys
Live Gmail send/read, WhatsApp Business Cloud API (templates + webhook) and Google Maps Places need the operator's Google Cloud and Meta app credentials. They are covered by fixture tests only.
