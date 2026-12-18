// Wazifati cloud – unit tests (Node, mocked chrome.* and fetch): address handling, Google OAuth URL/redirect parsing,
// error contract, sign-in by Google and by pairing code, profile sync, token revocation, prepared-application planning,
// CV attachment download, sync events, disconnect, the API contract against docs/API.md, and design/packaging rules.
import fs from 'node:fs';
import path from 'node:path';

function mockChrome() {
  const store = {};
  const granted = { origins: new Set(), permissions: new Set() };
  const calls = { identity: [], permReq: [] };
  globalThis.chrome = {
    runtime: { id: 'testextid', getURL: (p) => `chrome-extension://testextid/${p}` },
    storage: { local: {
      async get(keys) { const ks = keys == null ? Object.keys(store) : Array.isArray(keys) ? keys : [keys]; const o = {}; for (const k of ks) if (k in store) o[k] = structuredClone(store[k]); return o; },
      async set(obj) { for (const [k, v] of Object.entries(obj)) store[k] = structuredClone(v); },
      async remove(k) { for (const x of [].concat(k)) delete store[x]; },
      async clear() { for (const k of Object.keys(store)) delete store[k]; },
    } },
    permissions: {
      async contains(q) { return (q.origins || []).every((o) => granted.origins.has(o)) && (q.permissions || []).every((p) => granted.permissions.has(p)); },
      async request(q) { calls.permReq.push(q); (q.origins || []).forEach((o) => granted.origins.add(o)); (q.permissions || []).forEach((p) => granted.permissions.add(p)); return true; },
    },
    identity: {
      getRedirectURL: () => 'https://testextid.chromiumapp.org/',
      async launchWebAuthFlow({ url, interactive }) {
        calls.identity.push({ url, interactive });
        const u = new URL(url);
        if (calls.identityMode === 'deny') return `${u.searchParams.get('redirect_uri')}#error=access_denied&state=${u.searchParams.get('state')}`;
        return `${u.searchParams.get('redirect_uri')}#access_token=ya29.MOCK&token_type=Bearer&expires_in=3599&state=${u.searchParams.get('state')}`;
      },
    },
  };
  return { store, granted, calls };
}

/** Tiny fetch mock: routes[`METHOD path`] = (req) => ({status, json|body, headers}) */
function mockFetch(routes, log = []) {
  return async (url, init = {}) => {
    const u = new URL(url);
    const method = (init.method || 'GET').toUpperCase();
    const req = { url: u, method, headers: init.headers || {}, body: init.body ? JSON.parse(init.body) : undefined };
    log.push(req);
    if (u.protocol === 'chrome-extension:') {
      const r = routes['CONFIG'];
      return r ? new Response(JSON.stringify(r), { status: 200, headers: { 'content-type': 'application/json' } }) : new Response('nf', { status: 404 });
    }
    const key = `${method} ${u.pathname}`;
    const h = routes[key];
    if (!h) return new Response(JSON.stringify({ error: { code: 'not_found', message: 'nope' } }), { status: 404, headers: { 'content-type': 'application/json' } });
    if (h === 'NETWORK') throw new TypeError('Failed to fetch');
    const r = typeof h === 'function' ? await h(req) : h;
    if (r.bytes) return new Response(r.bytes, { status: r.status || 200, headers: r.headers || { 'content-type': 'application/pdf' } });
    return new Response(r.json !== undefined ? JSON.stringify(r.json) : r.body || '', { status: r.status || 200, headers: { 'content-type': 'application/json', ...(r.headers || {}) } });
  };
}

export async function runCloudUnit(test, assert, { ext, root }) {
  const env = mockChrome();
  const cloud = await import('../extension/js/cloud.js');
  const cf = await import('../extension/js/cloudfill.js');
  const { exportAll } = await import('../extension/js/storage.js');
  const BASE = 'https://wz.example.com';
  const ME = { id: 'c'.repeat(32), email: 'sara@gmail.com', display_name: 'Sara', ui_lang: 'ar', search_status: 'active', location: { city: 'Riyadh' }, onboarding: { has_cv: true, has_location: true, missing: [], can_start: true } };
  const reset = async (cfg = {}) => { await chrome.storage.local.clear(); cloud._resetConfigCache(); env.calls.identity.length = 0; env.calls.permReq.length = 0; env.calls.identityMode = ''; return cfg; };

  await test('cloud: backend address normalised (https only, localhost http, /api and trailing slash removed, no credentials)', () => {
    const n = cloud.normalizeBase;
    assert.equal(n('wazifati.example.com'), 'https://wazifati.example.com');
    assert.equal(n('https://wazifati.example.com/'), 'https://wazifati.example.com');
    assert.equal(n('https://wazifati.example.com/api'), 'https://wazifati.example.com');
    assert.equal(n('https://wazifati.example.com/sub/api/'), 'https://wazifati.example.com/sub');
    assert.equal(n('localhost:8080'), 'http://localhost:8080');
    assert.equal(n('http://127.0.0.1:8000/api'), 'http://127.0.0.1:8000');
    assert.equal(n('http://evil.example.com'), '', 'plain http refused off localhost');
    assert.equal(n('https://user:pw@x.com'), '', 'credentials in URL refused');
    assert.equal(n('javascript:alert(1)'), '');
    assert.equal(n(''), '');
    assert.equal(cloud.hostPattern('https://wz.example.com'), 'https://wz.example.com/*');
    assert.equal(cloud.hostPattern('http://127.0.0.1:8123'), 'http://127.0.0.1/*');
  });

  await test('cloud: Google OAuth URL for launchWebAuthFlow + redirect parsing (token, state check, cancel, missing token)', () => {
    const url = new URL(cloud.googleAuthUrl({ clientId: 'abc.apps.googleusercontent.com', redirectUri: 'https://testextid.chromiumapp.org/', state: 's1' }));
    assert.equal(url.origin + url.pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
    assert.equal(url.searchParams.get('response_type'), 'token');
    assert.equal(url.searchParams.get('scope'), 'openid email profile');
    assert.equal(url.searchParams.get('redirect_uri'), 'https://testextid.chromiumapp.org/');
    assert.equal(url.searchParams.get('client_id'), 'abc.apps.googleusercontent.com');
    assert.equal(cloud.parseAuthRedirect('https://testextid.chromiumapp.org/#access_token=ya29.X&state=s1', 's1'), 'ya29.X');
    assert.throws(() => cloud.parseAuthRedirect('https://testextid.chromiumapp.org/#access_token=ya29.X&state=bad', 's1'), (e) => e.code === 'auth_failed');
    assert.throws(() => cloud.parseAuthRedirect('https://testextid.chromiumapp.org/#error=access_denied'), (e) => e.code === 'auth_cancelled');
    assert.throws(() => cloud.parseAuthRedirect('https://testextid.chromiumapp.org/#state=s1', 's1'), (e) => e.code === 'auth_failed');
  });

  await test('cloud: api() follows the error contract and sends Bearer + Idempotency-Key, never cookies', async () => {
    const log = [];
    const f = mockFetch({
      'GET /api/me': (r) => (r.headers.Authorization === 'Bearer T1' ? { json: ME } : { status: 401, json: { error: { code: 'unauthorized', message: 'x' } } }),
      'POST /api/search/start': { status: 429, json: { error: { code: 'quota_exceeded', message: 'Daily limit' } } },
      'GET /api/broken': { status: 502, body: '<html>bad gateway</html>' },
      'GET /api/down': 'NETWORK',
      'POST /api/extension/sync': (r) => ({ json: { idem: r.headers['Idempotency-Key'], ct: r.headers['Content-Type'] } }),
    }, log);
    assert.equal((await cloud.api(BASE, '/api/me', { token: 'T1', fetchFn: f })).email, 'sara@gmail.com');
    await assert.rejects(cloud.api(BASE, '/api/me', { token: 'bad', fetchFn: f }), (e) => e.code === 'unauthorized' && e.status === 401);
    await assert.rejects(cloud.api(BASE, '/api/search/start', { method: 'POST', body: {}, fetchFn: f }), (e) => e.code === 'quota_exceeded' && /Daily/.test(e.message));
    await assert.rejects(cloud.api(BASE, '/api/broken', { fetchFn: f }), (e) => e.code === 'server_error');
    await assert.rejects(cloud.api(BASE, '/api/down', { fetchFn: f }), (e) => e.code === 'network');
    await assert.rejects(cloud.api(BASE, '/api/slow', { fetchFn: (u, i) => new Promise((res, rej) => i.signal.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' })))), timeoutMs: 30 }), (e) => e.code === 'timeout');
    await assert.rejects(cloud.api('', '/api/me', { fetchFn: f }), (e) => e.code === 'no_backend');
    const s = await cloud.api(BASE, '/api/extension/sync', { method: 'POST', body: { events: [] }, idempotencyKey: 'k'.repeat(100), fetchFn: f });
    assert.equal(s.idem.length, 80, 'Idempotency-Key capped at 80 chars');
    assert.equal(s.ct, 'application/json');
    assert.ok(log.every((r) => !r.headers.Cookie), 'no cookies');
  });

  await test('cloud: sign in with Google → launchWebAuthFlow → POST /api/auth/extension/token → session stored', async () => {
    await reset();
    const seen = [];
    globalThis.fetch = mockFetch({
      CONFIG: { backendUrl: '', googleClientId: '' },
      'GET /api/config': { json: { app_name: 'Wazifati AI', features: { google_login: true }, google_extension_client_id: 'ext-client.apps.googleusercontent.com' } },
      'POST /api/auth/extension/token': (r) => { seen.push(r.body); return r.body.google_access_token === 'ya29.MOCK' ? { json: { token: 'JWT-EXT', candidate: ME } } : { status: 401, json: { error: { code: 'unauthorized', message: 'bad google token' } } }; },
    });
    const who = await cloud.connectWithGoogle(BASE);
    assert.equal(who.email, 'sara@gmail.com');
    assert.equal(env.calls.identity.length, 1);
    const authUrl = new URL(env.calls.identity[0].url);
    assert.equal(authUrl.searchParams.get('client_id'), 'ext-client.apps.googleusercontent.com', 'client id from GET /api/config');
    assert.equal(env.calls.identity[0].interactive, true);
    assert.deepEqual(seen, [{ google_access_token: 'ya29.MOCK' }]);
    const st = (await chrome.storage.local.get('cloud')).cloud;
    assert.equal(st.token, 'JWT-EXT'); assert.equal(st.baseUrl, BASE); assert.equal(st.candidate.email, 'sara@gmail.com');
    assert.equal(await cloud.isConnected(), true);
    // cancelled consent screen
    await reset(); env.calls.identityMode = 'deny';
    await assert.rejects(cloud.connectWithGoogle(BASE), (e) => e.code === 'auth_cancelled');
    assert.equal(await cloud.isConnected(), false);
  });

  await test('cloud: Google client id falls back to config.json; none anywhere → clear "use a pairing code" error', async () => {
    await reset();
    globalThis.fetch = mockFetch({ CONFIG: { googleClientId: 'cfg-client' }, 'GET /api/config': { json: { google_extension_client_id: null } }, 'POST /api/auth/extension/token': { json: { token: 'J', candidate: ME } } });
    await cloud.connectWithGoogle(BASE);
    assert.equal(new URL(env.calls.identity[0].url).searchParams.get('client_id'), 'cfg-client');
    await reset();
    globalThis.fetch = mockFetch({ CONFIG: {}, 'GET /api/config': { json: { google_extension_client_id: null } } });
    await assert.rejects(cloud.connectWithGoogle(BASE), (e) => e.code === 'google_not_configured');
    assert.equal(env.calls.identity.length, 0, 'no auth window opened');
  });

  await test('cloud: pairing code → POST /api/auth/extension/exchange (normalised code; wrong/expired → not_found)', async () => {
    await reset();
    const bodies = [];
    globalThis.fetch = mockFetch({ 'POST /api/auth/extension/exchange': (r) => { bodies.push(r.body); return r.body.code === '7K3M9Q' ? { json: { token: 'JWT-PAIR', candidate: ME } } : { status: 404, json: { error: { code: 'not_found', message: 'bad code' } } }; } });
    await cloud.connectWithCode(`${BASE}/api/`, ' 7k3-m9q ');
    assert.deepEqual(bodies[0], { code: '7K3M9Q' });
    assert.equal((await chrome.storage.local.get('cloud')).cloud.token, 'JWT-PAIR');
    await assert.rejects(cloud.connectWithCode(BASE, 'ZZZZZZ'), (e) => e.code === 'not_found');
    await assert.rejects(cloud.connectWithCode(BASE, '1'), (e) => e.code === 'bad_code');
    await assert.rejects(cloud.connectWithCode('http://evil.example.com', '7K3M9Q'), (e) => e.code === 'bad_backend');
  });

  await test('cloud: profile sync maps the backend Profile and never overwrites what the user typed locally', async () => {
    await reset();
    await chrome.storage.local.set({ cloud: { baseUrl: BASE, token: 'JWT' }, profile: { name: 'سارة القحطاني', phone: '+966551111111', email: '' } });
    globalThis.fetch = mockFetch({
      'GET /api/me': { json: ME },
      'GET /api/profile': { json: { profile: { name: 'Sara Al-Qahtani', email: 'sara@gmail.com', phone: '+966559999999', city: 'Riyadh', nationality: 'Saudi', degree: 'BSc Computer Science', graduation_year: 2023, gpa: '4.6/5', skills: ['SQL', 'Power BI'], titles: ['Data Analyst'], years_experience: 1.5, summary: 'Analyst' }, facts: [], resume: null } },
    });
    const r = await cloud.syncProfile();
    const { profile } = await chrome.storage.local.get('profile');
    assert.equal(profile.name, 'سارة القحطاني', 'local name kept');
    assert.equal(profile.phone, '+966551111111', 'local phone kept');
    assert.equal(profile.email, 'sara@gmail.com', 'empty local email filled');
    assert.equal(profile.city, 'Riyadh'); assert.equal(profile.graduationYear, '2023'); assert.deepEqual(profile.skills, ['SQL', 'Power BI']);
    assert.ok(r.changed.includes('email') && !r.changed.includes('name'));
    const st = (await chrome.storage.local.get('cloud')).cloud;
    assert.ok(st.lastSync && st.candidate.email === 'sara@gmail.com' && st.searchStatus === 'active');
    // replace mode = cloud wins
    const m = cloud.mergeProfiles({ name: 'A' }, { name: 'B', city: 'Jeddah' }, 'replace');
    assert.deepEqual(m.profile, { name: 'B', city: 'Jeddah' });
  });

  await test('cloud: a revoked token (401) is forgotten; the extension keeps working locally', async () => {
    await reset();
    await chrome.storage.local.set({ cloud: { baseUrl: BASE, token: 'OLD' }, profile: { name: 'X' } });
    globalThis.fetch = mockFetch({ 'GET /api/me': { status: 401, json: { error: { code: 'unauthorized', message: 'revoked' } } } });
    await assert.rejects(cloud.syncProfile(), (e) => e.code === 'unauthorized');
    assert.equal(await cloud.isConnected(), false);
    assert.equal((await chrome.storage.local.get('profile')).profile.name, 'X');
  });

  const PREPARED = {
    status: 'ready', blocked_reason: null,
    job: { id: 'j'.repeat(32), title: 'Data Analyst', company_name: 'Tamara', url: 'https://boards.greenhouse.io/tamara/jobs/1', apply_mode: 'extension' },
    application: {
      id: 'a'.repeat(32), status: 'prepared', route: 'extension', lang: 'en',
      cover_letter: { id: 'd1', lang: 'en', title: 'Cover letter', content: 'Dear Tamara team, PREPARED COVER LETTER.', generator: 'template' },
      answers: [
        { id: 'q1', question: 'Are you legally authorised to work in Saudi Arabia?', answer: 'Yes — Saudi national', needs_user: false, fact_ids: ['f1'] },
        { id: 'q2', question: 'What is your notice period?', answer: 'Immediately', needs_user: false, fact_ids: [] },
        { id: 'q3', question: 'Do you hold a valid SCFHS licence?', answer: null, needs_user: true, fact_ids: [] },
      ],
      claim_check: { ok: true, checked: 3, unsupported: [], removed: [] },
    },
    profile_fields: { first_name: 'Sara', last_name: 'Al-Qahtani', full_name: 'Sara Al-Qahtani', email: 'sara@gmail.com', phone: '+966559999999', city: 'Riyadh', country: 'Saudi Arabia', nationality: 'Saudi', linkedin: 'https://linkedin.com/in/sara', github: null, portfolio: '', years_experience: 1.5, degree: 'BSc Computer Science', university: 'KSU', graduation_year: 2023, current_title: 'Analyst', current_employer: 'X', work_authorization: 'citizen', min_salary_sar: 9000 },
    resume: { filename: 'sara-cv.pdf', mime: 'application/pdf', download_url: '/api/extension/resume/r1' },
  };

  await test('cloud: prepared application → profile fields, cover letter, answers (needs_user skipped), statuses', () => {
    const f = cloud.mapProfileFields(PREPARED.profile_fields);
    assert.equal(f.firstName, 'Sara'); assert.equal(f.name, 'Sara Al-Qahtani'); assert.equal(f.graduationYear, '2023'); assert.equal(f.expectedSalary, '9000');
    assert.equal(f.idType, 'Saudi national'); assert.ok(!('github' in f) && !('website' in f), 'empty values dropped');
    const plan = cloud.planFromPrepared(PREPARED, { name: 'Local', phone: '1', coverLetter: 'local letter' }, [{ id: 'l1', q: 'Local Q', a: 'Local A' }]);
    assert.equal(plan.use, true); assert.equal(plan.status, 'ready');
    assert.equal(plan.profile.coverLetter, 'Dear Tamara team, PREPARED COVER LETTER.');
    assert.equal(plan.profile.phone, '+966559999999', 'prepared fields win for this page');
    assert.equal(plan.cloudAnswers, 2);
    assert.equal(plan.answers[0].id, 'cloud-q1'); assert.equal(plan.answers.at(-1).id, 'l1', 'local bank kept after the prepared answers');
    assert.deepEqual(plan.needsUser, ['Do you hold a valid SCFHS licence?']);
    assert.equal(plan.applicationId, 'a'.repeat(32));
    assert.deepEqual(cloud.planFromPrepared({ status: 'blocked_site' }), { use: false, block: true, status: 'blocked_site' });
    assert.equal(cloud.planFromPrepared({ status: 'not_found' }).use, false);
    assert.equal(cloud.planFromPrepared({ status: 'already_submitted', job: PREPARED.job }).status, 'already_submitted');
    assert.equal(cloud.planFromPrepared({ ...PREPARED, status: 'needs_info' }).use, true);
  });

  await test('cloudfill: plan for a tab – off / blocked board (no request) / ready + CV / not_found / server down → local', async () => {
    await reset();
    const P = { name: 'Local Name', email: 'l@x.com' };
    const tab = { id: 1, url: 'https://boards.greenhouse.io/tamara/jobs/1' };
    let calls = [];
    globalThis.fetch = mockFetch({
      'GET /api/extension/prepared': (r) => { calls.push(r.url.searchParams.get('url')); return { json: r.url.searchParams.get('url').includes('unknown') ? { status: 'not_found', job: null, application: null, profile_fields: {}, resume: null } : PREPARED }; },
      'GET /api/extension/resume/r1': (r) => (r.headers.Authorization === 'Bearer JWT' ? { bytes: new Uint8Array([37, 80, 68, 70, 45, 49]) } : { status: 401, json: { error: { code: 'unauthorized' } } }),
    });
    assert.equal((await cf.planFill(tab, P, [])).cloud.state, 'off', 'not connected');
    await chrome.storage.local.set({ cloud: { baseUrl: BASE, token: 'JWT' } });
    assert.equal((await cf.planFill(tab, P, [])).cloud.code, 'no_permission', 'host permission missing');
    await chrome.permissions.request({ origins: [cloud.hostPattern(BASE)] });
    const blocked = await cf.planFill({ id: 2, url: 'https://www.linkedin.com/jobs/view/1' }, P, []);
    assert.equal(blocked.cloud.state, 'off'); assert.deepEqual(calls, [], 'never asks the backend about LinkedIn');
    const ready = await cf.planFill(tab, P, []);
    assert.equal(ready.cloud.state, 'ready'); assert.equal(ready.profile.name, 'Sara Al-Qahtani'); assert.equal(ready.cloud.resume, true);
    assert.equal(ready.resume.name, 'sara-cv.pdf'); assert.equal(Buffer.from(ready.resume.b64, 'base64').toString(), '%PDF-1');
    assert.equal(calls[0], tab.url);
    const none = await cf.planFill({ id: 3, url: 'https://example.com/unknown-job' }, P, []);
    assert.equal(none.cloud.state, 'none'); assert.equal(none.profile, P);
    globalThis.fetch = mockFetch({ 'GET /api/extension/prepared': 'NETWORK' });
    const down = await cf.planFill(tab, P, []);
    assert.equal(down.cloud.state, 'error'); assert.equal(down.cloud.code, 'network'); assert.equal(down.profile, P, 'falls back to the local profile');
  });

  await test('cloudfill: smartFill never fills an already-submitted or blocked application; reports "filled" once', async () => {
    await reset();
    await chrome.storage.local.set({ cloud: { baseUrl: BASE, token: 'JWT' } });
    const events = [];
    let mode = 'already';
    globalThis.fetch = mockFetch({
      'GET /api/extension/prepared': () => ({ json: mode === 'already' ? { status: 'already_submitted', job: PREPARED.job } : mode === 'blocked' ? { status: 'blocked_site' } : { ...PREPARED, resume: null } }),
      'POST /api/extension/sync': (r) => { events.push(...r.body.events); return { json: { accepted: r.body.events.length, results: [], pending: {} } }; },
    });
    let filled = 0;
    const fakeFill = async (tab, profile, opts) => { filled++; return { ok: true, filled: 5, answersUsed: ['cloud-q1'], profileSeen: profile, opts }; };
    const tab = { id: 1, url: 'https://jobs.lever.co/acme/123/apply' };
    const r1 = await cf.smartFill(fakeFill, tab, {}, [], {});
    assert.equal(r1.alreadySubmitted, true); assert.equal(filled, 0);
    mode = 'blocked';
    assert.equal((await cf.smartFill(fakeFill, tab, {}, [], {})).blocked, true); assert.equal(filled, 0);
    mode = 'ready';
    const r3 = await cf.smartFill(fakeFill, tab, { name: 'L' }, [], { lang: 'en' });
    assert.equal(filled, 1); assert.equal(r3.cloud.state, 'ready'); assert.equal(r3.profileSeen.coverLetter, PREPARED.application.cover_letter.content);
    assert.equal(r3.opts.answers[0].a, 'Yes — Saudi national');
    await new Promise((res) => setTimeout(res, 20));
    assert.equal(events.length, 1); assert.equal(events[0].type, 'filled'); assert.equal(events[0].application_id, 'a'.repeat(32)); assert.ok(events[0].idempotency_key && events[0].at);
    await cf.reportSubmitted(tab.url, 'a'.repeat(32));
    assert.equal(events[1].type, 'submitted'); assert.notEqual(events[1].idempotency_key, events[0].idempotency_key);
  });

  await test('cloud: disconnect calls /api/auth/logout and forgets the token even when the server is down', async () => {
    await reset();
    await chrome.storage.local.set({ cloud: { baseUrl: BASE, token: 'JWT' } });
    const seen = [];
    globalThis.fetch = mockFetch({ 'POST /api/auth/logout': (r) => { seen.push([r.headers.Authorization, r.body]); return { json: { ok: true } }; } });
    await cloud.disconnect();
    assert.deepEqual(seen, [['Bearer JWT', { all_devices: false }]]);
    assert.equal(await cloud.isConnected(), false);
    await chrome.storage.local.set({ cloud: { baseUrl: BASE, token: 'JWT' } });
    globalThis.fetch = mockFetch({ 'POST /api/auth/logout': 'NETWORK' });
    await cloud.disconnect();
    assert.equal(await cloud.isConnected(), false);
  });

  await test('cloud: the session token is never put in a backup file; config.json holds no secrets', async () => {
    await reset();
    await chrome.storage.local.set({ cloud: { baseUrl: BASE, token: 'SECRET-JWT' }, profile: { name: 'A' } });
    const b = JSON.stringify(await exportAll());
    assert.ok(!b.includes('SECRET-JWT') && b.includes('"name":"A"'));
    const cfg = JSON.parse(fs.readFileSync(path.join(ext, 'config.json'), 'utf8'));
    assert.deepEqual(Object.keys(cfg).sort(), ['backendUrl', 'dashboardUrl', 'googleAuthUrl', 'googleClientId']);
    assert.ok(!/secret|password|api[_-]?key/i.test(JSON.stringify(cfg)));
  });

  await test('cloud: every endpoint the extension calls exists in docs/API.md with the same method', () => {
    const apiDoc = [path.join(root, '../../docs/API.md'), path.join(root, 'docs/API.md')].find((p) => fs.existsSync(p));
    assert.ok(apiDoc, 'docs/API.md found');
    const doc = fs.readFileSync(apiDoc, 'utf8');
    const used = [['GET', '/api/config'], ['POST', '/api/auth/extension/token'], ['POST', '/api/auth/extension/exchange'], ['POST', '/api/auth/logout'], ['GET', '/api/me'], ['GET', '/api/profile'], ['GET', '/api/extension/prepared'], ['GET', '/api/extension/resume/{resume_id}'], ['POST', '/api/extension/answer'], ['POST', '/api/extension/sync']];
    for (const [m, p] of used) assert.ok(new RegExp(`\\|\\s*${m}\\s*\\|\\s*\`${p.replace(/[{}/]/g, (c) => '\\' + c)}\``).test(doc), `${m} ${p} documented`);
    const src = fs.readFileSync(path.join(ext, 'js/cloud.js'), 'utf8');
    for (const [, p] of used) assert.ok(src.includes(p.replace('/{resume_id}', '')), `${p} used in cloud.js`);
    for (const k of ['google_access_token', 'google_extension_client_id', 'profile_fields', 'download_url', 'needs_user', 'idempotency_key', 'all_devices', 'blocked_site', 'already_submitted']) { assert.ok(doc.includes(k), `doc has ${k}`); assert.ok(src.includes(k), `cloud.js uses ${k}`); }
  });

  await test('design: IBM Plex Sans Arabic bundled (OFL), no remote fonts, logical CSS only (RTL-safe)', () => {
    const fonts = fs.readdirSync(path.join(ext, 'fonts'));
    for (const w of [400, 600, 700]) for (const s of ['arabic', 'latin']) assert.ok(fonts.includes(`plex-arabic-${s}-${w}.woff2`), `${s} ${w}`);
    assert.ok(fs.existsSync(path.join(ext, 'licenses/IBM-Plex-Sans-Arabic-OFL-1.1.txt')));
    const css = ['app.css', 'fonts.css', 'popup.css', 'options.css', 'page.css'].map((f) => fs.readFileSync(path.join(ext, 'css', f), 'utf8')).join('\n');
    assert.ok(!/https?:\/\//.test(css), 'no remote URLs in CSS');
    assert.ok(!/(margin|padding|border)-(left|right)\s*:|(^|[\s;{])(left|right)\s*:|text-align:\s*(left|right)|float:\s*(left|right)/m.test(css), 'physical left/right found in CSS');
    for (const f of ['sidepanel.html', 'popup.html', 'options.html']) { const h = fs.readFileSync(path.join(ext, f), 'utf8'); assert.match(h, /<html lang="ar" dir="rtl">/, `${f} Arabic-first`); }
  });
}
