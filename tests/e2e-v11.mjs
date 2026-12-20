// v1.1 end-to-end (adapted to v2.0): fresh install in an ARABIC browser (Arabic-first), one-click first run → home → find jobs → apply kit →
// tracker (5-day reminder) → answers bank → free-AI rotation (mocked Gemini 429 → Groq) incl. AI drafts on a page →
// "auto-fill each step" (SPA watcher + background re-fill on navigation) → answer capture → daily nudge → zero console errors.
// Also writes screenshots of simple mode (AR + EN) to store/screenshots/raw/.
import { chromium } from 'playwright';
import { shiftDates, routeLocal } from './lib.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const EXT = process.env.WAZIFATI_EXT || path.join(root, 'extension');
const SHOTS = path.join(root, 'store/screenshots/raw');
const fx = (f) => path.join(here, 'fixtures', f);
const results = [];
const check = (name, cond, detail = '') => { results.push({ name, ok: !!cond, detail: String(detail).slice(0, 400) }); console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : '  -> ' + String(detail).slice(0, 400)}`); };
const AI_HOSTS = ['https://generativelanguage.googleapis.com/*', 'https://api.groq.com/*'];

function makeTestCopy() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wazifati11-ext-'));
  fs.cpSync(EXT, dir, { recursive: true });
  const m = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  // stands in for the user's runtime grants (automation cannot click Chrome permission prompts)
  m.host_permissions.push('http://127.0.0.1/*', ...AI_HOSTS);
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(m, null, 2));
  return dir;
}

function serveFixtures() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const f = fx(path.basename(decodeURIComponent(req.url.split('?')[0].split('#')[0])) || 'wizard.html');
      if (!fs.existsSync(f)) { res.writeHead(404); res.end('nf'); return; }
      res.writeHead(200, { 'Content-Type': f.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream' });
      fs.createReadStream(f).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

async function main() {
  const extDir = makeTestCopy();
  const srv = await serveFixtures();
  const base = `http://127.0.0.1:${srv.address().port}`;
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wazifati11-prof-'));
  let proxy;
  const pv = process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY;
  if (pv) { const u = new URL(pv); proxy = { server: `${u.protocol}//${u.host}`, username: decodeURIComponent(u.username), password: decodeURIComponent(u.password), bypass: '127.0.0.1,localhost' }; }
  const ctx = await chromium.launchPersistentContext(profileDir, {
    channel: 'chromium', headless: true, proxy, viewport: { width: 420, height: 860 }, locale: 'ar-SA',
    args: ['--no-sandbox', `--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`, '--lang=ar'],
  });
  const consoleErrors = [];
  const watch = (page, label) => {
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(`[${label}] ${m.text()} @ ${m.location()?.url || ''}`); });
    page.on('pageerror', (e) => consoleErrors.push(`[${label}] pageerror: ${e.message}`));
  };
  await routeLocal(ctx); // v2.2.1 local sources: empty pages, never the internet
  for (const pat of ['https://www.linkedin.com/**', 'https://*.indeed.com/**', 'https://www.bayt.com/**', 'https://www.google.com/**', 'https://mail.google.com/**', 'https://wa.me/**', 'https://aistudio.google.com/**', 'https://console.groq.com/**']) await ctx.route(pat, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<html><body>stub</body></html>' }));
  // recorded job APIs (same as the v1.0 E2E)
  const api = (f) => fs.readFileSync(path.join(here, 'fixtures/api', f), 'utf8');
  const starter = JSON.parse(fs.readFileSync(path.join(EXT, 'data/boards.json'), 'utf8')).boards.map((b) => b.token.toLowerCase());
  const known = (tok) => starter.includes(tok.toLowerCase());
  // v2.2 shows the last 15 days only: the recorded Tamara board is re-dated to "posted 1–9 days ago"
  const recentGh = () => { const d = JSON.parse(api('greenhouse-sample.json')); d.jobs.forEach((j, i) => { j.first_published = j.updated_at = new Date(Date.now() - (1 + (i % 9)) * 864e5).toISOString(); }); return JSON.stringify(d); };
  await ctx.route('https://boards-api.greenhouse.io/**', (r) => { const tok = r.request().url().split('/boards/')[1].split('/')[0]; r.fulfill(known(tok) ? { status: 200, contentType: 'application/json', body: tok === 'tamara' ? recentGh() : '{"jobs":[]}' } : { status: 404, body: '' }); });
  await ctx.route('https://api.lever.co/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await ctx.route('https://api.smartrecruiters.com/**', (r) => { const u = r.request().url(); r.fulfill({ status: 200, contentType: 'application/json', body: u.includes('/DeliveryHero/') && u.includes('country=sa') ? shiftDates(api('smartrecruiters-deliveryhero-sa.json')) : '{"content":[],"totalFound":0}' }); });
  // v2.2 sources this suite does not assert on: answered empty so no test talks to the internet
  await ctx.route('https://*.myworkdayjobs.com/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"total":0,"jobPostings":[]}' }));
  await ctx.route('https://api.ashbyhq.com/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"jobs":[]}' }));
  await ctx.route('https://apply.workable.com/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"jobs":[]}' }));
  await ctx.route('https://*.recruitee.com/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"offers":[]}' }));
  for (const host of ['https://remotive.com/**', 'https://himalayas.app/**', 'https://jobicy.com/**', 'https://remoteok.com/**', 'https://www.workingnomads.com/**']) await ctx.route(host, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  // mocked free-AI providers: Gemini is rate-limited (429), Groq answers → automatic fallback
  const aiCalls = [];
  await ctx.route('https://generativelanguage.googleapis.com/**', (r) => { aiCalls.push('gemini'); r.fulfill({ status: 429, headers: { 'retry-after': '120', 'access-control-allow-origin': '*' }, contentType: 'application/json', body: '{"error":{"code":429}}' }); });
  await ctx.route('https://api.groq.com/**', (r) => {
    aiCalls.push('groq');
    const body = JSON.parse(r.request().postData() || '{}');
    const ar = /Modern Standard Arabic/.test(JSON.stringify(body.messages || []));
    const text = (body.messages || []).some((m) => /single word: OK/.test(m.content)) ? 'OK' : ar ? 'مسودة: أرغب في هذه الوظيفة لأنها تناسب تخصصي.' : 'DRAFT: I am motivated and my skills fit this role.';
    r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ choices: [{ message: { content: text } }] }) });
  });

  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker', { timeout: 20000 });
  const extId = new URL(sw.url()).host;
  sw.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(`[sw] ${m.text()}`); });
  await new Promise((r) => setTimeout(r, 1200));

  const P = await ctx.newPage();
  watch(P, 'sidepanel');
  await P.goto(`chrome-extension://${extId}/sidepanel.html`);
  await P.evaluate(() => { window.__opened = []; chrome.tabs.create = async (o) => { window.__opened.push(o.url); return { id: -1 }; }; });
  const lastOpened = () => P.evaluate(() => window.__opened[window.__opened.length - 1]);
  const store = (k) => P.evaluate((key) => chrome.storage.local.get(key).then((x) => x[key]), k);
  const shot = (name) => P.screenshot({ path: path.join(SHOTS, `v11-${name}.png`), fullPage: false });

  // ---- First run (Arabic-first: Arabic browser → Arabic UI automatically): one CV, one location, one click
  await P.waitForSelector('#wizard [data-step="1"]:not([hidden])', { timeout: 10000 });
  check('Arabic browser → Arabic UI + RTL by default', (await P.getAttribute('html', 'dir')) === 'rtl' && (await P.textContent('#wzGo')).includes('البحث عن وظائف'));
  check('first run: nav and header hidden (no jargon on first run)', (await P.isHidden('.tabs')) && (await P.isHidden('.topbar')));
  await shot('ar-wizard-1');
  await P.setInputFiles('#wzCv', fx('cv-ar.docx'));
  await P.waitForFunction(() => document.querySelector('#wzCvStatus').classList.contains('ok') || document.querySelector('#wzCvStatus').classList.contains('err'), null, { timeout: 30000 });
  check('first run: Arabic CV read on choose, location pre-selected from the CV (جدة)', (await P.$eval('#wzCvStatus', (e) => e.classList.contains('ok'))) && (await P.inputValue('#wzLoc')) === 'jeddah', await P.inputValue('#wzLoc'));
  await P.selectOption('#wzLoc', 'riyadh');
  await shot('ar-wizard-2');
  await P.click('#wzGo');
  await P.waitForSelector('#tab-jobs:not([hidden])', { timeout: 90000 }).catch(() => {});
  await P.waitForSelector('#tour:not([hidden])', { timeout: 4000 }).then(() => P.click('#tourSkip')).catch(() => {});
  const kws = await store('keywords');
  check('one click: keywords from the CV (AR + EN, active)', kws.length >= 6 && kws.some((k) => k.term === 'محاسب' && k.on) && kws.some((k) => /accountant/i.test(k.term) && k.on), kws.map((k) => k.term).join(','));
  const prof = await store('profile');
  check('one click: profile saved from the CV + onboarding finished', prof.name === 'محمد عبدالله العتيبي' && prof.phone === '+966501234567' && (await store('onboardingDone')) === true, JSON.stringify({ c: prof.city, n: prof.name }));
  check('one click: the chosen city (الرياض) is the search city, remote on', (await store('search')).cityId === 'riyadh' && (await store('search')).remote !== false, JSON.stringify(await store('search')));
  const sj = await P.$$eval('#jobsList .card', (c) => c.map((x) => x.querySelector('.title .t').textContent));
  check('“البحث عن وظائف”: matching jobs listed', sj.length >= 1 && sj.includes('Accountant'), sj.join(' | '));
  await shot('ar-simple-jobs');
  await P.click('.tabs [data-tab="home"]');
  check('home: actions in Arabic (fill = primary; jobs, applications, dashboard rows)', (await P.textContent('#bigFind')).includes('وظائف لك') && (await P.textContent('#bigFill')).includes('تعبئة الصفحة') /* v2.2.1 short label */ && (await P.textContent('#bigTrack')).includes('طلباتي') && (await P.$eval('#bigFill', (b) => b.classList.contains('primary'))));
  check('home: greeting uses first name', (await P.textContent('#homeHello')).includes('محمد'));
  await shot('ar-simple-home');

  // ---- Apply kit
  await P.click('#bigFind');
  await P.waitForFunction(() => document.querySelectorAll('#jobsList .card').length > 0, null, { timeout: 30000 });
  await P.locator('#jobsList .card', { hasText: 'Accountant' }).first().locator('.jrow-main').click();
  await P.click('#jobView .kit-btn');
  await P.waitForSelector('#kit:not([hidden])');
  const kit = await P.evaluate(() => ({ cover: document.querySelector('#kitCover').value, qs: [...document.querySelectorAll('#kitQs .kq')].map((x) => x.querySelector('textarea').value), subj: document.querySelector('#kitSubject').value, saved: document.querySelector('#kitSaved').textContent }));
  check('apply kit: Arabic cover letter + screening answers built from the profile (no invented ones) + follow-up email', /[\u0600-\u06FF]/.test(kit.cover) && kit.cover.includes('Tamara') && kit.qs.length >= 4 && kit.qs.every((a) => a.length > 1) && !kit.qs.includes('فورًا') /* no invented notice period: the CV has none */ && kit.subj.includes('Accountant'), JSON.stringify(kit).slice(0, 300));
  let tr = await store('tracker');
  const entry = tr.find((j) => j.title === 'Accountant');
  check('apply kit: tracker entry + 5-day follow-up reminder (alarm scheduled)', entry && entry.status === 'saved' && Math.round((new Date(entry.followUpAt) - Date.now()) / 864e5) === 5 && kit.saved.includes('5'), JSON.stringify(entry));
  const alarms = await P.evaluate(() => chrome.alarms.getAll());
  check('apply kit: follow-up alarm + background job-alert alarm exist', alarms.some((a) => a.name === `wazifati-follow-${entry.id}`) && alarms.some((a) => a.name === 'wazifati-alerts' && a.periodInMinutes >= 360), alarms.map((a) => a.name).join(','));
  await shot('ar-kit');
  await P.fill('#kitTo', 'hr@tamara.co');
  await P.click('#kitGmail');
  await P.waitForSelector('#sheet:not([hidden]) [data-act="send"]');
  check('apply kit: Gmail asks first (recipient + subject shown, nothing sent yet)', (await P.textContent('#sheet')).includes('hr@tamara.co') && (await P.textContent('#sheet')).includes('Accountant'));
  await P.click('#sheet [data-act="cancel"]');
  await P.waitForSelector('#sheet', { state: 'hidden' });
  await P.click('#kitApplied');
  tr = await store('tracker');
  check('apply kit: “قدّمت ✓” marks applied and keeps the 5-day reminder', tr.find((j) => j.id === entry.id).status === 'applied' && tr.find((j) => j.id === entry.id).followUpAt === entry.followUpAt);
  await P.click('#kitQs .kq >> nth=3 >> button >> nth=1'); // save the salary answer to my answers
  check('apply kit: answer saved to the answer bank', ((await store('answers')) || []).length === 1);
  await P.click('#kitClose');
  check('kit “back” returns to the job, then to the job list', (await P.isVisible('#jobView')) && await (async () => { await P.click('#jvBack'); return P.isVisible('#jobsList'); })());
  await P.click('.tabs [data-tab="home"]');
  await P.click('#bigTrack');
  check('“طلباتي”: application listed with status', (await P.textContent('#trList')).includes('Accountant') && (await P.isVisible('#tab-tracker')));
  await shot('ar-tracker');

  // ---- Answers (sub-page of Profile) + Free AI settings (rotation with mocked providers)
  await P.click('.tabs [data-tab="profile"]');
  await P.click('#tab-profile .sublink');
  check('Answers tab: common questions offered in Arabic', (await P.$$eval('#ansCommon .chip', (c) => c.length)) >= 5 && /[\u0600-\u06FF]/.test(await P.textContent('#ansCommon')));
  await P.click('#ansCommon .chip >> nth=0');
  await P.fill('#ansA', 'لأنني أحب العمل في بيئة تعلّم وتطوّر.');
  await P.click('#ansForm button[type=submit]');
  let answers = await store('answers');
  check('Answers tab: add answer', answers.length === 2 && (await P.$$eval('#ansList .card', (c) => c.length)) === 2);
  await P.fill('#ansQ', 'Credit card number');
  await P.fill('#ansA', '4111 1111 1111 1111');
  await P.click('#ansForm button[type=submit]');
  check('Answers tab: private data refused', (await store('answers')).length === 2 && (await P.$eval('#ansStatus', (e) => e.classList.contains('err'))));
  await P.fill('#ansQ', ''); await P.fill('#ansA', '');
  await P.locator('#ansList .card').first().locator('textarea').fill('إجابة معدّلة');
  await P.locator('#ansList .card').first().locator('textarea').dispatchEvent('change');
  check('Answers tab: edit in place', (await store('answers'))[0].a === 'إجابة معدّلة');
  await P.click('#ansList .card >> nth=0 >> button.danger');
  check('Answers tab: delete', (await store('answers')).length === 1);
  await P.selectOption('#ansCapture', 'auto');
  check('Answers tab: capture consent setting saved', (await store('settings')).captureAnswers === 'auto');
  await shot('ar-answers');

  await P.click('.tabs [data-tab="settings"]');
  await P.evaluate(() => { document.querySelector('#tab-settings details.inset').open = true; });
  const chromeSt = await P.textContent('#aiChromeStatus');
  check('Free AI: Chrome built-in AI feature-detected (status shown, no crash)', chromeSt.length > 2, chromeSt);
  check('Free AI: provider cards with “get a free key” links (Gemini, Groq, OpenRouter, Cerebras, Mistral, custom)', (await P.$$eval('#aiProviders .prov', (p) => p.map((x) => x.dataset.prov))).join() === 'gemini,groq,openrouter,cerebras,mistral,custom');
  await P.click('#aiTest');
  check('Free AI: "Test" with nothing set up says so in one line', (await P.textContent('#aiStatus')).length > 3, await P.textContent('#aiStatus'));
  for (const id of ['gemini', 'groq']) {
    await P.fill(`#aiProviders [data-prov="${id}"] .p-key`, `test-key-${id}`);
    await P.check(`#aiProviders [data-prov="${id}"] .p-en`);
  }
  await P.waitForTimeout(300);
  const st = await store('settings');
  check('Free AI: keys saved locally for enabled providers', st.aiProviders.filter((p) => p.enabled).map((p) => p.id).join() === 'gemini,groq');
  await P.click('#aiTest');
  await P.waitForFunction(() => /✓|:/.test(document.querySelector('#aiStatus').textContent), null, { timeout: 15000 }).catch(() => {});
  check('Free AI: Gemini 429 → automatic fallback to Groq', /groq/i.test(await P.textContent('#aiStatus')) && aiCalls[0] === 'gemini' && aiCalls.includes('groq'), `${await P.textContent('#aiStatus')} ${aiCalls.join(',')}`);
  const usage = await store('aiUsage');
  check('Free AI: daily counters + cooldown recorded (Gemini resting ~120 s)', usage.counts.groq >= 1 && usage.cooldownUntil.gemini > Date.now() + 60000, JSON.stringify(usage));
  await P.waitForTimeout(200);
  check('Free AI: rate limit shown on the Gemini card (busy or out of quota)', /(مشغول|busy)/.test(await P.textContent('#aiProviders [data-prov="gemini"]')));
  await P.evaluate(() => document.querySelector('#aiChrome').scrollIntoView({ block: 'start' }));
  await shot('ar-settings-ai');
  aiCalls.length = 0;
  await P.click('.tabs [data-tab="jobs"]');
  await P.evaluate(() => { document.querySelector('#kwBox').open = true; });
  await P.click('#kwBox .sublink');
  await shot('ar-keywords');
  check('Free AI: AI buttons enabled once a provider is set', !(await P.isDisabled('#kwAi')));

  // AI: translate the (Arabic) cover letter to English and rewrite the CV summary, as highlighted drafts
  await P.click('.tabs [data-tab="profile"]');
  await P.click('#aiTranslate');
  await P.waitForFunction(() => document.querySelector('#profileForm [name=coverLetter]').value.startsWith('DRAFT'), null, { timeout: 10000 }).catch(() => {});
  check('Free AI: translate cover letter AR → EN (draft, highlighted, saved)', (await P.inputValue('#profileForm [name=coverLetter]')).startsWith('DRAFT') && (await P.$eval('#profileForm [name=coverLetter]', (e) => e.classList.contains('draft'))) && (await store('profile')).coverLetter.startsWith('DRAFT'));
  await P.click('#aiSummary');
  await P.waitForFunction(() => /^(DRAFT|مسودة)/.test(document.querySelector('#profileForm [name=summary]').value), null, { timeout: 10000 }).catch(() => {});
  check('Free AI: rewrite CV summary (draft)', /^(DRAFT|مسودة)/.test(await P.inputValue('#profileForm [name=summary]')));
  // AI drafts for open questions on a real page (Microsoft Forms clone)
  const MF = await ctx.newPage();
  watch(MF, 'ms-form');
  await MF.goto(`${base}/ms-form.html`);
  const drafts = await P.evaluate(async (url) => {
    const { openQuestions, putDraft } = await import('./js/fill.js');
    const { createRouter, enabledProviders, TASKS, chromeUsageStore } = await import('./js/ai.js');
    const { settings, profile } = await chrome.storage.local.get(['settings', 'profile']);
    const [tab] = await chrome.tabs.query({ url });
    const r = await openQuestions(tab, 5);
    const router = createRouter({ providers: enabledProviders(settings), store: chromeUsageStore });
    let n = 0; const used = [];
    for (const q of r.questions) { const out = await router.run(TASKS.answer(profile, q.q, 'en')); used.push(out.provider); if (await putDraft(tab.id, q.frameId, q.id, out.text)) n++; }
    return { n, used, qs: r.questions.map((x) => x.q) };
  }, `${base}/ms-form.html`);
  const mfv = await MF.evaluate(() => ({ v: document.getElementById('m-project').value, d: document.getElementById('m-project').hasAttribute('data-wazifati-draft') }));
  check('AI drafts: open question drafted via rotation (Gemini cooling → Groq), highlighted for review', drafts.n === 1 && drafts.used[0] === 'groq' && mfv.v.startsWith('DRAFT') && mfv.d && !aiCalls.includes('gemini'), JSON.stringify({ drafts, mfv, aiCalls }));
  await MF.close();

  // ---- Auto-fill each step (SPA watcher + background re-fill after full navigation)
  const W = await ctx.newPage();
  watch(W, 'wizard');
  await W.goto(`${base}/wizard.html`);
  const wTabId = await P.evaluate(async (url) => (await chrome.tabs.query({ url }))[0].id, `${base}/wizard.html`);
  const on = await P.evaluate((id) => chrome.runtime.sendMessage({ type: 'autostep-set', tabId: id, on: true }), wTabId);
  check('auto-step ON: step 1 filled immediately', on.ok && on.on && on.filled === 3, JSON.stringify(on));
  check('auto-step state kept per tab (session)', (await P.evaluate((id) => chrome.runtime.sendMessage({ type: 'autostep-get', tabId: id }), wTabId)).on === true);
  await W.click('#next');
  await W.waitForFunction(() => window.state.city !== '', null, { timeout: 6000 }).catch(() => {});
  const ws = await W.evaluate(() => ({ ...window.state }));
  check('auto-step: new fields after “Next” filled automatically (SPA); city from the CV profile, salary reused from the Arabic answer saved in the kit', ['Jeddah', 'جدة'].includes(ws.city) && ws.step === 2 && ws.salary === 'قابل للتفاوض حسب سلم الرواتب لديكم', JSON.stringify(ws));
  // capture (consent = auto): the user answers a question Wazifati could not fill
  await W.evaluate(() => { const l = document.createElement('label'); l.htmlFor = 'extra'; l.textContent = 'Are you willing to work night shifts?'; const i = document.createElement('input'); i.id = 'extra'; document.getElementById('app').append(l, i); });
  await W.waitForTimeout(900);
  await W.click('#extra');
  await W.keyboard.type('Yes');
  await W.keyboard.press('Tab');
  await P.waitForTimeout(500);
  answers = await store('answers');
  check('answer capture: typed answer saved to the bank from the page (consent: auto)', answers.some((a) => /night shifts/i.test(a.q) && a.a === 'Yes' && a.source === 'captured'), JSON.stringify(answers.map((a) => a.q)));
  // full navigation in the same tab → background re-injects and fills the new page
  await W.goto(`${base}/ms-form.html`);
  await W.waitForFunction(() => document.getElementById('m-phone').value !== '', null, { timeout: 8000 }).catch(() => {});
  check('auto-step: next page after a full navigation filled by the background (e.g. Google Forms “Next”)', (await W.inputValue('#m-phone')) === '+966501234567' && (await W.inputValue('#m-first')) === 'محمد');
  check('auto-step: never submits', !(await W.evaluate(() => window.__submitted)));
  const off = await P.evaluate((id) => chrome.runtime.sendMessage({ type: 'autostep-set', tabId: id, on: false }), wTabId);
  await W.goto(`${base}/google-form.html`);
  await W.waitForTimeout(1200);
  check('auto-step OFF: next page is not touched', off.on === false && (await W.inputValue('#q-name')) === '');
  await W.close();
  await P.waitForTimeout(300);
  const sess = await P.evaluate(() => chrome.storage.session.get('autoStepTabs'));
  check('auto-step: tab closed → state cleared', !Object.keys(sess.autoStepTabs || {}).length, JSON.stringify(sess));

  // ---- Daily nudge
  const n1 = await P.evaluate(() => chrome.runtime.sendMessage({ type: 'run-nudge', force: true }));
  const n2 = await P.evaluate(() => chrome.runtime.sendMessage({ type: 'run-nudge', force: true }));
  check('daily nudge: “N new jobs match you” computed in the service worker; same jobs never nudge twice', n1.ok && n1.count >= 1 && n2.ok && n2.count === 0, JSON.stringify({ n1, n2 }));
  check('daily nudge: opt-out setting respected', await P.evaluate(async () => { const { settings } = await chrome.storage.local.get('settings'); await chrome.storage.local.set({ settings: { ...settings, dailyNudge: false } }); const r = await chrome.runtime.sendMessage({ type: 'run-nudge' }); return r.skipped === 'off'; }));

  // ---- English screenshots of simple mode
  await P.click('.tabs [data-tab="settings"]');
  await P.selectOption('#stLang', 'en');
  await P.waitForFunction(() => document.documentElement.dir === 'ltr');
  await P.click('.tabs [data-tab="home"]');
  check('back to Home from Settings', await P.isVisible('#bigFind'));
  await shot('en-simple-home');
  await P.click('#bigFind');
  await P.waitForFunction(() => document.querySelectorAll('#jobsList .card').length > 0, null, { timeout: 30000 }).catch(() => {});
  await shot('en-simple-jobs');
  await P.locator('#jobsList .jrow-main').first().click();
  await P.click('#jobView .kit-btn');
  await P.waitForSelector('#kit:not([hidden])');
  await shot('en-kit');
  await P.click('#kitClose');
  await P.reload();
  await P.waitForSelector('#home:not([hidden])');
  check('“Open on Home” persists after reopening the panel', await P.isVisible('#bigFill'));
  const untranslated = await P.evaluate(() => [...document.querySelectorAll('[data-i18n]')].filter((e) => e.textContent && e.textContent.trim() === e.dataset.i18n).map((e) => e.dataset.i18n));
  check('no missing translation keys', untranslated.length === 0, untranslated.join(','));

  // Chrome logs every non-2xx response; the deliberate mocked Gemini 429 (rate-limit test) is the only expected line.
  const EXPECTED = [/Failed to load resource: .*429.*generativelanguage\.googleapis\.com/];
  const unexpected = consoleErrors.filter((e) => !EXPECTED.some((re) => re.test(e)));
  check(`ZERO unexpected console errors across extension pages, fixture pages and the service worker (${consoleErrors.length - unexpected.length} expected 429 log from the mocked rate limit)`, unexpected.length === 0, unexpected.join(' | '));
  await ctx.close();
  srv.close();
  fs.rmSync(extDir, { recursive: true, force: true });
}

const t0 = Date.now();
main().catch((e) => { check('e2e-v11 crashed', false, e.stack || e.message); }).finally(() => {
  const failed = results.filter((r) => !r.ok);
  console.log(`\nE2E-v11: ${results.length - failed.length}/${results.length} checks passed in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  fs.mkdirSync(path.join(root, 'test-output'), { recursive: true });
  fs.writeFileSync(path.join(root, 'test-output', 'e2e-v11.json'), JSON.stringify(results, null, 2));
  process.exit(failed.length ? 1 : 0);
});
