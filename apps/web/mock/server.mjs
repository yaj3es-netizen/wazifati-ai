// Contract mock of the Wazifati FastAPI backend, built from docs/API.md (v1). TEST-ONLY: never used by the app at runtime.
// Every session is isolated (keyed by the wz_session cookie) so Playwright tests can run in parallel.
//
//   node mock/server.mjs            (PORT=4010)
//   POST /__mock/seed {scenario, admin, fail:{"/api/dashboard/stats":1}, features:{...}}  -> {token}
//   POST /__mock/whatsapp-connect {token}   simulate the user's inbound WhatsApp opt-in message
//   GET  /__mock/log?token=                 requests seen for a session (to assert headers/contracts)
import http from "node:http";
import { randomBytes } from "node:crypto";
import { fixtures } from "./fixtures.mjs";

const PORT = Number(process.env.MOCK_PORT || process.env.PORT || 4010);
const id = () => randomBytes(16).toString("hex");
const now = () => new Date().toISOString();
const sessions = new Map();

const DEFAULT_FEATURES = {
  google_login: true, guest_login: true, gmail_send: true, gmail_readonly: false, google_places: false,
  search_provider: "searxng", whatsapp: true, hunter: false, apollo: false, llm: true, embeddings: true, osm: true, ats_apis: true,
};

function newSession({ scenario = "fresh", admin = false, fail = {}, features = {}, lang = "ar" } = {}) {
  const s = {
    token: id(), scenario, fail: { ...fail }, features: { ...DEFAULT_FEATURES, ...features }, log: [],
    me: {
      id: id(), email: admin ? "operator@example.com" : null, display_name: null, ui_lang: lang, is_admin: admin, is_guest: true,
      location: null, search_status: "idle", last_run_at: null,
      gmail: { connected: false, email: null, can_send: false, can_read: false },
      whatsapp: { connected: false, number: null },
      onboarding: { has_cv: false, has_location: false, missing: [], can_start: false },
    },
    jobs: [], contacts: [], approvals: [], activity: [], applications: {}, consents: [], employers: [], pipelineRun: null,
    questions: [], permissions: {
      discovery: true, contact_research: true, prepare_applications: true, email_mode: "daily_batch", whatsapp_notifications: true,
      reply_monitoring: false, emails_per_day: 20, emails_per_day_max: 20, blocked_companies: [],
    },
    sentToday: 0, optin: null, admin: structuredClone(fixtures.admin), actId: 1000,
  };
  if (scenario === "full" || scenario === "empty") {
    Object.assign(s.me, {
      display_name: "Sara Al-Harbi", email: admin ? "operator@example.com" : "sara@example.com", is_guest: false,
      location: { label: "جدة / Jeddah", city: "Jeddah", country: "sa", lat: 21.4858, lon: 39.1925, radius_km: 25, source: "local" },
      search_status: "active", last_run_at: new Date(Date.now() - 42 * 60000).toISOString(),
      gmail: { connected: true, email: "sara@example.com", can_send: true, can_read: false },
      onboarding: { has_cv: true, has_location: true, missing: [], can_start: true },
    });
    s.consents = [
      { purpose: "cv_processing", granted: true, text_version: "2026-12-v1", created_at: "2026-12-16T09:00:00+00:00" },
      { purpose: "location", granted: true, text_version: "2026-12-v1", created_at: "2026-12-16T09:01:00+00:00" },
      { purpose: "gmail_send", granted: true, text_version: "2026-12-v1", created_at: "2026-12-16T09:03:00+00:00" },
    ];
  }
  if (scenario === "full") {
    const f = structuredClone({ jobs: fixtures.jobs, contacts: fixtures.contacts, employers: fixtures.employers, activity: fixtures.activity, questions: fixtures.questions });
    s.jobs = f.jobs; s.contacts = f.contacts; s.employers = f.employers; s.activity = f.activity;
    s.questions = [f.questions[0]];
    s.me.onboarding.missing = ["work_authorization"];
    s.approvals = f.jobs.filter((j) => j.match.stage === "prepared").slice(0, 3).map((j, i) => ({
      id: id(), application_id: id(), job: j.job, to: f.contacts[i % f.contacts.length].email, contact: f.contacts[i % f.contacts.length],
      subject: `طلب توظيف: ${j.job.title}`, body: `السلام عليكم،\n\nأتقدّم بطلبي لوظيفة ${j.job.title} لدى ${j.job.company_name}. أرفقت سيرتي الذاتية.\n\nمع خالص التحية،\nسارة الحربي`,
      lang: "ar", attachment: "Sara-Al-Harbi-CV.pdf", created_at: new Date(Date.now() - (i + 1) * 3600000).toISOString(),
    }));
  }
  sessions.set(s.token, s);
  return s;
}

const send = (res, status, body, headers = {}) => {
  const data = body === undefined ? "" : typeof body === "string" ? body : JSON.stringify(body);
  res.writeHead(status, { "Content-Type": typeof body === "string" ? "text/plain" : "application/json; charset=utf-8", ...headers });
  res.end(data);
};
const err = (res, status, code, message = code, extra = {}) => send(res, status, { error: { code, message, ...extra } });

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks)));
  });
}
const cookieOf = (req, name = "wz_session") => (req.headers.cookie ?? "").split(/;\s*/).map((c) => c.split("=")).find(([k]) => k === name)?.[1];
const profileOf = (req) => sessions.get(cookieOf(req, "wz_mock"));
const setCookie = (token) => `wz_session=${token}; Path=/; HttpOnly; SameSite=Lax`;

function log(s, kind, params) { s.activity.unshift({ id: ++s.actId, kind, params, created_at: now() }); }
function refreshOnboarding(s) {
  const o = s.me.onboarding;
  o.missing = s.questions.map((q) => q.key);
  o.can_start = o.has_cv && o.has_location;
}
function stats(s) {
  const st = (k) => s.jobs.filter((j) => !j.match.dismissed && j.match.stage === k).length;
  const ge = (ks) => s.jobs.filter((j) => !j.match.dismissed && ks.includes(j.match.stage)).length;
  return {
    jobs_discovered: s.jobs.length ? s.jobs.length + 108 : 0,
    jobs_qualified: ge(["qualified", "prepared", "submitted", "interview"]),
    applications_prepared: st("prepared"), applications_submitted: ge(["submitted", "interview"]), interviews: st("interview"),
    verified_contacts: s.contacts.filter((c) => c.verified).length, employers_nearby: s.employers.length,
    pending_approvals: s.approvals.length, emails_sent_today: s.sentToday, email_daily_cap: s.permissions.emails_per_day,
  };
}
function appFor(s, j) {
  if (!s.applications[j.job.id] && ["prepared", "submitted", "interview"].includes(j.match.stage)) {
    s.applications[j.job.id] = fixtures.makeApplication(j, j.match.stage === "prepared" ? (j.job.id.endsWith("a2") ? "needs_info" : "prepared") : j.match.stage);
  }
  return s.applications[j.job.id] ?? null;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const p = url.pathname;
  const m = req.method;
  const raw = await readBody(req);
  let body = {};
  if (raw.length && (req.headers["content-type"] ?? "").includes("application/json")) {
    try { body = JSON.parse(raw.toString("utf8")); } catch { return err(res, 422, "validation_error", "bad json", { fields: [] }); }
  }

  // ---- test controls ----
  if (p === "/__mock/seed" && m === "POST") return send(res, 200, { token: newSession(body).token });
  if (p === "/__mock/whatsapp-connect" && m === "POST") {
    const s = sessions.get(body.token);
    if (!s) return err(res, 404, "not_found");
    s.me.whatsapp = { connected: true, number: "+966512345678" };
    s.consents.push({ purpose: "whatsapp", granted: true, text_version: "2026-12-v1", created_at: now() });
    log(s, "whatsapp_connected", { number: "+966512345678" });
    return send(res, 200, { ok: true });
  }
  if (p === "/__mock/log") return send(res, 200, { items: sessions.get(url.searchParams.get("token"))?.log ?? [] });
  if (p === "/__mock/health") return send(res, 200, { ok: true });

  if (!p.startsWith("/api/")) return err(res, 404, "not_found");
  const token = cookieOf(req) ?? (req.headers.authorization ?? "").replace(/^Bearer /, "") ?? undefined;
  const s = token ? sessions.get(token) : undefined;
  if (s) s.log.push({ method: m, path: p, search: url.search, headers: { xrw: req.headers["x-requested-with"] ?? null, idem: req.headers["idempotency-key"] ?? null, ct: req.headers["content-type"] ?? null } });

  // ---- public ----
  if (p === "/api/health") return send(res, 200, { status: "ok" });
  if (p === "/api/health/ready") return send(res, 200, { status: "ok", db: "ok", redis: "disabled", version: "0.1.0-mock" });
  if (p === "/api/config") {
    return send(res, 200, { app_name: "Wazifati AI", version: "0.1.0", features: s?.features ?? profileOf(req)?.features ?? DEFAULT_FEATURES, whatsapp_business_number: "966500000000", google_extension_client_id: null, upload_max_mb: 8 });
  }
  if (p === "/api/auth/guest" && m === "POST") {
    if (!req.headers["x-requested-with"]) return err(res, 403, "forbidden", "missing X-Requested-With");
    const ns = newSession({ lang: body.lang === "en" ? "en" : "ar", features: profileOf(req)?.features ?? {} });
    return send(res, 200, { token: ns.token, candidate: ns.me }, { "Set-Cookie": setCookie(ns.token) });
  }
  if (p === "/api/auth/google/start") {
    const want = url.searchParams.get("want") ?? "login";
    const next = url.searchParams.get("next") ?? "/";
    const st = s ?? newSession();
    // Simulated consent: go straight to the callback.
    return send(res, 302, "", { Location: `/api/auth/google/callback?code=mock&state=${st.token}.${want}.${encodeURIComponent(next)}` });
  }
  if (p === "/api/auth/google/callback") {
    const [tok, want, next] = (url.searchParams.get("state") ?? "").split(".");
    const st = sessions.get(tok);
    if (!st) return send(res, 302, "", { Location: "/?auth_error=invalid_state" });
    st.me.is_guest = false;
    st.me.email = st.me.email ?? "sara@example.com";
    if (want?.startsWith("gmail")) {
      st.me.gmail = { connected: true, email: st.me.email, can_send: true, can_read: want === "gmail_read" };
      st.consents.push({ purpose: "gmail_send", granted: true, text_version: "2026-12-v1", created_at: now() });
    }
    return send(res, 302, "", { Location: decodeURIComponent(next || "/"), "Set-Cookie": setCookie(st.token) });
  }

  // ---- authenticated ----
  if (!s) return err(res, 401, "unauthorized", "sign in required");
  if (m !== "GET" && cookieOf(req) && !req.headers["x-requested-with"]) return err(res, 403, "forbidden", "CSRF header missing");
  const failKey = `${m} ${p}`;
  for (const k of [failKey, p]) {
    if (s.fail[k] > 0) { s.fail[k]--; return err(res, 500, "internal_error", "injected failure"); }
  }

  const J = (jid) => s.jobs.find((j) => j.job.id === jid);
  let mm;

  if (p === "/api/auth/logout" && m === "POST") return send(res, 200, { ok: true }, { "Set-Cookie": "wz_session=; Path=/; Max-Age=0" });
  if (p === "/api/auth/extension/pair" && m === "POST") return send(res, 200, { code: "7K3M9Q", expires_at: new Date(Date.now() + 600000).toISOString() });
  if (p === "/api/me" && m === "GET") return send(res, 200, s.me);
  if (p === "/api/me" && m === "PATCH") {
    if (body.ui_lang) s.me.ui_lang = body.ui_lang;
    if (body.display_name) s.me.display_name = body.display_name;
    return send(res, 200, s.me);
  }

  if (p === "/api/onboarding/cv" && m === "POST") {
    const ct = req.headers["content-type"] ?? "";
    if (!ct.startsWith("multipart/form-data")) return err(res, 422, "unsupported_file");
    const text = raw.toString("latin1");
    const fname = /filename="([^"]+)"/.exec(text)?.[1] ?? "cv.pdf";
    if (!/\.(pdf|docx|txt)$/i.test(fname)) return err(res, 422, "unsupported_file", "PDF/DOCX/TXT only");
    if (raw.length > 8 * 1024 * 1024) return err(res, 413, "file_too_large");
    if (raw.length < 200) return err(res, 422, "cv_text_too_short");
    s.me.onboarding.has_cv = true;
    s.me.display_name = s.me.display_name ?? "Sara Al-Harbi";
    s.questions = [fixtures.questions[0]];
    refreshOnboarding(s);
    s.consents.push({ purpose: "cv_processing", granted: true, text_version: "2026-12-v1", created_at: now() });
    log(s, "cv_parsed", { lang: "ar", skills: 14, titles: 3 });
    return send(res, 200, { resume_id: id(), lang: "ar", parser: "rules", profile: fixtures.profile, facts_count: 31, missing: s.questions });
  }
  if (p === "/api/onboarding/state") return send(res, 200, { ...s.me.onboarding, questions: s.questions });
  if (p === "/api/onboarding/questions") return send(res, 200, { questions: s.questions });
  if (p === "/api/onboarding/answers" && m === "POST") {
    const keys = Object.keys(body.answers ?? {});
    s.questions = s.questions.filter((q) => !keys.includes(q.key));
    refreshOnboarding(s);
    for (const j of s.jobs) j.match.missing = j.match.missing.filter((k) => !keys.includes(k));
    return send(res, 200, { missing: s.me.onboarding.missing, questions: s.questions });
  }
  if (p === "/api/profile") {
    return send(res, 200, { profile: fixtures.profile, facts: [], resume: s.me.onboarding.has_cv ? { id: id(), filename: "Sara-Al-Harbi-CV.pdf", lang: "ar", created_at: "2026-12-16T09:00:00+00:00", parser: "rules" } : null });
  }
  if (p === "/api/location/autocomplete") {
    const q = (url.searchParams.get("q") ?? "").toLowerCase();
    return send(res, 200, { suggestions: fixtures.places.filter((x) => x.label_en.toLowerCase().includes(q) || x.label_ar.includes(q)).slice(0, 8) });
  }
  if (p === "/api/location" && m === "POST") {
    const pl = fixtures.places.find((x) => x.id === body.choice_id) ?? fixtures.places.find((x) => body.text && (x.label_en.toLowerCase() === String(body.text).toLowerCase() || x.label_ar === body.text));
    if (!pl) return err(res, 422, "location_not_found");
    s.me.location = { label: `${pl.label_ar} / ${pl.label_en}`, city: pl.label_en.split(",")[0], country: "sa", lat: pl.lat, lon: pl.lon, radius_km: body.radius_km ?? 25, source: "local" };
    s.me.onboarding.has_location = true;
    refreshOnboarding(s);
    log(s, "location_set", { label: s.me.location.label });
    return send(res, 200, { location: s.me.location });
  }
  if (p === "/api/location/geolocate" && m === "POST") {
    s.me.location = { label: "الروضة، جدة / Al Rawdah, Jeddah", city: "Jeddah", country: "sa", lat: body.lat, lon: body.lon, radius_km: body.radius_km ?? 25, source: "geolocation" };
    s.me.onboarding.has_location = true;
    refreshOnboarding(s);
    return send(res, 200, { location: s.me.location });
  }

  if (p === "/api/search/start" && m === "POST") {
    if (!s.me.onboarding.has_cv || !s.me.onboarding.has_location) return err(res, 409, "onboarding_incomplete");
    if (s.scenario === "quota") return err(res, 429, "quota_exceeded");
    s.me.search_status = "running";
    s.pipelineRun = { id: id(), status: "running", started_at: now(), finished_at: null, t0: Date.now() };
    log(s, "search_started", { pipeline_id: s.pipelineRun.id });
    return send(res, 202, { pipeline_id: s.pipelineRun.id, status: "running", search_status: "running" });
  }
  if (p === "/api/search/pause" && m === "POST") { s.me.search_status = "paused"; log(s, "search_paused", { by: "user" }); return send(res, 200, { search_status: "paused" }); }
  if (p === "/api/search/resume" && m === "POST") { s.me.search_status = "active"; return send(res, 200, { search_status: "active" }); }
  if (p === "/api/search/status") {
    const agents = ["location_intelligence", "company_research", "job_discovery", "google_search", "job_matching", "recruiter_finder", "application_writer", "gmail_agent", "whatsapp_agent"];
    let pipeline = null;
    if (s.pipelineRun) {
      const done = Math.floor((Date.now() - s.pipelineRun.t0) / 1500);
      if (done >= agents.length && s.me.search_status === "running") {
        s.me.search_status = "active";
        s.me.last_run_at = now();
        s.pipelineRun.status = "ok";
        s.pipelineRun.finished_at = now();
        log(s, "search_finished", { status: "ok" });
      }
      pipeline = {
        id: s.pipelineRun.id, status: s.pipelineRun.status, started_at: s.pipelineRun.started_at, finished_at: s.pipelineRun.finished_at,
        steps: agents.map((a, i) => ({ agent: a, status: i < done ? "ok" : i === done ? "running" : "queued", attempts: 1, stats: {}, error: null, started_at: i <= done ? s.pipelineRun.started_at : null, finished_at: null })),
      };
    }
    return send(res, 200, { search_status: s.me.search_status, last_run_at: s.me.last_run_at, pipeline });
  }

  if (p === "/api/dashboard/stats") return send(res, 200, stats(s));
  if (p === "/api/dashboard/pipeline") {
    const st = stats(s);
    return send(res, 200, {
      stages: [{ key: "discovered", count: st.jobs_discovered }, { key: "qualified", count: st.jobs_qualified }, { key: "prepared", count: st.applications_prepared },
        { key: "submitted", count: st.applications_submitted }, { key: "interview", count: st.interviews }],
      paused: 0, needs_info: s.jobs.length ? 1 : 0,
    });
  }
  if (p === "/api/dashboard/activity") {
    const limit = Math.min(200, Number(url.searchParams.get("limit") ?? 30));
    const before = url.searchParams.get("before_id");
    const list = before ? s.activity.filter((a) => a.id < Number(before)) : s.activity;
    return send(res, 200, { items: list.slice(0, limit) });
  }

  if (p === "/api/jobs/portal-links") return send(res, 200, { links: s.me.location ? fixtures.portalLinks : [] });
  if (p === "/api/jobs" && m === "GET") {
    let list = s.jobs.filter((j) => !j.match.dismissed);
    const stage = url.searchParams.get("stage");
    const min = Number(url.searchParams.get("min_score") ?? 0);
    const q = (url.searchParams.get("q") ?? "").toLowerCase();
    if (stage) list = list.filter((j) => j.match.stage === stage);
    if (min) list = list.filter((j) => j.match.score >= min);
    if (q) list = list.filter((j) => `${j.job.title} ${j.job.company_name}`.toLowerCase().includes(q));
    if (url.searchParams.get("remote") === "true") list = list.filter((j) => j.job.remote);
    list = [...list].sort(url.searchParams.get("sort") === "recent" ? (a, b) => b.job.discovered_at.localeCompare(a.job.discovered_at) : (a, b) => b.match.score - a.match.score);
    const limit = Math.min(200, Number(url.searchParams.get("limit") ?? 50));
    const offset = Number(url.searchParams.get("offset") ?? 0);
    return send(res, 200, { total: list.length, items: list.slice(offset, offset + limit).map(({ job, match }) => ({ job, match })) });
  }
  if ((mm = p.match(/^\/api\/jobs\/([a-f0-9]+)$/)) && m === "GET") {
    const j = J(mm[1]);
    if (!j) return err(res, 404, "not_found");
    const contacts = s.contacts.filter((c) => c.company_name === j.job.company_name);
    return send(res, 200, { job: { ...j.job, description: j.description }, match: j.match, company: j.company, contacts, application: appFor(s, j) });
  }
  if ((mm = p.match(/^\/api\/jobs\/([a-f0-9]+)\/dismiss$/)) && m === "POST") {
    const j = J(mm[1]); if (!j) return err(res, 404, "not_found");
    j.match.dismissed = true; return send(res, 200, { ok: true });
  }
  if ((mm = p.match(/^\/api\/jobs\/([a-f0-9]+)\/prepare$/)) && m === "POST") {
    const j = J(mm[1]); if (!j) return err(res, 404, "not_found");
    if (j.job.apply_mode === "external_only") return err(res, 409, "external_only");
    j.match.stage = "prepared";
    s.applications[j.job.id] = s.applications[j.job.id] ?? fixtures.makeApplication(j, "prepared");
    return send(res, 200, { application: s.applications[j.job.id] });
  }
  if (p === "/api/employers") return send(res, 200, { items: s.employers });
  if (p === "/api/employers/import" && m === "POST") {
    if (!s.me.location) return err(res, 409, "onboarding_incomplete");
    log(s, "employers_found", { added: 12, source: "osm" });
    return send(res, 200, { source: "osm", found: 40, added: 12, with_website: 9 });
  }

  if (p === "/api/approvals" && m === "GET") {
    const cap = s.permissions.emails_per_day;
    return send(res, 200, { items: s.approvals, daily_cap: cap, sent_today: s.sentToday, remaining: Math.max(0, cap - s.sentToday), gmail_connected: s.me.gmail.connected });
  }
  if (p === "/api/approvals/approve" && m === "POST") {
    if (!s.me.gmail.connected) return err(res, 409, "gmail_not_connected");
    const ids = body.all ? s.approvals.map((a) => a.id) : body.ids ?? [];
    const results = [];
    let sent = 0;
    for (const aid of ids) {
      const a = s.approvals.find((x) => x.id === aid);
      if (!a) { results.push({ id: aid, status: "not_pending", error: null }); continue; }
      s.sentToday++; sent++;
      s.approvals = s.approvals.filter((x) => x.id !== aid);
      log(s, "email_sent", { to: a.to, company: a.job.company_name, job_title: a.job.title });
      const j = J(a.job.id); if (j) j.match.stage = "submitted";
      results.push({ id: aid, status: "sent", error: null });
    }
    return send(res, 200, { sent, failed: 0, skipped_quota: 0, results });
  }
  if ((mm = p.match(/^\/api\/approvals\/([a-f0-9]+)$/)) && m === "PATCH") {
    const a = s.approvals.find((x) => x.id === mm[1]); if (!a) return err(res, 404, "not_found");
    if (body.subject !== undefined) a.subject = body.subject;
    if (body.body !== undefined) a.body = body.body;
    return send(res, 200, a);
  }
  if ((mm = p.match(/^\/api\/approvals\/([a-f0-9]+)\/reject$/)) && m === "POST") {
    s.approvals = s.approvals.filter((x) => x.id !== mm[1]); return send(res, 200, { ok: true });
  }

  if (p === "/api/applications") {
    const items = Object.values(s.applications);
    return send(res, 200, { total: items.length, items });
  }
  if ((mm = p.match(/^\/api\/applications\/([a-f0-9]+)\/(answers|status|submitted)$/)) && m === "POST") {
    const app = Object.values(s.applications).find((a) => a.id === mm[1]);
    if (!app) return err(res, 404, "not_found");
    if (mm[2] === "answers") {
      if (app.status === "submitted") return err(res, 409, "already_submitted");
      for (const a of body.answers ?? []) { const x = app.answers.find((y) => y.id === a.id); if (x) { x.answer = a.answer; x.needs_user = false; } }
      if (!app.answers.some((a) => a.needs_user) && app.status === "needs_info") app.status = "prepared";
    } else if (mm[2] === "status") {
      app.status = body.status;
      const j = J(app.job.id); if (j && body.status === "interview") j.match.stage = "interview";
    } else {
      if (app.status === "submitted") return err(res, 409, "already_submitted");
      app.status = "submitted"; app.submitted_at = now(); app.confirmation = body.confirmation ?? null;
      const j = J(app.job.id); if (j) j.match.stage = "submitted";
    }
    return send(res, 200, app);
  }
  if (p === "/api/interviews") return send(res, 200, { items: [] });
  if (p === "/api/contacts") {
    let list = s.contacts;
    if (url.searchParams.get("verified") === "true") list = list.filter((c) => c.verified);
    const limit = Number(url.searchParams.get("limit") ?? 50);
    return send(res, 200, { total: list.length, items: list.slice(0, limit) });
  }
  if ((mm = p.match(/^\/api\/contacts\/([a-f0-9]+)\/do-not-contact$/)) && m === "POST") {
    const c = s.contacts.find((x) => x.id === mm[1]); if (!c) return err(res, 404, "not_found");
    c.do_not_contact = true; return send(res, 200, { ok: true });
  }

  if (p === "/api/settings/permissions" && m === "GET") return send(res, 200, s.permissions);
  if (p === "/api/settings/permissions" && m === "PUT") {
    if (body.reply_monitoring === true && !s.me.gmail.can_read) return err(res, 409, "scope_missing", "gmail.readonly not granted", { connect_url: "/api/auth/google/start?want=gmail_read&next=/settings" });
    const next = { ...s.permissions, ...body };
    next.emails_per_day = Math.min(next.emails_per_day, next.emails_per_day_max);
    s.permissions = next;
    return send(res, 200, s.permissions);
  }
  if (p === "/api/gmail/status") return send(res, 200, { ...s.me.gmail, scopes: s.me.gmail.connected ? ["gmail.send"] : [], sent_today: s.sentToday, daily_cap: s.permissions.emails_per_day, connect_url: "/api/auth/google/start?want=gmail" });
  if (p === "/api/gmail/disconnect" && m === "POST") { s.me.gmail = { connected: false, email: null, can_send: false, can_read: false }; return send(res, 200, { ok: true }); }
  if (p === "/api/whatsapp/status") return send(res, 200, { configured: s.features.whatsapp, connected: s.me.whatsapp.connected, number: s.me.whatsapp.number, optin: s.optin });
  if (p === "/api/whatsapp/optin" && m === "POST") {
    if (!s.features.whatsapp) return err(res, 503, "feature_disabled");
    s.optin = { code: "WZ-7K3M9Q", link: "https://wa.me/966500000000?text=%D8%AA%D9%81%D8%B9%D9%8A%D9%84%20%D9%88%D8%B8%D9%8A%D9%81%D8%AA%D9%8A%20WZ-7K3M9Q", qr_svg: "<svg/>" };
    return send(res, 200, s.optin);
  }
  if (p === "/api/whatsapp/disconnect" && m === "POST") { s.me.whatsapp = { connected: false, number: null }; return send(res, 200, { ok: true }); }

  if (p === "/api/privacy/consents" && m === "GET") return send(res, 200, { items: s.consents });
  if (p === "/api/privacy/consents" && m === "POST") {
    const row = { purpose: body.purpose, granted: !!body.granted, text_version: "2026-12-v1", created_at: now() };
    s.consents.push(row); return send(res, 200, row);
  }
  if (p === "/api/privacy/export") {
    return send(res, 200, { me: s.me, jobs: s.jobs.length, consents: s.consents, activity: s.activity }, { "Content-Disposition": 'attachment; filename="wazifati-export.json"' });
  }
  if (p === "/api/privacy/me" && m === "DELETE") {
    if (body.confirm !== "DELETE") return err(res, 422, "validation_error", "confirm", { fields: ["confirm"] });
    sessions.delete(s.token);
    return send(res, 200, { deleted: true }, { "Set-Cookie": "wz_session=; Path=/; Max-Age=0" });
  }

  if (p.startsWith("/api/admin/")) {
    if (!s.me.is_admin) return err(res, 403, "forbidden");
    if (p === "/api/admin/config" && m === "GET") return send(res, 200, s.admin.config);
    if (p === "/api/admin/config" && m === "PATCH") {
      for (const sec of ["quotas", "features", "tunables"]) if (body[sec]) Object.assign(s.admin.config[sec], body[sec]);
      return send(res, 200, s.admin.config);
    }
    if (p === "/api/admin/usage") return send(res, 200, s.admin.usage);
    if (p === "/api/admin/users") return send(res, 200, { total: s.admin.users.length, items: s.admin.users });
    if (p === "/api/admin/agent-runs") return send(res, 200, { items: s.admin.runs });
    if ((mm = p.match(/^\/api\/admin\/users\/([a-f0-9]+)\/pause$/)) && m === "POST") {
      const u = s.admin.users.find((x) => x.id === mm[1]); if (u) u.search_status = "paused";
      return send(res, 200, { search_status: "paused" });
    }
  }
  return err(res, 404, "not_found", `${m} ${p}`);
});

server.listen(PORT, "127.0.0.1", () => console.log(`mock API on http://127.0.0.1:${PORT}`));
