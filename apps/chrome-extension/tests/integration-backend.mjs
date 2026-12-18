// OPTIONAL contract check: the extension's cloud client (js/cloud.js, js/cloudfill.js) against a REAL Wazifati backend.
// Not part of the release passes (it needs the backend running). Uses a guest account + pairing code, so no Google keys.
// Usage: node tests/integration-backend.mjs http://127.0.0.1:8000     (backend with ALLOW_GUEST=true; schema created)
const BASE = process.argv[2] || process.env.WAZ_BACKEND_URL;
if (!BASE) { console.log('usage: node tests/integration-backend.mjs <backend base url>'); process.exit(2); }
const store = {}; const granted = new Set();
globalThis.chrome = { runtime: { id: 'x', getURL: (p) => `chrome-extension://x/${p}` },
  storage: { local: { async get(k) { const ks = Array.isArray(k) ? k : [k]; const o = {}; for (const x of ks) if (x in store) o[x] = structuredClone(store[x]); return o; }, async set(o) { Object.assign(store, structuredClone(o)); }, async remove(k) { for (const x of [].concat(k)) delete store[x]; } } },
  permissions: { async contains(q) { return q.origins.every((o) => granted.has(o)); }, async request(q) { q.origins.forEach((o) => granted.add(o)); return true; } } };
const realFetch = globalThis.fetch;
globalThis.fetch = (u, i) => (String(u).startsWith('chrome-extension:') ? Promise.resolve(new Response('{}', { status: 404 })) : realFetch(u, i));
const ext = new URL('../extension/js/', import.meta.url).href;
const cloud = await import(ext + 'cloud.js');
const cf = await import(ext + 'cloudfill.js');
const out = [];
const ok = (n, c, d = '') => { out.push(c); console.log(`${c ? 'PASS' : 'FAIL'}  ${n}${c ? '' : '  -> ' + d}`); };
// a dashboard user (guest) creates a pairing code
const g = await (await realFetch(`${BASE}/api/auth/guest`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"lang":"ar"}' })).json();
const pair = await (await realFetch(`${BASE}/api/auth/extension/pair`, { method: 'POST', headers: { Authorization: `Bearer ${g.token}`, 'Content-Type': 'application/json' }, body: '{}' })).json();
ok('dashboard: guest + POST /api/auth/extension/pair → 6-char code', /^[0-9A-Z]{6}$/.test(pair.code), JSON.stringify(pair));
const cfg = await cloud.publicConfig(BASE);
ok('GET /api/config has google_extension_client_id key', 'google_extension_client_id' in cfg, JSON.stringify(cfg));
await assertRejects(() => cloud.connectWithCode(BASE, 'ZZZZZZ'), 'not_found', 'wrong pairing code → not_found');
const who = await cloud.connectWithCode(BASE, pair.code.toLowerCase());
ok('extension: POST /api/auth/extension/exchange → session stored', (await cloud.isConnected()) && store.cloud.token.split('.').length === 3, JSON.stringify(who).slice(0, 200));
await assertRejects(() => cloud.connectWithCode(BASE, pair.code), 'not_found', 'pairing code is single-use');
granted.add(cloud.hostPattern(BASE));
const s = await cloud.syncProfile();
ok('syncProfile: GET /api/me + /api/profile accepted with Bearer', s.me && s.me.id, JSON.stringify(s).slice(0, 300));
const prep = await cloud.prepared('https://example.com/careers/data-analyst');
ok('GET /api/extension/prepared on an unknown page → status not_found (shape ok)', prep.status === 'not_found' && 'profile_fields' in prep && 'resume' in prep, JSON.stringify(prep).slice(0, 300));
const blocked = await cloud.prepared('https://www.linkedin.com/jobs/view/1');
ok('backend also refuses LinkedIn → blocked_site', blocked.status === 'blocked_site', JSON.stringify(blocked).slice(0, 200));
const plan = await cf.planFill({ id: 1, url: 'https://example.com/careers/data-analyst' }, { name: 'L' }, []);
ok('planFill against the real backend → "none" (local fill)', plan.cloud.state === 'none', JSON.stringify(plan.cloud));
const sy = await cloud.syncEvents([{ type: 'filled', url: 'https://example.com/careers/data-analyst', application_id: null }]);
ok('POST /api/extension/sync accepted (event shape valid)', Array.isArray(sy.results) && sy.results.length === 1, JSON.stringify(sy));
const ans = await cloud.answerQuestions('https://example.com/careers/data-analyst', [{ label: 'Notice period?', type: 'text', options: [] }]);
ok('POST /api/extension/answer accepted', Array.isArray(ans.answers), JSON.stringify(ans).slice(0, 200));
await cloud.disconnect();
ok('disconnect: POST /api/auth/logout + token removed', !(await cloud.isConnected()));
console.log(`\nINTEGRATION: ${out.filter(Boolean).length}/${out.length} passed`);
process.exit(out.every(Boolean) ? 0 : 1);
async function assertRejects(fn, code, name) { try { await fn(); ok(name, false, 'no error'); } catch (e) { ok(name, e.code === code, `${e.code} ${e.message}`); } }
