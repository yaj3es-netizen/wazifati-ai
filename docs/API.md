# Wazifati AI — Backend API (v1)

Single source of truth for the web dashboard (`apps/web`) and the Chrome extension (`apps/chrome-extension`).
All paths are under **`/api`** on the public origin (Caddy serves the dashboard at `/` and proxies `/api/*` to FastAPI),
e.g. `https://wazifati.example.com/api/me`. In local dev: `http://localhost:8080/api/...` (Caddy) or `http://localhost:8000/api/...` (uvicorn directly).

## Conventions

| Topic | Rule |
|---|---|
| Content type | JSON (`application/json; charset=utf-8`) unless stated (CV upload is `multipart/form-data`). |
| Auth | Session JWT. Web: HttpOnly cookie **`wz_session`** set by the OAuth callback (same-origin, `SameSite=Lax`). Extension / scripts: header **`Authorization: Bearer <token>`**. Either works on every authenticated endpoint. |
| CSRF | Cookie-authenticated state-changing requests (POST/PUT/PATCH/DELETE) must send header **`X-Requested-With: wazifati`** (any value accepted; header must exist). Bearer requests are exempt. |
| Errors | Non-2xx bodies are always `{"error": {"code": "snake_case_code", "message": "human text (en)"}}`. Validation errors use code `validation_error` and add `"fields": [...]`. |
| Common codes | `unauthorized` (401), `forbidden` (403), `not_found` (404), `conflict` (409), `quota_exceeded` (429), `feature_disabled` (503 — operator has no key / switched it off), `validation_error` (422). |
| Idempotency | `POST /api/search/start`, `POST /api/approvals/approve` and `POST /api/extension/sync` honour an optional **`Idempotency-Key`** header (≤ 80 chars). Repeating a key within 24 h returns the first response. |
| Times | ISO-8601 UTC strings (`2026-12-18T09:30:00+00:00`). |
| IDs | 32-char hex strings. |
| Language | Texts the backend generates for the user (cover letters, WhatsApp) follow `lang` (`ar`/`en`). Activity items are **keys + params**; the client renders them (see *Activity kinds*). |
| Pagination | `?limit=` (default 50, max 200) & `?offset=`; responses include `"total"`. |

### Shared objects

`Location`
```json
{"label": "جدة / Jeddah", "city": "Jeddah", "country": "sa", "lat": 21.4858, "lon": 39.1925, "radius_km": 25, "source": "local|places|osm|geolocation"}
```

`Job` (compact)
```json
{"id": "…", "title": "Backend Engineer", "company_name": "Salla", "company_id": "…", "location": "Jeddah, Saudi Arabia",
 "city": "Jeddah", "country": "sa", "remote": false, "url": "https://…", "apply_url": "https://…",
 "source": "greenhouse|lever|ashby|smartrecruiters|workable|workday|search|careers_page",
 "apply_mode": "extension|email|external_only", "posted_at": "2026-12-01", "deadline": null,
 "salary": {"min": null, "max": null, "currency": null}, "discovered_at": "…"}
```
`apply_mode`: `extension` = employer ATS/careers page the extension can help fill; `email` = a verified HR inbox exists and the job has no form;
`external_only` = portal we never automate (LinkedIn, Indeed, Bayt, GulfTalent, Naukrigulf, Jadarat…) — show an "Open" link only.

`Match`
```json
{"score": 78, "stage": "discovered|qualified|prepared|submitted|interview|rejected|archived",
 "eligibility": "ok|unknown|fail", "missing": ["work_authorization"],
 "breakdown": {"skills": {"score": 24, "max": 30, "detail": "8/10 skills: python, sql…"}, "experience": {"score": 16, "max": 20, "detail": "…"},
               "title": {"score": 12, "max": 15, "detail": "…"}, "location": {"score": 10, "max": 10, "detail": "within 4 km"},
               "salary": {"score": 5, "max": 10, "detail": "not published"}, "education": {"score": 8, "max": 10, "detail": "…"},
               "eligibility": {"score": 3, "max": 5, "detail": "unknown: sponsorship"}},
 "reasons": ["Strong skills overlap", "…"], "method": "embeddings|tfidf", "dismissed": false}
```
Eligibility `unknown` never counts as a failure; it awards partial points and puts the item into `missing` (the user is asked).

`Application`
```json
{"id": "…", "job": {Job}, "status": "needs_info|prepared|approved|submitted|paused|interview|rejected|offer|withdrawn",
 "route": "extension|email|external_only", "lang": "ar|en", "pause_reason": "captcha|otp|declaration|missing_info|… or null",
 "cover_letter": {"id": "…", "lang": "en", "title": "…", "content": "…", "generator": "llm|template"},
 "answers": [{"id": "…", "question": "Are you legally authorised to work in Saudi Arabia?", "answer": "Yes — Saudi national" , "needs_user": false, "fact_ids": ["…"]}],
 "claim_check": {"ok": true, "checked": 14, "unsupported": [], "removed": []},
 "submitted_at": null, "confirmation": null, "created_at": "…"}
```

---

## 1. Health & public config (no auth)

| Method | Path | Response |
|---|---|---|
| GET | `/api/health` | `{"status":"ok"}` — liveness (process up). |
| GET | `/api/health/ready` | `{"status":"ok|degraded","db":"ok|error","redis":"ok|error|disabled","version":"0.1.0"}` — 200 when DB ok, 503 otherwise. |
| GET | `/api/config` | `{"app_name":"Wazifati AI","version":"0.1.0","features":{"google_login":bool,"guest_login":bool,"gmail_send":bool,"gmail_readonly":bool,"google_places":bool,"search_provider":"google_cse|searxng|brave|null","whatsapp":bool,"hunter":bool,"apollo":bool,"llm":bool,"embeddings":bool,"osm":true,"ats_apis":true},"whatsapp_business_number":"9665…|null","google_extension_client_id":"…|null","upload_max_mb":8}` |

## 2. Authentication

| Method | Path | Body / query | Response |
|---|---|---|---|
| GET | `/api/auth/google/start` | `?want=login|gmail|gmail_read&next=/dashboard&format=redirect|json` | `302` to Google consent (default) or `{"url":"https://accounts.google.com/…"}` with `format=json`. `want=gmail` adds `gmail.send`; `gmail_read` adds `gmail.readonly` (only if operator enabled it). If already signed in, the new grant is attached to the current user. `503 feature_disabled` without Google keys. |
| GET | `/api/auth/google/callback` | `?code&state` (Google redirects here) | Sets `wz_session` cookie, `302` to `next` (default `/`). On error `302` to `/?auth_error=<code>`. |
| POST | `/api/auth/guest` | `{"lang":"ar"}` | `{"token":"<jwt>","candidate":{Me}}` + sets cookie. Account without Google (CV + location still work; Gmail needs a later Google connect which upgrades the same account). `503` if operator set `ALLOW_GUEST=false`. |
| POST | `/api/auth/extension/token` | `{"google_access_token":"ya29…"}` (from `chrome.identity.getAuthToken`) | `{"token":"<jwt>","candidate":{Me}}`. Backend validates the token with Google `tokeninfo` (audience must be `GOOGLE_EXTENSION_CLIENT_ID` or `GOOGLE_CLIENT_ID`) and signs in/creates the same account as the web login (matched by Google `sub`). |
| POST | `/api/auth/extension/pair` | *(auth)* `{}` | `{"code":"7K3M9Q","expires_at":"…"}` — 6-char code valid 10 min; the dashboard shows it, the user types it into the extension. Works without Google keys. |
| POST | `/api/auth/extension/exchange` | `{"code":"7K3M9Q"}` | `{"token":"<jwt, kind=extension, 90 days>","candidate":{Me}}`. `404 not_found` for wrong/expired code. Single use. |
| POST | `/api/auth/logout` | `{"all_devices": false}` | `{"ok":true}`; clears cookie. `all_devices:true` revokes every token (bumps token version). |

`Me`
```json
{"id":"…","email":"user@gmail.com|null","display_name":"Sara","ui_lang":"ar","is_admin":false,"is_guest":false,
 "location":{Location}|null,"search_status":"idle|running|active|paused","last_run_at":null,
 "gmail":{"connected":true,"email":"user@gmail.com","can_send":true,"can_read":false},
 "whatsapp":{"connected":false,"number":null},
 "onboarding":{"has_cv":true,"has_location":true,"missing":["work_authorization"],"can_start":true}}
```

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/api/me` | | `Me` |
| PATCH | `/api/me` | `{"ui_lang":"en","display_name":"Sara A."}` | `Me` |

## 3. Onboarding (CV, location, missing facts)

| Method | Path | Body | Response |
|---|---|---|---|
| POST | `/api/onboarding/cv` | multipart: `file` (PDF/DOCX/TXT ≤ `upload_max_mb`) | `{"resume_id":"…","lang":"ar","parser":"rules|llm","profile":{Profile},"facts_count":31,"missing":[Question…]}`. A new upload never overwrites earlier resumes. Errors: `413 file_too_large`, `422 unsupported_file`, `422 cv_text_too_short`. Records consent `cv_processing`. |
| GET | `/api/onboarding/state` | | `Me.onboarding` plus `{"questions":[Question…]}` |
| GET | `/api/onboarding/questions` | | `{"questions":[Question…]}` — only essentials the CV lacks. |
| POST | `/api/onboarding/answers` | `{"answers":{"nationality":"Saudi","work_authorization":"citizen","professional_license":"SCFHS 12345","min_salary_sar":8000}}` | `{"missing":[…],"questions":[Question…]}` — stored as `candidate_facts` with `source:"user"`. Paused applications waiting on these facts are re-prepared. |
| GET | `/api/profile` | | `{"profile":{Profile},"facts":[{"id","kind","value","evidence","source":"cv|user|llm","confidence"}],"resume":{"id","filename","lang","created_at","parser"}}` |
| DELETE | `/api/profile/facts/{fact_id}` | | `{"ok":true}` — user removes a wrong fact (it will not be used in applications). |

`Question`
```json
{"key":"work_authorization","type":"choice|text|number","required":true,
 "question_ar":"ما وضعك النظامي للعمل في السعودية؟","question_en":"What is your work authorisation in Saudi Arabia?",
 "options":[{"value":"citizen","ar":"مواطن سعودي","en":"Saudi national"},{"value":"gcc_national","ar":"مواطن خليجي","en":"GCC national"},
            {"value":"iqama_transferable","ar":"مقيم بإقامة قابلة للنقل","en":"Resident, transferable Iqama"},{"value":"needs_sponsorship","ar":"أحتاج إلى كفالة/تأشيرة","en":"Need visa sponsorship"}]}
```
Keys: `nationality` (text), `work_authorization` (choice), `professional_license` (text, only for regulated professions), `min_salary_sar` (number, optional).

`Profile`: `{"name","email","phone","city","nationality","degree","degree_level","graduation_year","gpa","skills":[],"titles":[],"families":[],"employers":[],"languages":[],"certifications":[],"licenses":[],"years_experience":3.5,"summary","lang"}`

### Location

| Method | Path | Body / query | Response |
|---|---|---|---|
| GET | `/api/location/autocomplete` | `?q=جدة&lang=ar&session=<uuid>` | `{"suggestions":[{"id":"local:city:jeddah|google:<placeId>|osm:…","label_en":"Jeddah","label_ar":"جدة","source":"local|google|osm"}]}` — Google Places when the operator key exists, offline GCC city/district list otherwise. |
| POST | `/api/location` | `{"choice_id":"local:city:jeddah","text":"Jeddah","radius_km":25,"session":"<uuid>"}` *or* `{"text":"Al Rawdah, Jeddah"}` (free text → Nominatim) | `{"location":{Location}}`. `422 location_not_found`. Records consent `location`. |
| POST | `/api/location/geolocate` | `{"lat":21.54,"lon":39.17,"radius_km":25}` (browser geolocation) | `{"location":{Location}}` |

## 4. Search pipeline

| Method | Path | Body | Response |
|---|---|---|---|
| POST | `/api/search/start` | `{}` (optional `Idempotency-Key`) | `202 {"pipeline_id":"…","status":"queued|running","search_status":"running"}`. Requires CV + location (`409 onboarding_incomplete` otherwise). If a pipeline is already running for the user its id is returned (no duplicate). `429 quota_exceeded` when the daily pipeline-run quota is used. After the first run the scheduler re-runs discovery every `scheduler_interval_minutes` while `search_status` is `active`. |
| POST | `/api/search/pause` | `{}` | `{"search_status":"paused"}` — stops scheduled re-runs and outgoing email. |
| POST | `/api/search/resume` | `{}` | `{"search_status":"active"}` |
| GET | `/api/search/status` | | `{"search_status":"…","last_run_at":"…","pipeline":{"id","status":"queued|running|ok|partial|error","started_at","finished_at","steps":[{"agent":"location_intelligence","status":"running|ok|error|skipped","attempts":1,"stats":{},"error":null,"started_at","finished_at"}]}|null}` |

Pipeline steps in order: `location_intelligence` → `company_research` → `job_discovery` → `google_search` → `job_matching` → `recruiter_finder` → `application_writer` → `gmail_agent` (queues approvals / auto-sends within cap) → `whatsapp_agent` (digest). Each step is retried up to 3× with exponential backoff; a failing step marks the pipeline `partial` and later steps still run.

## 5. Dashboard

| Method | Path | Response |
|---|---|---|
| GET | `/api/dashboard/stats` | `{"jobs_discovered":120,"jobs_qualified":18,"applications_prepared":6,"applications_submitted":3,"interviews":1,"verified_contacts":9,"employers_nearby":40,"pending_approvals":4,"emails_sent_today":2,"email_daily_cap":20}` |
| GET | `/api/dashboard/pipeline` | `{"stages":[{"key":"discovered","count":120},{"key":"qualified","count":18},{"key":"prepared","count":6},{"key":"submitted","count":3},{"key":"interview","count":1}],"paused":2,"needs_info":1}` |
| GET | `/api/dashboard/activity` | `?limit=30&before_id=` → `{"items":[{"id":812,"kind":"jobs_discovered","params":{"new":12,"source":"ats"},"created_at":"…"}]}` |

### Activity kinds (render in AR/EN client-side)
`cv_parsed{lang,skills,titles}`, `location_set{label}`, `search_started{pipeline_id}`, `employers_found{added,source}`, `companies_researched{companies,careers_pages}`,
`jobs_discovered{new,gcc}`, `search_results{queries,jobs}`, `jobs_matched{qualified,top_score,top_title}`, `contacts_found{verified}`, `applications_prepared{count,needs_info}`,
`approval_needed{count}`, `email_sent{to,company,job_title}`, `email_failed{company,error}`, `application_submitted{company,job_title,route}`, `application_paused{company,job_title,reason}`,
`reply_received{company,class}`, `interview_detected{company}`, `whatsapp_connected{number}`, `whatsapp_sent{kind}`, `search_paused{by}`, `search_finished{status}`, `step_failed{agent}`, `quota_reached{metric}`.

## 6. Jobs & employers

| Method | Path | Body / query | Response |
|---|---|---|---|
| GET | `/api/jobs` | `?stage=qualified&min_score=50&q=python&remote=true&limit=50&offset=0&sort=score|recent` | `{"total":120,"items":[{"job":{Job},"match":{Match}}]}` (only jobs matched for this user, not dismissed). |
| GET | `/api/jobs/{job_id}` | | `{"job":{Job + "description"},"match":{Match},"company":{"id","name","website","careers_url","ats_provider","city","phone"},"contacts":[Contact…],"application":{Application}|null}` |
| POST | `/api/jobs/{job_id}/dismiss` | `{}` | `{"ok":true}` |
| POST | `/api/jobs/{job_id}/prepare` | `{"lang":"ar|en"}` (optional) | `{"application":{Application}}` — prepare now (idempotent; returns existing unless it is `needs_info` and facts changed). `409 external_only` for link-only portals. |
| GET | `/api/jobs/portal-links` | | `{"links":[{"site":"LinkedIn","url":"…"},{"site":"Bayt","url":"…"},…]}` — prebuilt searches the user opens themselves (never automated). |
| GET | `/api/employers` | `?limit=100` | `{"items":[{"id","name","website","careers_url","ats_provider","category","phone","distance_km","source":"places|osm","source_ref","researched_at"}]}` |
| POST | `/api/employers/import` | `{"radius_km":25}` | `{"source":"places|osm","found":40,"added":12,"with_website":9}` — "Import from Maps", runs location_intelligence now (counts toward `maps_calls`). |

## 7. Approvals (Gmail, approve-batch-in-one-tap)

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/api/approvals` | | `{"items":[{"id":"<outreach_id>","application_id","job":{Job},"to":"careers@salla.sa","contact":{Contact},"subject":"…","body":"…","lang":"ar","attachment":"cv.pdf","created_at"}],"daily_cap":20,"sent_today":2,"remaining":18,"gmail_connected":true}` |
| POST | `/api/approvals/approve` | `{"ids":["…","…"]}` or `{"all":true}` (optional `Idempotency-Key`) | `{"sent":3,"failed":0,"skipped_quota":1,"results":[{"id","status":"sent|failed|skipped_quota|not_pending","error":null}]}` — sends through the user's Gmail (`gmail.send`) up to the daily cap; the rest stay pending. `409 gmail_not_connected`. |
| PATCH | `/api/approvals/{id}` | `{"subject":"…","body":"…"}` | the updated item — user edits before approving. |
| POST | `/api/approvals/{id}/reject` | `{}` | `{"ok":true}` (status `cancelled`) |

## 8. Applications, interviews, contacts

| Method | Path | Body / query | Response |
|---|---|---|---|
| GET | `/api/applications` | `?status=prepared&limit&offset` | `{"total","items":[Application]}` |
| GET | `/api/applications/{id}` | | `Application` + `{"outreach":[{"id","channel","to","subject","status","sent_at","reply_class"}],"submitted_snapshot":{…}|null,"events":[{"kind","at","detail"}]}` |
| POST | `/api/applications/{id}/answers` | `{"answers":[{"id":"<answer_id>","answer":"…"}]}` | `Application` — user fills `needs_user` answers; status moves `needs_info → prepared` when none remain. Never allowed after `submitted`. |
| POST | `/api/applications/{id}/status` | `{"status":"interview|rejected|offer|withdrawn","note":"…"}` | `Application` (status history; the submitted snapshot is immutable). |
| POST | `/api/applications/{id}/submitted` | `{"confirmation":"Thanks for applying…","route":"extension|manual"}` | `Application` — mark submitted manually (e.g. after the user applied on the portal). Duplicate submissions → `409 already_submitted`. |
| GET | `/api/interviews` | | `{"items":[{"id","application_id","company_name","stage","scheduled_at","source":"gmail|manual|whatsapp","notes"}]}` |
| GET | `/api/contacts` | `?verified=true&limit&offset` | `{"total","items":[Contact]}` |
| POST | `/api/contacts/{id}/do-not-contact` | `{}` | `{"ok":true}` |

`Contact`: `{"id","company_id","company_name","name","role","email","phone","kind":"generic|recruiter|hiring_manager","verified":true,"confidence":0.9,"do_not_contact":false,"evidence":[{"source_url","source_type":"official_site|job_post|hunter|apollo|osm","snippet","verification","found_at"}]}`
Emails are never guessed from name patterns; `verified` means literally published on an official page or provider-verified.

## 9. Settings & connections

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/api/settings/permissions` | | `{"discovery":true,"contact_research":true,"prepare_applications":true,"email_mode":"off|daily_batch|auto_verified","whatsapp_notifications":true,"reply_monitoring":false,"emails_per_day":20,"emails_per_day_max":20,"blocked_companies":[]}` |
| PUT | `/api/settings/permissions` | any subset of the above | same shape. `emails_per_day` is clamped to the operator cap. `auto_verified` only sends to verified HR inboxes and only if the operator allows it (`auto_send_verified_recruiters`); otherwise behaves like `daily_batch`. `reply_monitoring:true` requires `gmail.readonly` granted (`409 scope_missing` + `{"connect_url"}`). |
| GET | `/api/gmail/status` | | `{"connected":bool,"email":"…","scopes":[…],"can_send":bool,"can_read":bool,"sent_today":2,"daily_cap":20,"connect_url":"/api/auth/google/start?want=gmail"}` |
| POST | `/api/gmail/disconnect` | `{}` | `{"ok":true}` — revokes the Google grant and deletes stored tokens. |
| GET | `/api/whatsapp/status` | | `{"configured":bool,"connected":bool,"number":"+9665…|null","optin":{"code":"WZ-7K3M9Q","link":"https://wa.me/9665…?text=…","qr_svg":"<svg…>"}|null}` |
| POST | `/api/whatsapp/optin` | `{}` | `{"code":"WZ-7K3M9Q","link":"https://wa.me/…","qr_svg":"<svg …>"}` — the QR the user scans on their phone opens a chat with the operator's business number pre-filled with the code; sending it links + verifies the number (official Cloud API, no WhatsApp-Web session). `503 feature_disabled` if operator has no WhatsApp number. |
| POST | `/api/whatsapp/disconnect` | `{}` | `{"ok":true}` |

## 10. WhatsApp webhook (Meta → backend, no auth)

| Method | Path | Notes |
|---|---|---|
| GET | `/api/webhooks/whatsapp` | `?hub.mode=subscribe&hub.verify_token=…&hub.challenge=123` → `200 text/plain "123"` when the token matches `WHATSAPP_VERIFY_TOKEN`, else `403`. |
| POST | `/api/webhooks/whatsapp` | Meta payload; `X-Hub-Signature-256` must validate against `WHATSAPP_APP_SECRET` (else `401`). Always `200 {"ok":true}` once validated. Commands (Arabic or English, case-insensitive): opt-in code `WZ-XXXXXX` / `تفعيل وظيفتي WZ-XXXXXX` → links number; `حالتي` / `status` → status summary; `أوقف` / `stop` → pauses search + all WhatsApp messages; `موافق` / `approve` → approves all pending emails (same as one tap); `ابدأ` / `start` → resumes; `مساعدة` / `help`. |

## 11. Chrome extension

All require `Authorization: Bearer <extension token>`.

| Method | Path | Body / query | Response |
|---|---|---|---|
| GET | `/api/extension/prepared` | `?url=<current tab URL>` | `{"status":"ready|needs_info|not_found|blocked_site|already_submitted","blocked_reason":null,"job":{Job}|null,"application":{Application}|null,"profile_fields":{"first_name","last_name","full_name","email","phone","phone_local","city","country","nationality","linkedin","github","portfolio","years_experience","degree","university","graduation_year","current_title","current_employer","work_authorization","min_salary_sar"},"resume":{"filename":"cv.pdf","mime":"application/pdf","download_url":"/api/extension/resume/<resume_id>"}|null}`. Matching: exact job/apply URL, then same ATS job id, then same host+path. For an unknown URL on a supported ATS (Greenhouse/Lever/Ashby/SmartRecruiters/Workable/Workday) the backend fetches the posting, creates the job, matches and prepares on the fly (`status:"ready"`). For LinkedIn/Indeed/Bayt/GulfTalent/Naukrigulf/Jadarat etc. → `status:"blocked_site"` (the extension must not fill anything). |
| GET | `/api/extension/resume/{resume_id}` | | the original CV file bytes (`Content-Disposition: attachment`), for the extension to attach to a form's file input. |
| POST | `/api/extension/answer` | `{"url":"…","questions":[{"label":"Notice period?","type":"text|select|radio|checkbox|textarea","options":["…"]}]}` | `{"answers":[{"label","answer":"…|null","needs_user":bool,"fact_ids":[…]}]}` — screening answers for fields found on the page, claim-checked against the candidate's facts (null + `needs_user` when no fact supports an answer). |
| POST | `/api/extension/sync` | `{"events":[{"type":"submitted|paused|opened|filled","url":"…","application_id":"…|null","reason":"captcha|otp|declaration|missing_info|login_required|unsupported_form","confirmation":"…","fields":{"label":"value sent"},"at":"…","idempotency_key":"<uuid>"}]}` | `{"accepted":2,"results":[{"idempotency_key","status":"ok|duplicate|ignored","application_status":"submitted|paused|…"}],"pending":{"prepared":4,"needs_info":1,"approvals":3},"search_status":"active"}` — `submitted` creates the immutable submission record (dedupe: a second submit for the same job is `duplicate`); `paused` pauses only that application. |

## 12. Privacy (PDPL)

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/api/privacy/consents` | | `{"items":[{"purpose":"cv_processing|location|gmail_send|gmail_read|whatsapp|contact_research","granted":true,"text_version":"2026-12-v1","created_at"}]}` |
| POST | `/api/privacy/consents` | `{"purpose":"contact_research","granted":false}` | the new consent row. Withdrawing `gmail_send`/`whatsapp`/`location` disables the matching feature immediately. |
| GET | `/api/privacy/export` | | `application/json` attachment with every row about the user (profile, facts, resumes text, matches, applications, documents, outreach, contacts used, consents, activity, agent runs). Tokens are never exported. |
| DELETE | `/api/privacy/me` | `{"confirm":"DELETE"}` | `{"deleted":true}` — revokes Google grants, deletes the account and all personal rows (cascade), clears the cookie. Shared employer/job records remain (not personal data). |

## 13. Admin (operator only)

Allowed when the signed-in user's email is in `ADMIN_EMAILS`, or with header `X-Admin-Token: <ADMIN_TOKEN>` (for setups without Google sign-in). Others get `403 forbidden`.

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/api/admin/config` | | `{"quotas":{"pipeline_runs":3,"emails":20,"whatsapp":5,"llm_calls":60,"maps_calls":20,"search_queries":20,"company_crawls":25},"features":{"discovery":true,…},"tunables":{"match_threshold":55,"max_prepared_per_run":10,"search_radius_km":25,"auto_send_verified_recruiters":false,"scheduler_interval_minutes":360},"keys":{…which operator keys are configured…}}` |
| PATCH | `/api/admin/config` | partial `{"quotas":{"emails":10},"features":{"google_search":false},"tunables":{"match_threshold":60}}` | same as GET |
| GET | `/api/admin/usage` | `?day=2026-12-18` | `{"day":"…","totals":{"emails":14,…},"users":[{"candidate_id","email","metrics":{…}}]}` |
| GET | `/api/admin/users` | `?limit&offset` | `{"total","items":[{"id","email","created_at","search_status","last_run_at","applications":3}]}` |
| GET | `/api/admin/agent-runs` | `?status=error&agent=&limit=50` | `{"items":[{"id","candidate_id","pipeline_id","agent","status","stats","error","attempt","started_at","finished_at"}]}` |
| POST | `/api/admin/users/{id}/pause` | `{}` | `{"search_status":"paused"}` |
