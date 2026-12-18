// v1.1 end-to-end: fresh install in an ARABIC browser (Arabic-first), simple mode wizard → home → find jobs → apply kit →
// tracker (5-day reminder) → answers bank → free-AI rotation (mocked Gemini 429 → Groq) incl. AI drafts on a page →
// "auto-fill each step" (SPA watcher + background re-fill on navigation) → answer capture → daily nudge → zero console errors.
// Also writes screenshots of simple mode (AR + EN) to store/screenshots/raw/.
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
const fx = (f) => path.join(here, 'fixtures', f);
const results = [];
const check = (name, cond, detail = '') => { results.push({ name, ok: !!cond, detail: String(detail).slice(0, 400) }); console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : '  -> ' + String(detail).slice(0, 400)}`); };
const AI_HOSTS = ['https://generativelanguage.googleapis.com/*', 'https://api.groq.com/*'];

function makeTestCopy() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'waz11-ext-'));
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
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'waz11-prof-'));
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
  for (const pat of ['https://www.linkedin.com/**', 'https://*.indeed.com/**', 'https://www.bayt.com/**', 'https://www.google.com/**', 'https://mail.google.com/**', 'https://wa.me/**', 'https://aistudio.google.com/**', 'https://console.groq.com/**']) await ctx.route(pat, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<html><body>stub</body></html>' }));
  // recorded job APIs (same as the v1.0 E2E)
  const api = (f) => fs.readFileSync(path.join(here, 'fixtures/api', f), 'utf8');
  const starter = JSON.parse(fs.readFileSync(path.join(EXT, 'data/boards.json'), 'utf8')).boards.map((b) => b.token.toLowerCase());
  const known = (tok) => starter.includes(tok.toLowerCase());
  await ctx.route('https://boards-api.greenhouse.io/**', (r) => { const tok = r.request().url().split('/boards/')[1].split('/')[0]; r.fulfill(known(tok) ? { status: 200, contentType: 'application/json', body: tok === 'tamara' ? api('greenhouse-sample.json') : '{"jobs":[]}' } : { status: 404, body: '' }); });
  await ctx.route('https://api.lever.co/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  await ctx.route('https://api.smartrecruiters.com/**', (r) => { const u = r.request().url(); r.fulfill({ status: 200, contentType: 'application/json', body: u.includes('/DeliveryHero/') && u.includes('country=sa') ? api('smartrecruiters-deliveryhero-sa.json') : '{"content":[],"totalFound":0}' }); });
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

  // ---- Wizard (Arabic-first: Arabic browser → Arabic UI automatically)
  await P.waitForSelector('#wizard [data-step="1"]:not([hidden])', { timeout: 10000 });
  check('Arabic browser → Arabic UI + RTL by default', (await P.getAttribute('html', 'dir')) === 'rtl' && (await P.textContent('#wzStart')).includes('ابدأ'));
  check('wizard: tabs and fill bar hidden (no jargon on first run)', (await P.isHidden('.tabs')) && (await P.isHidden('.fillbar')));
  await shot('ar-wizard-1');
  await P.click('#wzStart');
  check('wizard step 2: upload CV', await P.isVisible('#wzDrop'));
  await shot('ar-wizard-2');
  await P.setInputFiles('#wzCv', fx('cv-ar.docx'));
  await P.waitForSelector('#wizard [data-step="3"]:not([hidden])', { timeout: 30000 }).catch(() => {});
  const w3 = await P.evaluate(() => ({ n: document.querySelector('#wzName').value, p: document.querySelector('#wzPhone').value, e: document.querySelector('#wzEmail').value, label: document.querySelector('[data-step="3"] .step-label').textContent }));
  check('wizard step 2 of 5: name/phone/email pre-filled from the Arabic CV', w3.n === 'محمد عبدالله العتيبي' && w3.p === '+966501234567' && w3.e === 'm.otaibi@example.com' && w3.label.includes('2') && w3.label.includes('5'), JSON.stringify(w3));
  await shot('ar-wizard-3');
  await P.fill('#wzName', '');
  await P.click('#wzNext3');
  check('wizard: name required (friendly message)', (await P.textContent('#wzStatus3')).includes('اسم'));
  await P.fill('#wzName', 'محمد عبدالله العتيبي');
  await P.click('#wzNext3');
  await P.waitForSelector('#wizard [data-step="4"]:not([hidden])');
  const w4 = await P.evaluate(() => ({ c: document.querySelector('#wzCity').value, chip: document.querySelector('[data-city="jeddah"]')?.getAttribute('aria-pressed'), chips: document.querySelectorAll('#wzCities .chip').length }));
  check('wizard step 3 of 5 “where”: city chips, CV city pre-selected (Jeddah)', w4.c === 'Jeddah' && w4.chip === 'true' && w4.chips >= 8, JSON.stringify(w4));
  await shot('ar-wizard-where');
  await P.fill('#wzCity', '');
  await P.click('#wzNext4');
  check('wizard: city required (friendly message)', (await P.textContent('#wzStatus4')).includes('مدينة'));
  await P.click('[data-city="riyadh"]');
  await P.click('#wzNext4');
  await P.waitForSelector('#wizard [data-step="5"]:not([hidden])');
  const fam = await P.$$eval('#wzFamilies button', (b) => b.map((x) => ({ id: x.dataset.family, on: x.getAttribute('aria-pressed') === 'true', text: x.textContent })));
  check('wizard step 4: big job-type buttons, CV family pre-selected (accountant)', fam.length >= 10 && fam.some((f) => f.id === 'accountant' && f.on) && fam.every((f) => /[\u0600-\u06FF]/.test(f.text)), JSON.stringify(fam.slice(0, 4)));
  if (!fam.find((f) => f.id === 'data_analyst')?.on) await P.click('#wzFamilies [data-family="data_analyst"]');
  await shot('ar-wizard-4');
  await P.click('#wzDone');
  await P.waitForSelector('#wizard [data-step="6"]:not([hidden])');
  await P.waitForSelector('#wzCloudGoogle', { timeout: 5000 }).catch(() => {});
  check('wizard step 5 of 5: ready + optional Wazifati cloud card + “ابدأ البحث عن وظيفة”', (await P.isVisible('#wzCloudGoogle')) && (await P.textContent('#wzFind')).includes('ابدأ البحث') && (await P.$$eval('.dots span.on', (x) => x.length)) === 5);
  await shot('ar-wizard-ready');
  check('wizard “where”: search locations = Riyadh + Saudi Arabia + remote', JSON.stringify(await store('locations')) === JSON.stringify(['riyadh', 'saudi', 'remote']), JSON.stringify(await store('locations')));
  const kws = await store('keywords');
  check('wizard done: keywords from chosen job types (AR + EN, active)', kws.length >= 6 && kws.some((k) => k.term === 'محاسب' && k.on) && kws.some((k) => k.term === 'Data Analyst' && k.on), kws.map((k) => k.term).join(','));
  const prof = await store('profile');
  check('wizard done: profile saved (city corrected to الرياض) + onboarding finished', prof.city === 'الرياض' && prof.phone === '+966501234567' && (await store('onboardingDone')) === true, JSON.stringify({ c: prof.city }));

  // ---- Simple home → find jobs
  await P.click('#wzFind');
  await P.waitForFunction(() => document.querySelectorAll('#sjList .card').length > 0, null, { timeout: 30000 }).catch(() => {});
  const sj = await P.$$eval('#sjList .card', (c) => c.map((x) => x.querySelector('.title span').textContent));
  check('“ابحث عن وظائف”: matching jobs listed with big buttons', sj.length >= 2 && sj.includes('Accountant'), sj.join(' | '));
  await shot('ar-simple-jobs');
  await P.click('#simpleJobs .sj-back');
  check('simple home: 3 huge buttons in Arabic', (await P.textContent('#bigFind')).includes('ابحث عن وظائف') && (await P.textContent('#bigFill')).includes('عبّئ هذه الصفحة') && (await P.textContent('#bigTrack')).includes('تابع طلباتي'));
  check('simple home: greeting uses first name', (await P.textContent('#homeHello')).includes('محمد'));
  await shot('ar-simple-home');

  // ---- Apply kit
  await P.click('#bigFind');
  await P.waitForFunction(() => document.querySelectorAll('#sjList .card').length > 0, null, { timeout: 30000 });
  await P.locator('#sjList .card', { hasText: 'Accountant' }).first().locator('.kit-btn').click();
  await P.waitForSelector('#kit:not([hidden])');
  const kit = await P.evaluate(() => ({ cover: document.querySelector('#kitCover').value, qs: [...document.querySelectorAll('#kitQs .kq')].map((x) => x.querySelector('textarea').value), subj: document.querySelector('#kitSubject').value, saved: document.querySelector('#kitSaved').textContent }));
  check('apply kit: Arabic cover letter + 6 screening answers + follow-up email', /[\u0600-\u06FF]/.test(kit.cover) && kit.cover.includes('Tamara') && kit.qs.length === 6 && kit.qs.every((a) => a.length > 1) && kit.subj.includes('Accountant'), JSON.stringify(kit).slice(0, 300));
  let tr = await store('tracker');
  const entry = tr.find((j) => j.title === 'Accountant');
  check('apply kit: tracker entry + 5-day follow-up reminder (alarm scheduled)', entry && entry.status === 'saved' && Math.round((new Date(entry.followUpAt) - Date.now()) / 864e5) === 5 && kit.saved.includes('5'), JSON.stringify(entry));
  const alarms = await P.evaluate(() => chrome.alarms.getAll());
  check('apply kit: follow-up alarm + daily nudge alarm exist', alarms.some((a) => a.name === `wazifati-follow-${entry.id}`) && alarms.some((a) => a.name === 'wazifati-daily-nudge' && a.periodInMinutes === 1440), alarms.map((a) => a.name).join(','));
  await shot('ar-kit');
  await P.click('#kitGmail');
  check('apply kit: Gmail compose draft (not sent)', /^https:\/\/mail\.google\.com\/mail\/\?view=cm/.test(await lastOpened()));
  await P.click('#kitApplied');
  tr = await store('tracker');
  check('apply kit: “قدّمت ✓” marks applied and keeps the 5-day reminder', tr.find((j) => j.id === entry.id).status === 'applied' && tr.find((j) => j.id === entry.id).followUpAt === entry.followUpAt);
  await P.click('#kitQs .kq >> nth=3 >> button >> nth=1'); // save the salary answer to my answers
  check('apply kit: answer saved to the answer bank', ((await store('answers')) || []).length === 1);
  await P.click('#kitClose');
  check('kit “back” returns to the job list', await P.isVisible('#sjList'));
  await P.click('#simpleJobs .sj-back');
  await P.click('#bigTrack');
  check('“تابع طلباتي”: application listed with status', (await P.textContent('#stList')).includes('Accountant'));
  await P.click('#simpleTrack .sj-back');

  // ---- Advanced mode: Answers tab + Free AI settings (rotation with mocked providers)
  await P.click('#toAdvanced');
  await P.click('[data-tab="answers"]');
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

  await P.click('[data-tab="settings"]');
  const chromeSt = await P.textContent('#aiChromeStatus');
  check('Free AI: Chrome built-in AI feature-detected (status shown, no crash)', chromeSt.length > 2, chromeSt);
  check('Free AI: provider cards with “get a free key” links (Gemini, Groq, OpenRouter, Cerebras, Mistral, custom)', (await P.$$eval('#aiProviders .prov', (p) => p.map((x) => x.dataset.prov))).join() === 'gemini,groq,openrouter,cerebras,mistral,custom');
  check('Free AI: AI buttons disabled while no provider is set up', await P.isDisabled('#kwAi'));
  for (const id of ['gemini', 'groq']) {
    await P.fill(`#aiProviders [data-prov="${id}"] .p-key`, `test-key-${id}`);
    await P.check(`#aiProviders [data-prov="${id}"] .p-en`);
  }
  await P.waitForTimeout(300);
  const st = await store('settings');
  check('Free AI: keys saved locally for enabled providers', st.aiProviders.filter((p) => p.enabled).map((p) => p.id).join() === 'gemini,groq');
  await P.click('#aiTest');
  await P.waitForFunction(() => /✓|:/.test(document.querySelector('#aiStatus').textContent), null, { timeout: 15000 }).catch(() => {});
  check('Free AI: Gemini 429 → automatic fallback to Groq', (await P.textContent('#aiStatus')).includes('groq') && aiCalls[0] === 'gemini' && aiCalls.includes('groq'), `${await P.textContent('#aiStatus')} ${aiCalls.join(',')}`);
  const usage = await store('aiUsage');
  check('Free AI: daily counters + cooldown recorded (Gemini resting ~120 s)', usage.counts.groq >= 1 && usage.cooldownUntil.gemini > Date.now() + 60000, JSON.stringify(usage));
  await P.waitForTimeout(200);
  check('Free AI: cooldown shown on the Gemini card', /(استراحة|resting)/.test(await P.textContent('#aiProviders [data-prov="gemini"]')));
  await P.evaluate(() => document.querySelector('#aiChrome').scrollIntoView({ block: 'start' }));
  await shot('ar-settings-ai');
  aiCalls.length = 0;
  await P.click('[data-tab="keywords"]');
  check('Free AI: AI buttons enabled once a provider is set', !(await P.isDisabled('#kwAi')));

  // AI: translate the (Arabic) cover letter to English and rewrite the CV summary, as highlighted drafts
  await P.click('[data-tab="profile"]');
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
  check('auto-step: new fields after “Next” filled automatically (SPA); salary reused from the Arabic answer saved in the kit', ws.city === 'الرياض' && ws.step === 2 && ws.salary === 'قابل للتفاوض حسب سلم الرواتب لديكم', JSON.stringify(ws));
  // capture (consent = auto): the user answers a question Wazifati AI could not fill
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
  await P.click('[data-tab="settings"]');
  await P.selectOption('#stLang', 'en');
  await P.waitForFunction(() => document.documentElement.dir === 'ltr');
  await P.click('#modeToggle');
  check('back to simple mode from advanced', await P.isVisible('#bigFind'));
  await shot('en-simple-home');
  await P.click('#bigFind');
  await P.waitForFunction(() => document.querySelectorAll('#sjList .card').length > 0, null, { timeout: 30000 }).catch(() => {});
  await shot('en-simple-jobs');
  await P.locator('#sjList .kit-btn').first().click();
  await P.waitForSelector('#kit:not([hidden])');
  await shot('en-kit');
  await P.click('#kitClose');
  await P.reload();
  await P.waitForSelector('#home:not([hidden])');
  check('simple mode persists after reopening the panel', await P.isVisible('#bigFill'));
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
