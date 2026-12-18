// Wazifati AI – OPTIONAL "Connect to Wazifati cloud".
// The extension works fully offline without this. When the user connects, it talks ONLY to the backend address the
// operator configured (config.json) or the user typed in Options, using the documented contract in docs/API.md:
//   GET  /api/config                     public: features + google_extension_client_id
//   POST /api/auth/extension/token       {google_access_token}  -> {token, candidate}
//   POST /api/auth/extension/exchange    {code}                 -> {token, candidate}   (pairing code from the dashboard)
//   POST /api/auth/logout                {all_devices}
//   GET  /api/me, GET /api/profile
//   GET  /api/extension/prepared?url=    prepared application for the current tab
//   GET  /api/extension/resume/{id}      original CV bytes (attached to the form's file input)
//   POST /api/extension/answer           screening answers for open questions on the page
//   POST /api/extension/sync             {events:[...]} (filled / submitted-by-user)
// Sign-in uses chrome.identity.launchWebAuthFlow (Google OAuth, token response) and then the backend token exchange.
// The extension never submits a form; the user reviews and presses Submit. Nothing here downloads or runs code.

export const CLOUD_KEY = 'cloud';
export const DEFAULT_GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
export const GOOGLE_SCOPES = 'openid email profile';
const TIMEOUT_MS = 15000;
const MAX_RESUME_BYTES = 8 * 1024 * 1024;

export class CloudError extends Error {
  constructor(code, message, status = 0, extra = {}) { super(message || code); this.code = code; this.status = status; Object.assign(this, extra); }
}

// ---------------- configuration ----------------
let cfgPromise = null;
/** Operator defaults shipped in config.json (written by tools/build.mjs from config/extension.config.json). */
export function loadConfig(fetchFn = globalThis.fetch) {
  if (!cfgPromise) {
    const url = globalThis.chrome?.runtime?.getURL ? chrome.runtime.getURL('config.json') : 'config.json';
    cfgPromise = Promise.resolve()
      .then(() => fetchFn(url))
      .then((r) => (r && r.ok ? r.json() : {}))
      .catch(() => ({}))
      .then((c) => ({ backendUrl: '', googleClientId: '', googleAuthUrl: DEFAULT_GOOGLE_AUTH_URL, dashboardUrl: '', ...(c || {}) }));
  }
  return cfgPromise;
}
export function _resetConfigCache() { cfgPromise = null; }

const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])$/i;

/** Clean a backend address: https only (http allowed for localhost dev), no path, no trailing slash, no /api suffix. */
export function normalizeBase(input) {
  let s = String(input || '').trim();
  if (!s) return '';
  if (!/^[a-z]+:\/\//i.test(s)) s = (LOCAL_HOST.test(s.split(/[/:]/)[0]) ? 'http://' : 'https://') + s;
  let u;
  try { u = new URL(s); } catch (_) { return ''; }
  if (u.username || u.password) return '';
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && LOCAL_HOST.test(u.hostname))) return '';
  let p = u.pathname.replace(/\/+$/, '');
  if (/\/api$/i.test(p)) p = p.slice(0, -4);
  return `${u.protocol}//${u.host}${p}`;
}

/** Match pattern for chrome.permissions (the backend origin only). */
export function hostPattern(base) {
  try { const u = new URL(base); return `${u.protocol}//${u.hostname}/*`; } catch (_) { return ''; }
}

export async function getCloud() {
  const st = await chrome.storage.local.get([CLOUD_KEY, 'settings']);
  return { ...(st[CLOUD_KEY] || {}), _settings: st.settings || {} };
}

/** Backend base: the user's override in Options, else the operator default from config.json. */
export async function getBaseUrl() {
  const { _settings } = await getCloud();
  const cfg = await loadConfig();
  return normalizeBase(_settings.cloudBaseUrl || cfg.backendUrl || '');
}

export async function isConnected() {
  const c = await getCloud();
  return !!(c.token && c.baseUrl);
}

async function setCloud(patch) {
  const { [CLOUD_KEY]: cur = {} } = await chrome.storage.local.get(CLOUD_KEY);
  const next = patch === null ? null : { ...cur, ...patch };
  if (next === null) await chrome.storage.local.remove(CLOUD_KEY); else await chrome.storage.local.set({ [CLOUD_KEY]: next });
  return next;
}

// ---------------- permissions (requested at runtime, from a click) ----------------
/** Must be called directly inside a click handler (no await before it) so Chrome can show its prompt. */
export function requestCloudPermissions(base, { identity = true } = {}) {
  const origins = [hostPattern(base)].filter(Boolean);
  const req = { origins };
  if (identity) req.permissions = ['identity'];
  return chrome.permissions.request(req);
}

export async function hasHostPermission(base) {
  const p = hostPattern(base);
  if (!p) return false;
  try { return await chrome.permissions.contains({ origins: [p] }); } catch (_) { return false; }
}

// ---------------- HTTP ----------------
function withTimeout(ms) {
  const c = new AbortController();
  const id = setTimeout(() => c.abort(), ms);
  return { signal: c.signal, done: () => clearTimeout(id) };
}

/** Call the backend. Errors follow API.md: {"error":{"code","message"}} → CloudError(code). */
export async function api(base, path, { method = 'GET', body, token, idempotencyKey, raw = false, fetchFn = globalThis.fetch, timeoutMs = TIMEOUT_MS } = {}) {
  if (!base) throw new CloudError('no_backend', 'No Wazifati cloud address is set.');
  const headers = { Accept: raw ? '*/*' : 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  if (idempotencyKey) headers['Idempotency-Key'] = String(idempotencyKey).slice(0, 80);
  const t = withTimeout(timeoutMs);
  let res;
  try {
    res = await fetchFn(`${base}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: t.signal, credentials: 'omit', cache: 'no-store' });
  } catch (e) {
    throw new CloudError(e && e.name === 'AbortError' ? 'timeout' : 'network', e && e.message);
  } finally { t.done(); }
  if (!res.ok) {
    let err = {};
    try { err = (await res.json()).error || {}; } catch (_) { /* not JSON */ }
    const code = err.code || (res.status === 401 ? 'unauthorized' : res.status === 404 ? 'not_found' : res.status === 429 ? 'quota_exceeded' : res.status >= 500 ? 'server_error' : 'http_error');
    throw new CloudError(code, err.message || `HTTP ${res.status}`, res.status);
  }
  if (raw) return res;
  if (res.status === 204) return {};
  try { return await res.json(); } catch (_) { throw new CloudError('bad_response', 'The server did not answer with JSON.', res.status); }
}

export const publicConfig = (base, o = {}) => api(base, '/api/config', o);

// ---------------- sign-in ----------------
export function googleAuthUrl({ clientId, redirectUri, authUrl = DEFAULT_GOOGLE_AUTH_URL, state = '', hint = '' }) {
  const u = new URL(authUrl);
  u.searchParams.set('client_id', clientId);
  u.searchParams.set('response_type', 'token');
  u.searchParams.set('redirect_uri', redirectUri);
  u.searchParams.set('scope', GOOGLE_SCOPES);
  u.searchParams.set('prompt', 'select_account');
  u.searchParams.set('include_granted_scopes', 'true');
  if (state) u.searchParams.set('state', state);
  if (hint) u.searchParams.set('login_hint', hint);
  return u.toString();
}

/** Parse the redirect that launchWebAuthFlow returns (token in the #fragment, or ?error=). */
export function parseAuthRedirect(url, expectedState = '') {
  let u;
  try { u = new URL(url); } catch (_) { throw new CloudError('auth_failed', 'Bad redirect'); }
  const frag = new URLSearchParams((u.hash || '').replace(/^#/, ''));
  const q = u.searchParams;
  const error = frag.get('error') || q.get('error');
  if (error) throw new CloudError(error === 'access_denied' ? 'auth_cancelled' : 'auth_failed', error);
  if (expectedState && (frag.get('state') || q.get('state')) !== expectedState) throw new CloudError('auth_failed', 'State mismatch');
  const token = frag.get('access_token') || q.get('access_token');
  if (!token) throw new CloudError('auth_failed', 'No access token in the redirect');
  return token;
}

function randomState() {
  const a = new Uint8Array(12);
  crypto.getRandomValues(a);
  return [...a].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function storeSession(base, out) {
  if (!out || !out.token) throw new CloudError('bad_response', 'The server did not return a session.');
  const c = out.candidate || {};
  await setCloud({ baseUrl: base, token: out.token, candidate: { id: c.id || '', email: c.email || '', display_name: c.display_name || '', ui_lang: c.ui_lang || '' }, connectedAt: new Date().toISOString(), lastError: '' });
  return out.candidate || {};
}

/**
 * Sign in with Google: launchWebAuthFlow (Google OAuth, implicit token) → POST /api/auth/extension/token.
 * Permissions must already be granted (requestCloudPermissions from the click).
 */
export async function connectWithGoogle(baseInput, { interactive = true } = {}) {
  const base = normalizeBase(baseInput);
  if (!base) throw new CloudError('bad_backend', 'Enter a valid https:// address.');
  if (!chrome.identity || !chrome.identity.launchWebAuthFlow) throw new CloudError('no_identity', 'Sign-in permission was not granted.');
  const cfg = await loadConfig();
  let clientId = '';
  try { clientId = (await publicConfig(base)).google_extension_client_id || ''; } catch (e) { if (e.code === 'network' || e.code === 'timeout') throw e; }
  clientId = clientId || cfg.googleClientId || '';
  if (!clientId) throw new CloudError('google_not_configured', 'Google sign-in is not set up on this server. Use the pairing code from the dashboard.');
  const state = randomState();
  const url = googleAuthUrl({ clientId, redirectUri: chrome.identity.getRedirectURL(), authUrl: cfg.googleAuthUrl || DEFAULT_GOOGLE_AUTH_URL, state });
  let redirect;
  try { redirect = await chrome.identity.launchWebAuthFlow({ url, interactive }); } catch (e) { throw new CloudError('auth_cancelled', e && e.message); }
  const googleToken = parseAuthRedirect(redirect, state);
  const out = await api(base, '/api/auth/extension/token', { method: 'POST', body: { google_access_token: googleToken } });
  return storeSession(base, out);
}

/** Pairing code shown on the dashboard (works without Google keys on the server). */
export async function connectWithCode(baseInput, code) {
  const base = normalizeBase(baseInput);
  if (!base) throw new CloudError('bad_backend', 'Enter a valid https:// address.');
  const c = String(code || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
  if (c.length !== 6) throw new CloudError('bad_code', 'Enter the 6-character code shown on the dashboard.');
  const out = await api(base, '/api/auth/extension/exchange', { method: 'POST', body: { code: c } });
  return storeSession(base, out);
}

async function session() {
  const c = await getCloud();
  if (!c.token || !c.baseUrl) throw new CloudError('not_connected', 'Not connected to Wazifati cloud.');
  return c;
}

/** Authenticated call; a 401 means the token was revoked → forget it (the user reconnects). */
export async function authed(path, opts = {}) {
  const c = await session();
  try { return await api(c.baseUrl, path, { ...opts, token: c.token }); }
  catch (e) {
    if (e.code === 'unauthorized') await setCloud({ token: '', lastError: 'unauthorized' });
    throw e;
  }
}

export async function disconnect({ allDevices = false } = {}) {
  const c = await getCloud();
  if (c.token && c.baseUrl) { try { await api(c.baseUrl, '/api/auth/logout', { method: 'POST', body: { all_devices: !!allDevices }, token: c.token, timeoutMs: 6000 }); } catch (_) { /* local sign-out still happens */ } }
  await setCloud(null);
  return true;
}

// ---------------- profile sync ----------------
const splitName = (n) => { const p = String(n || '').trim().split(/\s+/).filter(Boolean); return { firstName: p[0] || '', lastName: p.slice(1).join(' ') }; };

/** Map the backend Profile (+ Me) to the extension's local profile keys. */
export function mapCloudProfile(profile = {}, me = {}) {
  const p = profile || {};
  const out = {
    name: p.name || me.display_name || '', email: p.email || me.email || '', phone: p.phone || '', city: p.city || me.location?.city || '',
    nationality: p.nationality || '', degree: p.degree || '', graduationYear: p.graduation_year ? String(p.graduation_year) : '', gpa: p.gpa ? String(p.gpa) : '',
    summary: p.summary || '',
  };
  if (Array.isArray(p.skills) && p.skills.length) out.skills = p.skills.slice(0, 60);
  if (Array.isArray(p.titles) && p.titles.length) out.titles = p.titles.slice(0, 20);
  if (Array.isArray(p.languages) && p.languages.length) out.languages = p.languages.slice(0, 10);
  if (typeof p.years_experience === 'number') out.experienceYears = p.years_experience;
  Object.assign(out, splitName(out.name));
  for (const k of Object.keys(out)) if (out[k] === '' || out[k] === undefined) delete out[k];
  return out;
}

/** Merge: the cloud fills gaps; anything the user typed locally wins (mode 'fill'), or the cloud wins (mode 'replace'). */
export function mergeProfiles(local = {}, cloud = {}, mode = 'fill') {
  const out = { ...local };
  const changed = [];
  for (const [k, v] of Object.entries(cloud)) {
    const empty = out[k] === undefined || out[k] === '' || (Array.isArray(out[k]) && !out[k].length);
    if ((mode === 'replace' || empty) && JSON.stringify(out[k]) !== JSON.stringify(v)) { out[k] = v; changed.push(k); }
  }
  return { profile: out, changed };
}

export async function syncProfile({ mode = 'fill' } = {}) {
  const me = await authed('/api/me');
  let prof = {};
  try { prof = (await authed('/api/profile')).profile || {}; } catch (e) { if (e.code !== 'not_found') throw e; }
  const { profile: local = {} } = await chrome.storage.local.get('profile');
  const { profile, changed } = mergeProfiles(local, mapCloudProfile(prof, me), mode);
  if (changed.length) await chrome.storage.local.set({ profile });
  await setCloud({ lastSync: new Date().toISOString(), candidate: { id: me.id || '', email: me.email || '', display_name: me.display_name || '', ui_lang: me.ui_lang || '' }, onboarding: me.onboarding || null, searchStatus: me.search_status || '', lastError: '' });
  return { changed, me, profile };
}

// ---------------- prepared applications ----------------
export const prepared = (url) => authed(`/api/extension/prepared?url=${encodeURIComponent(url)}`);

const WORK_AUTH = { citizen: 'Saudi national', gcc_national: 'GCC national', iqama_transferable: 'Resident (transferable Iqama)', needs_sponsorship: 'Needs visa sponsorship' };

/** profile_fields (backend) → local profile keys used by the autofill engine. */
export function mapProfileFields(f = {}) {
  const m = {
    firstName: f.first_name, lastName: f.last_name, name: f.full_name, email: f.email, phone: f.phone, city: f.city, country: f.country,
    nationality: f.nationality, linkedin: f.linkedin, github: f.github, website: f.portfolio, degree: f.degree, university: f.university,
    graduationYear: f.graduation_year ? String(f.graduation_year) : '', expectedSalary: f.min_salary_sar ? String(f.min_salary_sar) : '',
    currentTitle: f.current_title, currentEmployer: f.current_employer, experienceYears: f.years_experience,
    idType: WORK_AUTH[f.work_authorization] || f.work_authorization,
  };
  if (!m.name && (m.firstName || m.lastName)) m.name = [m.firstName, m.lastName].filter(Boolean).join(' ');
  const out = {};
  for (const [k, v] of Object.entries(m)) if (v !== undefined && v !== null && v !== '') out[k] = v;
  return out;
}

/** Prepared answers → answer-bank entries (prepended, so they win over the local bank for this page only). */
export function answersFromApplication(app) {
  return ((app && app.answers) || [])
    .filter((a) => a && a.question && a.answer && !a.needs_user)
    .map((a) => ({ id: `cloud-${a.id || a.question.slice(0, 20)}`, q: String(a.question), a: String(a.answer), lang: /[\u0600-\u06FF]/.test(a.question) ? 'ar' : 'en', uses: 0, cloud: true }));
}

/** What the fill should use for this tab, given the backend answer. */
export function planFromPrepared(res, localProfile = {}, localAnswers = []) {
  const st = (res && res.status) || 'not_found';
  if (st === 'blocked_site') return { use: false, block: true, status: st };
  if (st === 'already_submitted') return { use: false, status: st, job: res.job || null, application: res.application || null };
  if (st !== 'ready' && st !== 'needs_info') return { use: false, status: st };
  const app = res.application || null;
  const profile = { ...localProfile, ...mapProfileFields(res.profile_fields || {}) };
  if (app && app.cover_letter && app.cover_letter.content) profile.coverLetter = app.cover_letter.content;
  const cloudAnswers = answersFromApplication(app);
  const needsUser = ((app && app.answers) || []).filter((a) => a && (a.needs_user || !a.answer)).map((a) => a.question);
  return {
    use: true, status: st, profile, answers: [...cloudAnswers, ...localAnswers], cloudAnswers: cloudAnswers.length, needsUser,
    applicationId: app ? app.id : null, job: res.job || null, resume: res.resume || null,
  };
}

function toBase64(buf) {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Download the original CV for the form's file input (≤ 8 MB). Returns {name, mime, b64} or null. */
export async function fetchResume(resume) {
  if (!resume || !resume.download_url) return null;
  const c = await session();
  const path = /^https?:/i.test(resume.download_url) ? null : resume.download_url;
  if (!path) { // absolute URL: only allowed on the same backend origin
    if (new URL(resume.download_url).origin !== new URL(c.baseUrl).origin) return null;
  }
  const res = await api(c.baseUrl, path || new URL(resume.download_url).pathname, { token: c.token, raw: true, timeoutMs: 20000 });
  const buf = await res.arrayBuffer();
  if (!buf.byteLength || buf.byteLength > MAX_RESUME_BYTES) return null;
  return { name: resume.filename || 'cv.pdf', mime: resume.mime || res.headers.get('content-type') || 'application/octet-stream', b64: toBase64(buf) };
}

export const answerQuestions = (url, questions) => authed('/api/extension/answer', { method: 'POST', body: { url, questions } });

function uuid() { return crypto.randomUUID ? crypto.randomUUID() : randomState() + randomState(); }

/** Report what happened on a page (filled / submitted by the user). Each event carries its own idempotency key. */
export async function syncEvents(events) {
  const evs = events.map((e) => ({ at: new Date().toISOString(), idempotency_key: uuid(), ...e }));
  return authed('/api/extension/sync', { method: 'POST', body: { events: evs }, idempotencyKey: evs[0]?.idempotency_key });
}
