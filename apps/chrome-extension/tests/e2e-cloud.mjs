// E2E – optional "Connect to Wazifati cloud" in the real extension against a MOCK backend that implements the
// docs/API.md contract: Options → Sign in with Google (chrome.identity.launchWebAuthFlow → mock Google → POST
// /api/auth/extension/token) → profile sync → popup "Fill this page" on an employer form uses the prepared application
// (profile fields, cover letter, claim-checked answers, CV file attached) → never submits → "I submitted it" sync event →
// not_found / already_submitted / revoked token / blocked board / server down → disconnect → pairing code.
// Also captures the popup, options and side panel in Arabic and English (store/screenshots/raw/).
import { chromium } from 'playwright';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const EXT = process.env.WAZ_EXT || path.join(root, 'extension');
const SHOTS = path.join(root, 'store/screenshots/raw');
fs.mkdirSync(SHOTS, { recursive: true });
const fx = (f) => path.join(here, 'fixtures', f);
const results = [];
const check = (name, cond, detail = '') => { results.push({ name, ok: !!cond, detail: String(detail).slice(0, 400) }); console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : '  -> ' + String(detail).slice(0, 400)}`); };

const ME = { id: 'c'.repeat(32), email: 'sara.cloud@gmail.com', display_name: 'Sara Al-Qahtani', ui_lang: 'ar', is_admin: false, is_guest: false, location: { label: 'الرياض / Riyadh', city: 'Riyadh', country: 'sa' }, search_status: 'active', last_run_at: null, gmail: { connected: true }, whatsapp: { connected: false }, onboarding: { has_cv: true, has_location: true, missing: [], can_start: true } };
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');

function mockBackend() {
  const log = { requests: [], events: [], logout: 0, tokens: new Set(['JWT-GOOGLE', 'JWT-PAIR']) };
  const json = (res, status, body) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(body)); };
  const err = (res, status, code, message) => json(res, status, { error: { code, message } });
  const srv = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    let raw = '';
    for await (const c of req) raw += c;
    const body = raw ? JSON.parse(raw) : undefined;
    const auth = (req.headers.authorization || '').replace(/^Bearer /, '');
    log.requests.push({ method: req.method, path: u.pathname, query: Object.fromEntries(u.searchParams), auth, body, cookie: req.headers.cookie || '' });
    const authed = () => { if (!log.tokens.has(auth)) { err(res, 401, 'unauthorized', 'Sign in again'); return false; } return true; };
    // fixtures (employer pages) are served from the same host
    if (req.method === 'GET' && /\.html$/.test(u.pathname)) {
      const f = fx(path.basename(u.pathname));
      if (!fs.existsSync(f)) { res.writeHead(404); res.end('nf'); return; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); fs.createReadStream(f).pipe(res); return;
    }
    if (u.pathname === '/mock-google/auth') { // stands in for accounts.google.com: consent → redirect with an access token
      const ru = u.searchParams.get('redirect_uri');
      log.googleAuth = Object.fromEntries(u.searchParams);
      res.writeHead(302, { Location: `${ru}#access_token=ya29.MOCK-GOOGLE&token_type=Bearer&expires_in=3599&state=${encodeURIComponent(u.searchParams.get('state') || '')}` });
      res.end(); return;
    }
    const key = `${req.method} ${u.pathname}`;
    if (key === 'GET /api/config') return json(res, 200, { app_name: 'Wazifati AI', version: '0.1.0', features: { google_login: true, guest_login: true, llm: false }, whatsapp_business_number: null, google_extension_client_id: 'mock-ext-client.apps.googleusercontent.com', upload_max_mb: 8 });
    if (key === 'POST /api/auth/extension/token') return body && body.google_access_token === 'ya29.MOCK-GOOGLE' ? json(res, 200, { token: 'JWT-GOOGLE', candidate: ME }) : err(res, 401, 'unauthorized', 'Google token rejected');
    if (key === 'POST /api/auth/extension/exchange') return body && body.code === '7K3M9Q' ? json(res, 200, { token: 'JWT-PAIR', candidate: ME }) : err(res, 404, 'not_found', 'Wrong or expired code');
    if (key === 'POST /api/auth/logout') { log.logout++; return json(res, 200, { ok: true }); }
    if (!authed()) return;
    if (key === 'GET /api/me') return json(res, 200, ME);
    if (key === 'GET /api/profile') return json(res, 200, { profile: { name: 'Sara Al-Qahtani', email: 'sara.cloud@gmail.com', phone: '+966559990000', city: 'Riyadh', nationality: 'Saudi', degree: 'BSc Computer Science', graduation_year: 2023, skills: ['SQL', 'Power BI', 'Python'], titles: ['Data Analyst'], years_experience: 1, summary: 'Data analyst', lang: 'en' }, facts: [], resume: { id: 'r1', filename: 'Sara-CV.pdf', lang: 'en', created_at: '2026-12-18T00:00:00+00:00', parser: 'rules' } });
    if (key === 'GET /api/extension/prepared') {
      const url = u.searchParams.get('url') || '';
      if (/linkedin\.com/.test(url)) return json(res, 200, { status: 'blocked_site', blocked_reason: 'portal', job: null, application: null, profile_fields: {}, resume: null });
      if (/job=done/.test(url)) return json(res, 200, { status: 'already_submitted', blocked_reason: null, job: { id: 'j2', title: 'Data Analyst', company_name: 'Tamara' }, application: null, profile_fields: {}, resume: null });
      if (!/cloud-apply\.html/.test(url)) return json(res, 200, { status: 'not_found', blocked_reason: null, job: null, application: null, profile_fields: {}, resume: null });
      return json(res, 200, {
        status: 'ready', blocked_reason: null,
        job: { id: 'j'.repeat(32), title: 'Data Analyst', company_name: 'Tamara', url, apply_url: url, source: 'careers_page', apply_mode: 'extension' },
        application: { id: 'a'.repeat(32), status: 'prepared', route: 'extension', lang: 'en', pause_reason: null,
          cover_letter: { id: 'd1', lang: 'en', title: 'Cover letter', content: 'Dear Tamara hiring team, I am applying for the Data Analyst role. (prepared by Wazifati cloud)', generator: 'template' },
          answers: [
            { id: 'q1', question: 'Are you legally authorised to work in Saudi Arabia?', answer: 'Yes – Saudi national', needs_user: false, fact_ids: ['f1'] },
            { id: 'q2', question: 'What is your notice period?', answer: 'Immediately available', needs_user: false, fact_ids: ['f2'] },
            { id: 'q3', question: 'Do you hold a valid SCFHS licence?', answer: null, needs_user: true, fact_ids: [] },
          ], claim_check: { ok: true, checked: 3, unsupported: [], removed: [] }, submitted_at: null, confirmation: null, created_at: '2026-12-18T00:00:00+00:00' },
        profile_fields: { first_name: 'Sara', last_name: 'Al-Qahtani', full_name: 'Sara Al-Qahtani', email: 'sara.cloud@gmail.com', phone: '+966559990000', phone_local: '0559990000', city: 'Riyadh', country: 'Saudi Arabia', nationality: 'Saudi', linkedin: 'https://linkedin.com/in/sara-qahtani', github: null, portfolio: null, years_experience: 1, degree: 'BSc Computer Science', university: 'King Saud University', graduation_year: 2023, current_title: 'Data Analyst', current_employer: null, work_authorization: 'citizen', min_salary_sar: null },
        resume: { filename: 'Sara-CV.pdf', mime: 'application/pdf', download_url: '/api/extension/resume/r1' },
      });
    }
    if (key === 'GET /api/extension/resume/r1') { res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="Sara-CV.pdf"' }); res.end(PDF); return; }
    if (key === 'POST /api/extension/sync') { log.events.push(...(body.events || [])); return json(res, 200, { accepted: body.events.length, results: body.events.map((e) => ({ idempotency_key: e.idempotency_key, status: 'ok', application_status: e.type === 'submitted' ? 'submitted' : 'prepared' })), pending: { prepared: 3, needs_info: 1, approvals: 0 }, search_status: 'active' }); }
    if (key === 'POST /api/extension/answer') return json(res, 200, { answers: (body.questions || []).map((q) => ({ label: q.label, answer: null, needs_user: true, fact_ids: [] })) });
    err(res, 404, 'not_found', 'no route');
  });
  return new Promise((resolve) => srv.listen(0, '127.0.0.1', () => resolve({ srv, log, base: `http://127.0.0.1:${srv.address().port}` })));
}

function makeTestCopy(base) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wazcloud-ext-'));
  fs.cpSync(EXT, dir, { recursive: true });
  const m = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  // stands in for the user's runtime grants (automation cannot click Chrome's permission prompt)
  m.host_permissions.push('http://127.0.0.1/*');
  m.permissions.push('identity');
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(m, null, 2));
  // operator build config: the mock backend + a mock Google consent page (same contract as accounts.google.com)
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ backendUrl: base, dashboardUrl: base, googleClientId: '', googleAuthUrl: `${base}/mock-google/auth` }, null, 2));
  return dir;
}

async function main() {
  const t0 = Date.now();
  const { srv, log, base } = await mockBackend();
  const extDir = makeTestCopy(base);
  const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'wazcloud-prof-')), {
    channel: 'chromium', headless: true, viewport: { width: 400, height: 760 }, locale: 'ar-SA',
    args: ['--no-sandbox', `--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`, '--lang=ar'],
  });
  const consoleErrors = [];
  const watch = (page, label) => {
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(`[${label}] ${m.text()}`); });
    page.on('pageerror', (e) => consoleErrors.push(`[${label}] pageerror: ${e.message}`));
  };
  await ctx.route('https://www.linkedin.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<html><body><form><input name="email"></form></body></html>' }));
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker', { timeout: 20000 });
  const extId = new URL(sw.url()).host;
  sw.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(`[sw] ${m.text()}`); });
  await new Promise((r) => setTimeout(r, 800));
  // the onboarding tab opens on install; close it
  for (const p of ctx.pages()) if (p.url().includes('onboarding.html')) await p.close();
  const url = (p) => `chrome-extension://${extId}/${p}`;
  const shot = async (page, name) => { await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(150); await page.screenshot({ path: path.join(SHOTS, `${name}.png`) }); };

  // ---- seed a local (offline) profile – the extension already works without the cloud
  const O = await ctx.newPage();
  watch(O, 'options');
  await O.setViewportSize({ width: 760, height: 900 });
  await O.goto(url('options.html'));
  await O.evaluate(() => chrome.storage.local.set({ onboardingDone: true, profile: { name: 'سارة القحطاني', firstName: 'سارة', lastName: 'القحطاني', email: '', phone: '+966551112222' }, settings: { lang: 'ar', theme: 'light', simpleMode: true } }));
  await O.reload();
  await O.waitForSelector('#opGoogle');
  check('options (AR): cloud card shows “not connected”, server prefilled from operator config', (await O.getAttribute('html', 'dir')) === 'rtl' && (await O.textContent('#opBadge')).includes('غير متصل') && (await O.inputValue('#opBase')) === base);
  await shot(O, 'ar-options');

  // ---- Sign in with Google (launchWebAuthFlow → mock Google → token exchange) + profile sync
  await O.click('#opGoogle');
  await O.waitForSelector('#opSync', { timeout: 15000 }).catch(() => {});
  const st = await O.evaluate(() => chrome.storage.local.get(['cloud', 'profile']));
  check('Google sign-in: launchWebAuthFlow used the client id from GET /api/config, token response, state', log.googleAuth && log.googleAuth.client_id === 'mock-ext-client.apps.googleusercontent.com' && log.googleAuth.response_type === 'token' && /chromiumapp\.org/.test(log.googleAuth.redirect_uri) && log.googleAuth.state.length >= 16, JSON.stringify(log.googleAuth));
  check('Google sign-in: POST /api/auth/extension/token with the Google access token → session stored', log.requests.some((r) => r.path === '/api/auth/extension/token' && r.body.google_access_token === 'ya29.MOCK-GOOGLE') && st.cloud && st.cloud.token === 'JWT-GOOGLE' && st.cloud.baseUrl === base, JSON.stringify(st.cloud));
  check('profile sync: GET /api/me + /api/profile with Bearer; fills gaps, keeps what the user typed', st.profile.name === 'سارة القحطاني' && st.profile.phone === '+966551112222' && st.profile.email === 'sara.cloud@gmail.com' && st.profile.city === 'Riyadh' && (st.profile.skills || []).includes('Power BI') && log.requests.filter((r) => ['/api/me', '/api/profile'].includes(r.path)).every((r) => r.auth === 'JWT-GOOGLE'), JSON.stringify(st.profile));
  check('options: connected state (email, sync, dashboard, disconnect) + status message', (await O.textContent('#opBadge')).includes('متصل') && (await O.textContent('#opWho')).includes('sara.cloud@gmail.com') && (await O.isVisible('#opDisconnect')) && (await O.textContent('#opStatus')).length > 5, await O.textContent('#opStatus'));
  check('no cookies are ever sent to the backend (Bearer only)', log.requests.every((r) => !r.cookie));
  await shot(O, 'ar-options-connected');
  await O.selectOption('#opLang', 'en');
  await O.waitForFunction(() => document.documentElement.dir === 'ltr');
  await O.waitForSelector('#opSync');
  check('options (EN): LTR + English copy', (await O.textContent('#opBadge')).includes('Connected') && (await O.textContent('h1')).includes('Settings'));
  await shot(O, 'en-options-connected');
  await O.selectOption('#opLang', 'ar');
  await O.waitForFunction(() => document.documentElement.dir === 'rtl');

  // ---- Popup on an employer application page: prepared application from the cloud
  const F = await ctx.newPage();
  watch(F, 'cloud-apply');
  await F.goto(`${base}/cloud-apply.html`);
  const popup = await ctx.newPage();
  watch(popup, 'popup');
  await popup.setViewportSize({ width: 340, height: 430 });
  const openPopupFor = async (pageUrl) => {
    await popup.goto(url('popup.html'));
    await popup.evaluate((u) => { const q = chrome.tabs.query.bind(chrome.tabs); chrome.tabs.query = (o) => (o && o.active ? q({ url: u }) : q(o)); }, pageUrl);
    await popup.waitForSelector('#ppFill');
  };
  await openPopupFor(`${base}/cloud-apply.html`);
  check('popup (AR): RTL, cloud chip “السحابة متصلة”, one big Fill button', (await popup.getAttribute('html', 'dir')) === 'rtl' && (await popup.textContent('#ppMode')).includes('السحابة متصلة') && (await popup.isVisible('#ppFill')));
  await shot(popup, 'ar-popup');
  await popup.click('#ppFill');
  await popup.waitForFunction(() => /\S/.test(document.querySelector('#ppStatus').textContent) && !/جارٍ|…/.test(document.querySelector('#ppStatus').textContent), null, { timeout: 15000 }).catch(() => {});
  const form = await F.evaluate(() => ({
    fn: fn.value, ln: ln.value, em: em.value, ph: ph.value, cl: cl.value, q1: q1.value, q2: q2.value, q3: q3.value, consent: consent.checked,
    file: (cv.files[0] || {}).name || '', fileType: (cv.files[0] || {}).type || '', fileSize: (cv.files[0] || {}).size || 0, cvChange: window.__cvChange || '', submitted: !!window.__submitted,
  }));
  check('prepared fill: profile fields from the cloud (first/last/email/phone)', form.fn === 'Sara' && form.ln === 'Al-Qahtani' && form.em === 'sara.cloud@gmail.com' && form.ph === '+966559990000', JSON.stringify(form));
  check('prepared fill: cloud cover letter + claim-checked answers placed', form.cl.includes('prepared by Wazifati cloud') && form.q1 === 'Yes – Saudi national' && form.q2 === 'Immediately available', JSON.stringify(form));
  check('prepared fill: “needs you” question left empty, consent box NOT ticked', form.q3 === '' && form.consent === false);
  check('prepared fill: original CV attached to the Resume/CV file input (change event fired)', form.file === 'Sara-CV.pdf' && form.fileType === 'application/pdf' && form.fileSize === PDF.length && form.cvChange === 'Sara-CV.pdf', JSON.stringify(form));
  check('NEVER submits: the form was not submitted', form.submitted === false);
  const ppMsg = await popup.textContent('#ppStatus');
  const needs = await popup.$$eval('#ppNeeds li[dir="auto"]', (l) => l.map((x) => x.textContent));
  check('popup reports what came from the cloud + lists the question that still needs the user', /طلبك المجهّز/.test(ppMsg) && ppMsg.includes('سيرتك') && needs.length === 1 && needs[0].includes('SCFHS') && (await popup.isVisible('#ppSubmitted')), ppMsg + ' ' + JSON.stringify(needs));
  check('GET /api/extension/prepared?url=<tab URL> + resume download, both with Bearer', log.requests.some((r) => r.path === '/api/extension/prepared' && r.query.url === `${base}/cloud-apply.html` && r.auth === 'JWT-GOOGLE') && log.requests.some((r) => r.path === '/api/extension/resume/r1' && r.auth === 'JWT-GOOGLE'));
  await new Promise((r) => setTimeout(r, 300));
  const filledEv = log.events.filter((e) => e.type === 'filled');
  check('POST /api/extension/sync “filled” event (application id, URL, idempotency key)', filledEv.length === 1 && filledEv[0].application_id === 'a'.repeat(32) && filledEv[0].url === `${base}/cloud-apply.html` && filledEv[0].idempotency_key && filledEv[0].at, JSON.stringify(log.events));
  await shot(popup, 'ar-popup-filled');
  await F.screenshot({ path: path.join(SHOTS, 'cloud-form-filled.png'), fullPage: true });
  await F.click('#submit'); // the USER submits
  await popup.click('#ppSubmitted');
  await popup.waitForTimeout(400);
  const subEv = log.events.filter((e) => e.type === 'submitted');
  check('user pressed Submit, then “I submitted it” → sync “submitted” (on the user’s word only)', subEv.length === 1 && subEv[0].application_id === 'a'.repeat(32) && (await popup.textContent('#ppStatus')).includes('مُقدَّم'), JSON.stringify(subEv));

  // ---- Same page again: already submitted → nothing filled
  const F2 = await ctx.newPage();
  watch(F2, 'cloud-apply-done');
  await F2.goto(`${base}/cloud-apply.html?job=done`);
  await openPopupFor(`${base}/cloud-apply.html?job=done`);
  await popup.click('#ppFill');
  await popup.waitForFunction(() => /\S/.test(document.querySelector('#ppStatus').textContent) && !/جارٍ|…/.test(document.querySelector('#ppStatus').textContent), null, { timeout: 15000 }).catch(() => {});
  check('already_submitted → nothing filled, clear message', (await F2.inputValue('#em')) === '' && (await popup.textContent('#ppStatus')).includes('سبق أن قدّمت'), await popup.textContent('#ppStatus'));

  // ---- Unknown page → local profile fill (status not_found)
  const F3 = await ctx.newPage();
  watch(F3, 'lever');
  await F3.goto(`${base}/lever.html`);
  await openPopupFor(`${base}/lever.html`);
  await popup.setViewportSize({ width: 340, height: 430 });
  await popup.click('#ppFill');
  await popup.waitForFunction(() => /\S/.test(document.querySelector('#ppStatus').textContent) && !/جارٍ|…/.test(document.querySelector('#ppStatus').textContent), null, { timeout: 15000 }).catch(() => {});
  const lv = await F3.evaluate(() => ({ name: document.querySelector('input[name="name"]').value, email: document.querySelector('input[name="email"]').value }));
  check('not_found → filled from the profile on this device (synced email), message says so', lv.name === 'سارة القحطاني' && lv.email === 'sara.cloud@gmail.com' && (await popup.textContent('#ppStatus')).includes('لا يوجد طلب مجهّز'), JSON.stringify(lv) + ' ' + (await popup.textContent('#ppStatus')));

  // ---- Blocked board: the backend is never asked, nothing is filled
  const before = log.requests.filter((r) => r.path === '/api/extension/prepared').length;
  const L = await ctx.newPage();
  await L.goto('https://www.linkedin.com/jobs/view/123');
  await popup.goto(url('popup.html'));
  // without the "tabs" permission chrome.tabs.query cannot look up a LinkedIn tab by URL; the toolbar click (activeTab) would provide it
  await popup.evaluate(() => { const q = chrome.tabs.query.bind(chrome.tabs); chrome.tabs.query = (o) => (o && o.active ? Promise.resolve([{ id: 999999, url: 'https://www.linkedin.com/jobs/view/123' }]) : q(o)); });
  await popup.waitForSelector('#ppFill');
  await popup.click('#ppFill');
  await popup.waitForTimeout(500);
  check('LinkedIn: refused locally, backend never asked, nothing filled', log.requests.filter((r) => r.path === '/api/extension/prepared').length === before && (await popup.textContent('#ppStatus')).includes('LinkedIn') && (await L.inputValue('input[name="email"]')) === '', await popup.textContent('#ppStatus'));
  await L.close();

  // ---- Side panel: cloud state on home + settings, fill from the panel, screenshots AR/EN
  const S = await ctx.newPage();
  watch(S, 'sidepanel');
  await S.goto(url('sidepanel.html'));
  await S.waitForSelector('#home:not([hidden])');
  await S.waitForFunction(() => document.querySelector('#homeMode').classList.contains('on'), null, { timeout: 5000 }).catch(() => {});
  check('side panel home (AR): “السحابة متصلة” chip', (await S.textContent('#homeMode')).includes('السحابة متصلة'));
  const F4 = await ctx.newPage();
  watch(F4, 'cloud-apply-2');
  await F4.goto(`${base}/cloud-apply.html?attempt=2`);
  await S.bringToFront();
  await S.evaluate((u) => { const q = chrome.tabs.query.bind(chrome.tabs); chrome.tabs.query = (o) => (o && o.active ? q({ url: u }) : q(o)); }, `${base}/cloud-apply.html?attempt=2`);
  await S.click('#bigFill');
  await S.waitForSelector('#cloudResult:not([hidden])', { timeout: 15000 }).catch(() => {});
  check('side panel “Fill this page” uses the prepared application too (+ CV)', (await F4.inputValue('#cl')).includes('prepared by Wazifati cloud') && (await F4.evaluate(() => (cv.files[0] || {}).name)) === 'Sara-CV.pdf' && (await S.textContent('#cloudResultText')).includes('سيرتك'), await S.textContent('#cloudResultText'));
  await shot(S, 'ar-sidepanel');
  await S.evaluate(() => { document.querySelector('#toAdvanced').click(); });
  await S.click('.tabs [data-tab="settings"]');
  await S.waitForSelector('#stCloudSync');
  check('side panel settings: Wazifati cloud card (connected)', (await S.textContent('#stCloudBadge')).includes('متصل'));
  await S.locator('#stCloudCard').scrollIntoViewIfNeeded();
  await shot(S, 'ar-sidepanel-settings');
  await S.selectOption('#stLang', 'en');
  await S.waitForFunction(() => document.documentElement.dir === 'ltr');
  await S.click('#modeToggle');
  await S.waitForSelector('#home:not([hidden])');
  check('side panel (EN): LTR, “Cloud connected”', (await S.textContent('#homeMode')).includes('Cloud connected') && (await S.textContent('#bigFill')).includes('Fill this page'));
  await shot(S, 'en-sidepanel');
  await openPopupFor(`${base}/cloud-apply.html`);
  check('popup (EN): English copy, LTR', (await popup.getAttribute('html', 'dir')) === 'ltr' && (await popup.textContent('#ppFill')).includes('Fill this page'));
  await shot(popup, 'en-popup');

  // ---- Server down → local fill, clear message; revoked token → forgotten
  const F5 = await ctx.newPage();
  await F5.goto(`${base}/lever.html?down=1`);
  await openPopupFor(`${base}/lever.html?down=1`);
  await ctx.route(`${base}/api/**`, (r) => r.abort('connectionrefused'));
  await popup.click('#ppFill');
  await popup.waitForFunction(() => /\S/.test(document.querySelector('#ppStatus').textContent) && !/Connecting|…/.test(document.querySelector('#ppStatus').textContent), null, { timeout: 20000 }).catch(() => {});
  check('backend unreachable → still fills from this device + tells the user', (await F5.inputValue('input[name="email"]')) === 'sara.cloud@gmail.com' && /unavailable/i.test(await popup.textContent('#ppStatus')), await popup.textContent('#ppStatus'));
  await ctx.unroute(`${base}/api/**`);
  log.tokens.delete('JWT-GOOGLE'); // operator revoked every session
  const F6 = await ctx.newPage();
  await F6.goto(`${base}/cloud-apply.html?revoked=1`);
  await openPopupFor(`${base}/cloud-apply.html?revoked=1`);
  await popup.click('#ppFill');
  await popup.waitForFunction(() => /\S/.test(document.querySelector('#ppStatus').textContent) && !/Connecting|…/.test(document.querySelector('#ppStatus').textContent), null, { timeout: 15000 }).catch(() => {});
  const afterRevoke = await popup.evaluate(() => chrome.storage.local.get('cloud'));
  check('revoked token (401) → local fill, token forgotten, user asked to sign in again', (await F6.inputValue('#em')) === 'sara.cloud@gmail.com' && !afterRevoke.cloud.token && /sign in again/i.test(await popup.textContent('#ppStatus')), await popup.textContent('#ppStatus'));

  // ---- Disconnect + pairing code (Options, English)
  await O.bringToFront();
  await O.reload();
  await O.waitForSelector('#opGoogle');
  await O.selectOption('#opLang', 'ar');
  await O.waitForFunction(() => document.documentElement.dir === 'rtl');
  await O.waitForSelector('#opGoogle');
  check('options after revocation: shows “not connected” again', (await O.textContent('#opBadge')).includes('غير متصل'));
  await O.click('.pair summary');
  await O.fill('#opCode', 'zzzzzz');
  await O.click('#opCodeBtn');
  await O.waitForFunction(() => /\S/.test(document.querySelector('#opStatus').textContent) && !/جارٍ/.test(document.querySelector('#opStatus').textContent), null, { timeout: 10000 }).catch(() => {});
  check('pairing code: wrong code → friendly “wrong or expired” message', (await O.textContent('#opStatus')).includes('الرمز خاطئ'), await O.textContent('#opStatus'));
  await O.fill('#opCode', '7k3m9q');
  await O.click('#opCodeBtn');
  await O.waitForSelector('#opSync', { timeout: 10000 }).catch(() => {});
  check('pairing code: POST /api/auth/extension/exchange {code:"7K3M9Q"} → connected', log.requests.some((r) => r.path === '/api/auth/extension/exchange' && r.body.code === '7K3M9Q') && (await O.evaluate(() => chrome.storage.local.get('cloud'))).cloud.token === 'JWT-PAIR');
  const logoutBefore = log.logout;
  await O.click('#opDisconnect');
  await O.waitForSelector('#opGoogle');
  const disc = await O.evaluate(() => chrome.storage.local.get(['cloud', 'profile']));
  check('disconnect: POST /api/auth/logout, token removed, local profile kept (works offline)', log.logout === logoutBefore + 1 && !disc.cloud && disc.profile.name === 'سارة القحطاني', JSON.stringify(Object.keys(disc)));
  await openPopupFor(`${base}/lever.html`);
  check('popup after disconnect: “يعمل على هذا الجهاز”', (await popup.textContent('#ppMode')).includes('يعمل على هذا الجهاز'));
  await shot(popup, 'ar-popup-offline');
  await O.selectOption('#opLang', 'en');
  await O.waitForFunction(() => document.documentElement.dir === 'ltr');
  await O.waitForSelector('#opGoogle');
  await shot(O, 'en-options');

  const unexpected = consoleErrors.filter((e) => !/ERR_CONNECTION_REFUSED|Failed to fetch|401 \(Unauthorized\)|404 \(Not Found\)/.test(e));
  check('ZERO unexpected console errors (extension pages, popup, options, fixture pages, service worker)', unexpected.length === 0, unexpected.join('\n'));
  await ctx.close();
  srv.close();
  fs.rmSync(extDir, { recursive: true, force: true });
  const passed = results.filter((r) => r.ok).length;
  fs.mkdirSync(path.join(root, 'test-output'), { recursive: true });
  fs.writeFileSync(path.join(root, 'test-output/e2e-cloud.json'), JSON.stringify({ passed, total: results.length, results, consoleErrors }, null, 2));
  console.log(`\nE2E-cloud: ${passed}/${results.length} checks passed in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.exit(passed === results.length ? 0 : 1);
}

main().catch((e) => { console.log(`FAIL  e2e-cloud crashed  -> ${e.stack || e.message}`); const passed = results.filter((r) => r.ok).length; console.log(`\nE2E-cloud: ${passed}/${results.length + 1} checks passed`); process.exit(1); });
