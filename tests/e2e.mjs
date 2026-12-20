// End-to-end test: loads the unpacked extension in Chromium (Playwright, headless=new), opens the side panel page
// directly at chrome-extension://<id>/sidepanel.html, exercises every tab and asserts ZERO console errors.
import { chromium } from 'playwright';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { routeLocal } from './lib.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const EXT = process.env.WAZIFATI_EXT || path.join(root, 'extension');
const fx = (f) => path.join(here, 'fixtures', f);
const results = [];
const check = (name, cond, detail = '') => { results.push({ name, ok: !!cond, detail: String(detail).slice(0, 400) }); console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${cond ? '' : '  -> ' + String(detail).slice(0, 400)}`); };

// Test copy of the extension with localhost host permission so chrome.scripting can inject into fixture pages
// (in real use, activeTab/optional permissions are granted by the user's click, which automation cannot perform).
function makeTestCopy() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wazifati-ext-'));
  fs.cpSync(EXT, dir, { recursive: true });
  const m = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  m.host_permissions.push('http://127.0.0.1/*');
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(m, null, 2));
  return dir;
}

function serveFixtures() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const f = fx(path.basename(decodeURIComponent(req.url.split('?')[0])) || 'greenhouse.html');
      if (!fs.existsSync(f)) { res.writeHead(404); res.end('nf'); return; }
      res.writeHead(200, { 'Content-Type': f.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream' });
      fs.createReadStream(f).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

const EXTERNAL = ['https://www.linkedin.com/**', 'https://*.indeed.com/**', 'https://www.bayt.com/**', 'https://www.gulftalent.com/**', 'https://www.naukrigulf.com/**', 'https://www.google.com/**', 'https://jadarat.sa/**', 'https://mail.google.com/**', 'https://wa.me/**', 'https://api.whatsapp.com/**'];

async function main() {
  const extDir = makeTestCopy();
  const srv = await serveFixtures();
  const base = `http://127.0.0.1:${srv.address().port}`;
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wazifati-prof-'));
  // Honour an authenticated HTTP(S) proxy from the environment (CI sandboxes) without printing credentials.
  let proxy;
  const pv = process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY;
  if (pv) { const u = new URL(pv); proxy = { server: `${u.protocol}//${u.host}`, username: decodeURIComponent(u.username), password: decodeURIComponent(u.password), bypass: '127.0.0.1,localhost' }; }
  const ctx = await chromium.launchPersistentContext(profileDir, {
    channel: 'chromium', headless: true, acceptDownloads: true, proxy,
    args: ['--no-sandbox', `--disable-extensions-except=${extDir}`, `--load-extension=${extDir}`, '--lang=en-US'],
  });
  const consoleErrors = [];
  const watch = (page, label) => {
    page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(`[${label}] ${m.text()} @ ${m.location()?.url || ''}`); });
    page.on('pageerror', (e) => consoleErrors.push(`[${label}] pageerror: ${e.message}`));
  };
  await routeLocal(ctx); // v2.2.1 local sources: empty pages, never the internet
  for (const pat of EXTERNAL) await ctx.route(pat, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<html><body>stub</body></html>' }));
  // Job APIs: recorded responses by default (deterministic, and polite to the public APIs); E2E_LIVE=1 hits the real APIs.
  const LIVE = !!process.env.E2E_LIVE;
  if (!LIVE) {
    const api = (f) => fs.readFileSync(path.join(here, 'fixtures/api', f), 'utf8');
    const starter = JSON.parse(fs.readFileSync(path.join(EXT, 'data/boards.json'), 'utf8')).boards.map((b) => b.token.toLowerCase());
    const known = (tok) => starter.includes(tok.toLowerCase());
    await ctx.route('https://boards-api.greenhouse.io/**', (r) => { const tok = r.request().url().split('/boards/')[1].split('/')[0]; r.fulfill(known(tok) ? { status: 200, contentType: 'application/json', body: tok === 'tamara' ? api('greenhouse-sample.json') : '{"jobs":[]}' } : { status: 404, body: '' }); });
    await ctx.route('https://api.lever.co/**', (r) => { const tok = r.request().url().split('/postings/')[1].split('?')[0]; r.fulfill(known(tok) ? { status: 200, contentType: 'application/json', body: tok === 'palantir' ? api('lever-palantir.json') : '[]' } : { status: 404, body: '' }); });
    await ctx.route('https://api.smartrecruiters.com/**', (r) => { const u = r.request().url(); const tok = u.split('/companies/')[1].split('/')[0]; r.fulfill(known(tok) ? { status: 200, contentType: 'application/json', body: tok === 'DeliveryHero' && u.includes('country=sa') ? api('smartrecruiters-deliveryhero-sa.json') : '{"content":[],"totalFound":0}' } : { status: 404, body: '' }); });
    // v2.2 sources this v1.0-era suite does not assert on: answered empty so no test talks to the internet
    await ctx.route('https://*.myworkdayjobs.com/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"total":0,"jobPostings":[]}' }));
    await ctx.route('https://api.ashbyhq.com/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"jobs":[]}' }));
    await ctx.route('https://apply.workable.com/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"jobs":[]}' }));
    await ctx.route('https://*.recruitee.com/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '{"offers":[]}' }));
    for (const host of ['https://remotive.com/**', 'https://himalayas.app/**', 'https://jobicy.com/**', 'https://remoteok.com/**', 'https://www.workingnomads.com/**']) await ctx.route(host, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }));
  }
  check(`job APIs mode: ${LIVE ? 'LIVE network' : 'recorded fixtures'}`, true);

  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker', { timeout: 20000 });
  const extId = new URL(sw.url()).host;
  check('service worker running', !!extId, sw.url());
  sw.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(`[sw] ${m.text()}`); });

  // onboarding tab opened on install
  await new Promise((r) => setTimeout(r, 1500));
  const ob = ctx.pages().find((p) => p.url().includes('onboarding.html'));
  check('onboarding page opened on install', !!ob, ctx.pages().map((p) => p.url()).join(', '));

  const P = await ctx.newPage();
  watch(P, 'sidepanel');
  await P.goto(`chrome-extension://${extId}/sidepanel.html`);
  await P.waitForSelector('#wizard:not([hidden])', { timeout: 10000 });
  // Record (instead of opening) external tabs so no third-party site is contacted during the test.
  await P.evaluate(() => { window.__opened = []; chrome.tabs.create = async (o) => { window.__opened.push(o.url); return { id: -1 }; }; });
  const lastOpened = () => P.evaluate(() => window.__opened[window.__opened.length - 1]);
  check('first-run wizard visible (simple, step 1)', await P.isVisible('#wizard [data-step="1"]'));
  await P.click('[data-ob-lang="ar"]');
  check('Arabic: html dir=rtl', (await P.getAttribute('html', 'dir')) === 'rtl');
  check('Arabic: first-run title translated', (await P.textContent('#wizard [data-step="1"] h1')).includes('وظائف في مدينتك'));
  await P.click('[data-ob-lang="en"]');
  check('English: html dir=ltr', (await P.getAttribute('html', 'dir')) === 'ltr');
  await P.click('#wzSkip');
  check('wizard skipped → simple home with 3 big buttons', (await P.isHidden('#wizard')) && (await P.isVisible('#bigFind')) && (await P.isVisible('#bigFill')) && (await P.isVisible('#bigTrack')));
  await P.click('[data-tab="profile"]');
  check('nav → profile page shown (bottom nav visible)', (await P.isVisible('#tab-profile')) && (await P.isVisible('.tabs')));

  // ---- Profile: PDF (EN)
  await P.setInputFiles('#cvFile', fx('cv-en.pdf'));
  await P.waitForFunction(() => document.querySelector('#cvStatus').classList.contains('ok') || document.querySelector('#cvStatus').classList.contains('err'), null, { timeout: 30000 });
  check('PDF CV parsed in extension (pdf.js worker, CSP self)', await P.$eval('#cvStatus', (e) => e.classList.contains('ok')), await P.textContent('#cvStatus'));
  const f1 = await P.evaluate(() => { const f = document.querySelector('#profileForm').elements; return { name: f.name.value, email: f.email.value, phone: f.phone.value, city: f.city.value, gpa: f.gpa.value, li: f.linkedin.value, skills: f.skills.value, uni: f.university.value }; });
  check('PDF → name/email/phone/city', f1.name === 'Sara Al-Qahtani' && f1.email === 'sara.qahtani@example.com' && f1.phone === '+966551234567' && f1.city === 'Riyadh', JSON.stringify(f1));
  check('PDF → GPA, LinkedIn, skills, university', f1.gpa === '4.6/5.0' && f1.li.includes('linkedin.com/in/sara-qahtani') && f1.skills.includes('Power BI') && /King Saud University/.test(f1.uni), JSON.stringify(f1));
  check('keywords auto-suggested after first CV', (await P.$$eval('#kwChips .chip', (c) => c.length)) >= 6);

  // ---- Profile: DOCX (AR) via mammoth under extension CSP
  await P.setInputFiles('#cvFile', fx('cv-ar.docx'));
  await P.waitForFunction(() => /محمد|\d+/.test(document.querySelector('#profileForm').elements.name.value) && document.querySelector('#profileForm').elements.name.value !== 'Sara Al-Qahtani', null, { timeout: 30000 }).catch(() => {});
  const f2 = await P.evaluate(() => { const f = document.querySelector('#profileForm').elements; return { name: f.name.value, email: f.email.value, phone: f.phone.value, city: f.city.value, gpa: f.gpa.value, nat: f.nationality.value }; });
  check('Arabic DOCX → name/email/phone/city/GPA/nationality', f2.name === 'محمد عبدالله العتيبي' && f2.email === 'm.otaibi@example.com' && f2.phone === '+966501234567' && f2.city === 'Jeddah' && f2.gpa === '3.7/4' && f2.nat === 'سعودي', JSON.stringify(f2));
  // ---- Profile: TXT and Arabic PDF
  await P.setInputFiles('#cvFile', fx('cv-ar.pdf'));
  await P.waitForTimeout(1500);
  check('Arabic PDF parsed (status ok)', await P.$eval('#cvStatus', (e) => e.classList.contains('ok')), await P.textContent('#cvStatus'));
  await P.setInputFiles('#cvFile', fx('cv-en.txt'));
  await P.waitForTimeout(800);
  check('TXT CV parsed', (await P.inputValue('#profileForm [name=name]')) === 'Sara Al-Qahtani');
  // GCC fields + save
  await P.selectOption('#profileForm [name=idType]', 'Saudi National ID');
  await P.selectOption('#profileForm [name=noticePeriod]', 'Immediately');
  await P.fill('#profileForm [name=expectedSalary]', '9000');
  await P.selectOption('#profileForm [name=relocate]', 'yes');
  await P.click('#profileForm button[type=submit]');
  await P.waitForTimeout(300);
  const stored = await P.evaluate(() => chrome.storage.local.get('profile'));
  check('profile saved to chrome.storage.local with GCC fields', stored.profile?.idType === 'Saudi National ID' && stored.profile?.expectedSalary === 9000 && stored.profile?.relocate === 'yes', JSON.stringify(stored.profile).slice(0, 200));
  check('completeness meter updates', /\d+%/.test(await P.textContent('#completeness')));
  await P.evaluate(() => window.scrollTo(0, 0));
  await P.screenshot({ path: path.join(root, 'store/screenshots/raw/v21-en-profile.png') });

  // ---- Keywords (sub-page of Search)
  await P.click('.tabs [data-tab="jobs"]');
  await P.evaluate(() => { document.querySelector('#kwBox').open = true; });
  await P.click('#kwBox [data-tab="keywords"]');
  await P.click('#kwSuggest');
  const kwCount = await P.$$eval('#kwChips .chip', (c) => c.length);
  check('keyword suggestions (EN + AR)', kwCount >= 8 && (await P.$$eval('#kwChips .chip', (c) => c.some((x) => /[\u0600-\u06FF]/.test(x.textContent)))), kwCount);
  await P.fill('#kwInput', 'محاسب');
  await P.click('#kwForm button');
  await P.waitForSelector('#kwSyn:not([hidden])');
  check('manual Arabic keyword shows English synonyms', (await P.textContent('#kwSyn')).includes('Accountant'));
  await P.click('#kwSyn button');
  const before = await P.$$eval('#kwChips .chip.on', (c) => c.length);
  await P.click('#kwChips .chip >> nth=0');
  check('keyword toggle on/off', (await P.$$eval('#kwChips .chip.on', (c) => c.length)) === before - 1);
  await P.click('#kwChips .chip >> nth=0');
  await P.click('#kwAi');
  await P.waitForSelector('#sheet:not([hidden])');
  check('AI button without a key explains how to add one (panel sheet, no dialog)', /key|AI/i.test(await P.textContent('#sheet')));
  await P.click('#sheet [data-act="later"]');

  // ---- Jobs: search links
  await P.click('[data-back="jobs"]');
  await P.click('#sitesBox summary');
  const boardBtns = await P.$$eval('#boardButtons button', (b) => b.map((x) => x.dataset.board));
  check('7 job-board search buttons', boardBtns.length === 7, boardBtns.join(','));
  await P.selectOption('#sLocation', 'riyadh');
  const opened = {};
  for (const key of boardBtns) { await P.click(`#boardButtons [data-board="${key}"]`); opened[key] = await lastOpened(); }
  check('LinkedIn search URL', /linkedin\.com\/jobs\/search\/\?keywords=.+&location=Riyadh/.test(opened.linkedin), opened.linkedin);
  check('Indeed SA URL', /^https:\/\/sa\.indeed\.com\/jobs\?q=.+&l=Riyadh/.test(opened.indeed), opened.indeed);
  check('Bayt / GulfTalent / Naukrigulf / Google / Jadarat URLs', /bayt\.com\/(en|ar)\/saudi-arabia\/jobs\//.test(opened.bayt) && /gulftalent\.com\/saudi-arabia\/jobs\/riyadh\/title\//.test(opened.gulftalent) && /naukrigulf\.com\/.+-jobs-in-riyadh/.test(opened.naukrigulf) && /google\.com\/search\?q=.+ibp=htl/.test(opened.google) && /jadarat\.sa\/ExploreJobs/.test(opened.jadarat), JSON.stringify(opened));
  // ---- Jobs: live feeds (real network to public ATS APIs)
  await P.click('#filterBtn');
  await P.selectOption('#fCity', 'riyadh');
  await P.click('#fApply');
  check('city filter saved (Riyadh)', (await P.evaluate(() => chrome.storage.local.get('search'))).search?.cityId === 'riyadh');
  await P.waitForFunction(() => !document.querySelector('#sjRefresh').disabled && /\d/.test(document.querySelector('#jobsStatus').textContent) && !/…/.test(document.querySelector('#jobsStatus').textContent), null, { timeout: 90000 });
  const jobCount = await P.$$eval('#jobsList .card', (c) => c.length);
  check('live jobs fetched, filtered and scored', jobCount > 0, `${jobCount} · ${await P.textContent('#jobsStatus')}`);
  if (jobCount) {
    const score = await P.textContent('#jobsList .card .score');
    check('match score shown', /^\d+%$/.test(score.trim()), score);
    await P.click('#jobsList .card >> nth=0 >> .save-btn');
    await P.waitForTimeout(300);
    check('save job to tracker', (await P.evaluate(() => chrome.storage.local.get('tracker'))).tracker.length === 1);
  }
  // custom board
  await P.screenshot({ path: path.join(root, 'store/screenshots/raw/v21-en-search.png') });
  await P.click('#boardsBox summary');
  await P.fill('#boardInput', 'https://boards.greenhouse.io/figma');
  await P.click('#boardForm button');
  await P.waitForFunction(() => document.querySelector('#boardStatus').textContent.length > 2 && document.querySelector('#boardStatus').textContent !== '…', null, { timeout: 20000 });
  check('duplicate board rejected (figma is a starter board)', /Already/.test(await P.textContent('#boardStatus')), await P.textContent('#boardStatus'));
  await P.fill('#boardInput', 'lever:nonexistent-company-xyz-123');
  await P.click('#boardForm button');
  await P.waitForFunction(() => document.querySelector('#boardStatus').textContent !== '…', null, { timeout: 20000 });
  check('invalid board rejected', await P.$eval('#boardStatus', (e) => e.classList.contains('err')));

  // ---- Tracker
  await P.click('[data-tab="tracker"]');
  await P.click('#trAdd summary');
  await P.fill('#trForm [name=title]', 'Junior Accountant');
  await P.fill('#trForm [name=company]', 'Example Co');
  await P.fill('#trForm [name=url]', 'https://jobs.example.com/123?utm_source=x');
  await P.click('#trForm button[type=submit]');
  await P.fill('#trForm [name=title]', 'Junior Accountant');
  await P.fill('#trForm [name=url]', 'https://jobs.example.com/123');
  await P.click('#trForm button[type=submit]');
  check('duplicate URL protection', (await P.textContent('#trStatus')).includes('Already'));
  const n0 = (await P.evaluate(() => chrome.storage.local.get('tracker'))).tracker.length;
  const card = P.locator('#trList .card', { hasText: 'Junior Accountant' });
  await card.locator('select').selectOption('applied');
  await P.waitForTimeout(300);
  const tr = (await P.evaluate(() => chrome.storage.local.get('tracker'))).tracker.find((j) => j.title === 'Junior Accountant');
  check('status → applied stamps appliedAt + 7-day follow-up', tr.status === 'applied' && tr.appliedAt && tr.followUpAt && Math.round((new Date(tr.followUpAt) - new Date(tr.appliedAt)) / 864e5) === 7, JSON.stringify(tr));
  check('daily goal counter', (await P.textContent('#goalText')).includes('1/5'));
  const alarms = await P.evaluate(() => chrome.alarms.getAll());
  check('follow-up alarm scheduled', alarms.some((a) => a.name === `wazifati-follow-${tr.id}`) && alarms.some((a) => a.name === 'wazifati-followup-check'), alarms.map((a) => a.name).join(','));
  const [dl] = await Promise.all([P.waitForEvent('download'), P.click('#exportCsv')]);
  const csvPath = path.join(os.tmpdir(), 'wazifati-export.csv');
  await dl.saveAs(csvPath);
  const csv = fs.readFileSync(csvPath, 'utf8');
  check('CSV export (BOM + header + rows)', csv.startsWith('\uFEFFtitle,company') && csv.includes('Junior Accountant'), csv.slice(0, 120));
  const [dl2] = await Promise.all([P.waitForEvent('download'), P.click('#exportJson')]);
  const jsonPath = path.join(os.tmpdir(), 'wazifati-export.json');
  await dl2.saveAs(jsonPath);
  check('JSON export', JSON.parse(fs.readFileSync(jsonPath, 'utf8')).jobs.length === n0);
  await P.setInputFiles('#importFile', csvPath);
  await P.waitForTimeout(400);
  check('CSV import skips duplicates', /0 added, \d+ already there/.test(await P.textContent('#trStatus')), await P.textContent('#trStatus'));
  // follow-up notification path: make it due and ask the worker to check
  await P.evaluate(async (id) => { const { tracker } = await chrome.storage.local.get('tracker'); tracker.forEach((j) => { if (j.id === id) j.followUpAt = new Date(Date.now() - 1000).toISOString(); }); await chrome.storage.local.set({ tracker }); }, tr.id);
  await P.evaluate(() => chrome.runtime.sendMessage({ type: 'check-followups' }));
  const tr2 = (await P.evaluate(() => chrome.storage.local.get('tracker'))).tracker.find((j) => j.id === tr.id);
  check('due follow-up triggers notification (notifiedAt stamped)', !!tr2.notifiedAt, JSON.stringify(tr2));

  // ---- Outreach (expand the row, then Email)
  await card.locator('.tr-main').click();
  check('tracker row expands in place (follow-up, notes, actions)', await card.locator('.tr-body').isVisible());
  await P.screenshot({ path: path.join(root, 'store/screenshots/raw/v21-en-tracker.png') });
  await card.locator('.tr-acts button[aria-label^="Write:"]').click(); // v2.2.1: icon-only row action, named by aria-label
  check('Email from tracker opens Outreach with follow-up template', (await P.isVisible('#tab-outreach')) && (await P.inputValue('#orTemplate')) === 'followup' && (await P.inputValue('#orCompany')) === 'Example Co');
  check('template variables filled', (await P.inputValue('#orBody')).includes('Example Co') && (await P.inputValue('#orBody')).includes('Sara Al-Qahtani') && !(await P.inputValue('#orBody')).includes('{'));
  await P.selectOption('#orLang', 'ar');
  await P.screenshot({ path: path.join(root, 'store/screenshots/raw/v21-en-outreach.png') });
  check('Arabic template + RTL textarea', /[\u0600-\u06FF]/.test(await P.inputValue('#orBody')) && (await P.getAttribute('#orBody', 'dir')) === 'rtl');
  await P.fill('#orEmail', 'hr@example.com');
  await P.click('#orGmail');
  await P.waitForSelector('#sheet:not([hidden]) [data-act="send"]');
  const gmSheet = await P.textContent('#sheet');
  check('Gmail: confirm step first (recipient, subject, preview; nothing sent until Send)', gmSheet.includes('hr@example.com') && gmSheet.includes('Example Co') && (await lastOpened()) !== undefined, gmSheet.slice(0, 160));
  await P.click('#sheet [data-act="cancel"]');
  await P.waitForSelector('#sheet', { state: 'hidden' });
  await P.fill('#orPhone', '0551234567');
  await P.click('#orWa');
  await P.waitForSelector('#sheet:not([hidden]) [data-act="send"]');
  check('WhatsApp: confirm step first with the normalised number (+966551234567)', (await P.textContent('#sheet')).includes('+966551234567'));
  await P.click('#sheet [data-act="cancel"]');
  await P.waitForSelector('#sheet', { state: 'hidden' });
  await P.click('#tab-outreach details summary');
  await P.fill('#orMyWa', '966551234567');
  await P.dispatchEvent('#orMyWa', 'change');
  await P.click('#orSummary');
  const wa2 = await lastOpened();
  check('daily summary to own WhatsApp number', /^https:\/\/wa\.me\/966551234567\?text=/.test(wa2) && decodeURIComponent(wa2).includes('Applied today'), wa2.slice(0, 80));
  const mailtoUrl = await P.evaluate(async () => (await import('./js/urls.js')).mailtoUrl({ to: 'a@b.co', subject: 'Hi', body: 'x y' }));
  check('mailto builder', mailtoUrl === 'mailto:a@b.co?subject=Hi&body=x%20y', mailtoUrl);

  // ---- Settings
  await P.click('[data-tab="settings"]');
  await P.screenshot({ path: path.join(root, 'store/screenshots/raw/v21-en-settings.png'), fullPage: true });
  await P.selectOption('#stTheme', 'dark');
  await P.waitForFunction(() => document.documentElement.dataset.theme === 'dark', null, { timeout: 5000 }).catch(() => {});
  check('dark theme applied', (await P.getAttribute('html', 'data-theme')) === 'dark');
  await P.fill('#stGoal', '8');
  await P.dispatchEvent('#stGoal', 'change');
  await P.selectOption('#stLang', 'ar');
  await P.waitForFunction(() => document.documentElement.dir === 'rtl', null, { timeout: 5000 }).catch(() => {});
  check('settings language → Arabic UI + RTL', (await P.getAttribute('html', 'dir')) === 'rtl' && (await P.textContent('[data-tab="settings"]')).includes('الإعدادات'));
  const untranslated = await P.evaluate(() => [...document.querySelectorAll('[data-i18n]')].filter((e) => e.textContent && /^[a-z][A-Za-z]+$/.test(e.textContent.trim()) && e.textContent.trim() === e.dataset.i18n).map((e) => e.dataset.i18n));
  check('no missing translation keys in Arabic UI', untranslated.length === 0, untranslated.join(','));
  const [bk] = await Promise.all([P.waitForEvent('download'), P.click('#stExport')]);
  const bkPath = path.join(os.tmpdir(), 'wazifati-backup.json');
  await bk.saveAs(bkPath);
  const backup = JSON.parse(fs.readFileSync(bkPath, 'utf8'));
  check('full backup export', backup.app === 'wazifati' && backup.data.profile && backup.data.settings.dailyGoal === 8);
  await P.selectOption('#stLang', 'en');

  // ---- Autofill through chrome.scripting (test copy has 127.0.0.1 host permission)
  for (const fixture of ['greenhouse.html', 'lever.html', 'workday.html', 'arabic-form.html']) {
    const F = await ctx.newPage();
    watch(F, fixture);
    await F.goto(`${base}/${fixture}`);
    const res = await P.evaluate(async (url) => {
      const { fillTab } = await import('./js/fill.js');
      const [tab] = await chrome.tabs.query({ url });
      const { profile } = await chrome.storage.local.get('profile');
      return fillTab(tab, profile, { lang: 'en', toast: '{n} fields filled – please review and submit.' });
    }, `${base}/${fixture}`);
    const filledCount = await F.$$eval('[data-wazifati-filled]', (e) => e.length);
    check(`extension autofill via chrome.scripting: ${fixture}`, res.ok && res.filled >= 4 && filledCount === res.filled && !(await F.evaluate(() => window.__submitted)), JSON.stringify(res));
    if (fixture === 'greenhouse.html') check('greenhouse cover letter from default template', (await F.inputValue('#cover_letter_text')).length > 50);
    await F.close();
  }
  // Embedded application form inside an iframe (common for Greenhouse embeds): fills the frame, one toast on top
  {
    const F = await ctx.newPage();
    watch(F, 'embed.html');
    await F.goto(`${base}/embed.html`);
    await F.frameLocator('#app').locator('#first_name').waitFor();
    const res = await P.evaluate(async (url) => {
      const { fillTab } = await import('./js/fill.js');
      const [tab] = await chrome.tabs.query({ url });
      const { profile } = await chrome.storage.local.get('profile');
      return fillTab(tab, profile, { lang: 'en', toast: '{n} fields filled – please review and submit.', toastNone: 'none' });
    }, `${base}/embed.html`);
    const inner = await F.frameLocator('#app').locator('#email').inputValue();
    const toastText = await F.evaluate(() => document.getElementById('wazifati-toast-host')?.shadowRoot.textContent || '');
    check('autofill inside iframe + single summary toast in top frame', res.ok && res.filled >= 6 && inner === 'sara.qahtani@example.com' && toastText.includes(`${res.filled} fields filled`), JSON.stringify(res) + ' ' + toastText);
    await F.close();
  }
  // Blocked board: no injection at all
  const blocked = await P.evaluate(async () => { const { fillTab } = await import('./js/fill.js'); return fillTab({ id: 999999, url: 'https://www.linkedin.com/jobs/view/1' }, {}, {}); });
  check('autofill refuses LinkedIn before injecting', blocked.blocked === true, JSON.stringify(blocked));
  // Side-panel fill button on a page without permission shows the grant button
  await P.click('[data-tab="home"]');
  await P.waitForTimeout(300);
  check('no fillable page open → Fill is disabled and a one-line hint says why', (await P.isDisabled('#bigFill')) && (await P.isVisible('#fillHint')) && (await P.textContent('#fillHint')).length > 5, await P.textContent('#fillHint'));

  // ---- Static pages
  for (const pg of ['onboarding.html', 'help.html', 'privacy.html']) {
    const S = await ctx.newPage();
    watch(S, pg);
    await S.goto(`chrome-extension://${extId}/${pg}`);
    await S.waitForTimeout(300);
    if (await S.$('#langBtn')) { await S.click('#langBtn'); await S.waitForTimeout(100); check(`${pg} language toggle`, (await S.getAttribute('html', 'dir')) === 'rtl'); await S.click('#langBtn'); }
    else check(`${pg} renders`, (await S.textContent('h1')).includes('Privacy'));
    await S.close();
  }

  // ---- Delete all
  // v2.2: no browser dialogs anywhere; delete asks in the panel's own sheet
  let dialogs = 0; P.on('dialog', (d) => { dialogs++; d.dismiss(); });
  await P.click('[data-tab="settings"]');
  await P.click('#stDelete');
  await P.waitForSelector('#sheet:not([hidden]) [data-act="ok"]');
  check('delete all asks in the panel (sheet with Cancel + Delete), no browser dialog', dialogs === 0 && !!(await P.$('#sheet [data-act="cancel"]')));
  await P.click('#sheet [data-act="ok"]');
  await P.waitForTimeout(1200);
  const after = await P.evaluate(() => chrome.storage.local.get(null));
  check('delete all data', !after.profile && !after.tracker, Object.keys(after).join(','));

  // The only tolerated console line is Chrome's network log for the deliberate invalid-board negative test above.
  const EXPECTED = [/Failed to load resource: .*404.*@ https:\/\/api\.lever\.co\/v0\/postings\/nonexistent-company-xyz-123/];
  const unexpected = consoleErrors.filter((e) => !EXPECTED.some((re) => re.test(e)));
  check(`ZERO console errors across extension pages + service worker (${consoleErrors.length - unexpected.length} expected network 404 from the invalid-board negative test)`, unexpected.length === 0, unexpected.join(' | '));
  await ctx.close();
  srv.close();
  fs.rmSync(extDir, { recursive: true, force: true });
}

const t0 = Date.now();
main().catch((e) => { check('e2e crashed', false, e.stack || e.message); }).finally(() => {
  const failed = results.filter((r) => !r.ok);
  console.log(`\nE2E: ${results.length - failed.length}/${results.length} checks passed in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  fs.mkdirSync(path.join(root, 'test-output'), { recursive: true });
  fs.writeFileSync(path.join(root, 'test-output', 'e2e.json'), JSON.stringify(results, null, 2));
  process.exit(failed.length ? 1 : 0);
});
