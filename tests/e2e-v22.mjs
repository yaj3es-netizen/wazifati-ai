// v2.2 end-to-end in the real extension (Chromium, AR dark + EN light): minimal welcome, first run with the Makkah CV,
// guided tour, strict Makkah results from every source (no Riyadh/Jeddah unless "nearby"), filters + alerts, job insights
// (keyword gap, interview prep, duplicate warning), Gmail send with the CV attached and WhatsApp Web send (QR link →
// confirm → sent) against test doubles, one API key field (auto provider/model, AI writes with it), save-from-page,
// dashboard follow-ups without "null", gender switch, no permission prompts, no null/undefined text, no console errors.
// Screenshots → store/screenshots/raw/v22-*.png
import fs from 'node:fs';
import path from 'node:path';
// screenshots: hide transient toasts; in full-page shots also hide the fixed bottom nav (it would float mid-page)
const SHOT_CSS = '#toast{display:none!important}';
const SHOT_CSS_FULL = '#toast{display:none!important} .tabs{display:none!important}';
import { launch, watchErrors, sleep, fx, textProblems, makeChecker, root, LIVE } from './lib.mjs';

const SHOTS = path.join(root, 'store/screenshots/raw');
fs.mkdirSync(SHOTS, { recursive: true });
const { results, check } = makeChecker();
const errors = [];
const t0 = Date.now();

const JOB_PAGE = `<!doctype html><html><head><title>Data Analyst | Makkah Careers</title><script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'JobPosting', title: 'Junior Data Analyst', hiringOrganization: { '@type': 'Organization', name: 'Haramain Analytics' }, jobLocation: { '@type': 'Place', address: { addressLocality: 'Makkah', addressCountry: 'SA' } }, datePosted: new Date().toISOString().slice(0, 10), baseSalary: { '@type': 'MonetaryAmount', currency: 'SAR', value: { '@type': 'QuantitativeValue', minValue: 8000, maxValue: 11000, unitText: 'MONTH' } }, description: '<p>SQL, Power BI and Python. Tableau is a plus.</p>' })}</script></head><body><main><h1>Junior Data Analyst</h1><form><label>Full name <input name="fullname"></label><label>Email <input type="email" name="email"></label><label>Phone <input name="phone"></label></form></main></body></html>`;

async function routeExtras(ctx) {
  await ctx.route('https://careers.haramain-analytics.sa/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: JOB_PAGE }));
  await ctx.route('https://generativelanguage.googleapis.com/**', (r) => {
    const u = r.request().url();
    const auth = r.request().headers().authorization || '';
    if (!auth.includes('AIzaSyTEST')) return r.fulfill({ status: 400, contentType: 'application/json', body: '{"error":{"message":"API key not valid"}}' });
    if (u.endsWith('/models')) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [{ id: 'models/gemini-3.8-pro' }, { id: 'models/gemini-3.5-flash-lite' }, { id: 'models/gemini-3.5-flash' }, { id: 'models/text-embedding-005' }] }) });
    const body = JSON.parse(r.request().postData() || '{}');
    const ar = /Arabic/.test(JSON.stringify(body));
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ choices: [{ message: { content: ar ? 'أنا متحمس للانضمام إلى فريقكم. (مسودة AI)' : `AI draft for ${body.model}: I am keen to join your team.` } }] }) });
  });
}

async function panel(ctx, extId, label, sw) {
  // the side panel runs in its own window here (like the real side panel, it is not the active tab of the browser window)
  const waitPage = ctx.waitForEvent('page', { predicate: (p) => p.url().includes('sidepanel.html') });
  await sw.evaluate(() => chrome.windows.create({ url: chrome.runtime.getURL('sidepanel.html'), type: 'popup', width: 420, height: 860 }));
  const P = await waitPage;
  await P.setViewportSize({ width: 420, height: 860 });
  watchErrors(P, label, errors);
  await P.addInitScript(() => {
    window.__perm = 0;
    const orig = chrome.permissions && chrome.permissions.request;
    if (orig) chrome.permissions.request = (...a) => { window.__perm++; return orig.apply(chrome.permissions, a); };
  });
  await P.reload();
  await P.evaluate(() => { window.__opened = []; chrome.tabs.create = async (o) => { window.__opened.push(o.url); return { id: -1 }; }; });
  return P;
}
const storeOf = (P) => (k) => P.evaluate((key) => chrome.storage.local.get(key).then((x) => x[key]), k);
const fast = (P) => P.evaluate(async () => { const { settings = {} } = await chrome.storage.local.get('settings'); await chrome.storage.local.set({ settings: { ...settings, liGapMs: 0, webGapMs: 0 } }); });

async function flow(lang) {
  const ar = lang === 'ar';
  const L = ar ? 'AR' : 'EN';
  const dark = ar;
  const { ctx, extId, sw, stats } = await launch(`e2e22-${lang}`, ar ? { locale: 'ar-SA', lang: 'ar', dark } : { dark });
  await routeExtras(ctx);
  sw.on('console', (m) => { if (m.type() === 'error') errors.push(`[sw-${lang}] ${m.text()}`); });

  // ---- welcome page (minimal) ----
  let welcome = ctx.pages().find((p) => /onboarding\.html/.test(p.url()));
  if (!welcome) { welcome = await ctx.newPage(); await welcome.goto(`chrome-extension://${extId}/onboarding.html`); }
  await welcome.waitForLoadState('domcontentloaded'); await sleep(300);
  const wWords = await welcome.evaluate(() => document.body.innerText.trim().split(/\s+/).length);
  check(`${L} welcome: minimal page (logo, one line, one button; ${wWords} words)`, wWords <= 30 && (await welcome.$$('button.openPanel:visible')).length === 1 && !(await welcome.$('kbd')), wWords);
  await welcome.screenshot({ path: path.join(SHOTS, `v22-${lang}-0-welcome.png`) , style: SHOT_CSS, animations: 'disabled' });
  await welcome.close();

  // ---- first run ----
  const P = await panel(ctx, extId, `panel-${lang}`, sw);
  const store = storeOf(P);
  await fast(P);
  await P.reload();
  await P.evaluate(() => { window.__opened = []; chrome.tabs.create = async (o) => { window.__opened.push(o.url); return { id: -1 }; }; });
  await P.waitForSelector('#wizard [data-step="1"]:not([hidden])');
  check(`${L} first run: language follows the browser (${ar ? 'Arabic, RTL' : 'English'})`, (await P.getAttribute('html', 'dir')) === (ar ? 'rtl' : 'ltr'));
  const words = await P.evaluate(() => { const c = document.querySelector('#wizard [data-step="1"]').cloneNode(true); c.querySelectorAll('select').forEach((x) => x.replaceWith(document.createTextNode('x'))); document.body.append(c); const w = c.innerText.trim().split(/\s+/).length; c.remove(); return w; });
  check(`${L} first run: short (${words} words), one primary button, no slogan`, words <= 40 && (await P.$$('#wizard [data-step="1"] button.primary:visible')).length === 1 && !/one cv|سيرة واحدة/i.test(await P.textContent('#wizard')), words);
  const cityOpts = await P.$$eval('#wzLoc option', (o) => o.map((x) => x.value));
  check(`${L} first run: no city preselected before the CV, then Saudi cities first (Makkah, Jeddah, Riyadh…), Gulf cities, Remote only`, cityOpts[0] === '-' && cityOpts[1] === 'makkah' && ['jeddah', 'riyadh', 'taif', 'dubai', 'doha', ''].every((x) => cityOpts.includes(x)), cityOpts.slice(0, 6).join(','));
  await P.screenshot({ path: path.join(SHOTS, `v22-${lang}-1-first-run.png`) , style: SHOT_CSS, animations: 'disabled' });
  await P.setInputFiles('#wzCv', fx('cv-makkah.txt'));
  await P.waitForFunction(() => /ok|err/.test(document.querySelector('#wzCvStatus').className), null, { timeout: 20000 });
  check(`${L} first run: Makkah CV read, city pre-selected as Makkah`, (await P.inputValue('#wzLoc')) === 'makkah' && (await P.$eval('#wzCvStatus', (e) => e.classList.contains('ok'))), await P.inputValue('#wzLoc'));
  const prof = await store('profile');
  check(`${L} gender: detected male from CV + first name (عبدالسميع), confidence ≥ 0.8`, prof.genderAuto === 'm' && prof.genderConfidence >= 0.8, JSON.stringify([prof.genderAuto, prof.genderConfidence]));
  const cvFile = await store('cvFile');
  check(`${L} CV file kept on this device for Gmail attachments`, cvFile && cvFile.name === 'cv-makkah.txt' && cvFile.base64.length > 100);
  await P.click('#wzGo');
  await P.waitForSelector('#tab-jobs:not([hidden])', { timeout: 90000 });
  await P.waitForSelector('#tour:not([hidden])', { timeout: 5000 }).catch(() => {});

  // ---- tour ----
  check(`${L} tour: starts after the first search (step 1 of 5)`, (await P.isVisible('#tour')) && /1/.test(await P.textContent('#tourStep')) && /5/.test(await P.textContent('#tourStep')));
  await P.screenshot({ path: path.join(SHOTS, `v22-${lang}-2-tour.png`) , style: SHOT_CSS, animations: 'disabled' });
  const titles = [];
  for (let i = 0; i < 5; i++) { titles.push(await P.textContent('#tourTitle')); if (i === 4) await P.screenshot({ path: path.join(SHOTS, `v22-${lang}-2b-tour-last.png`) , style: SHOT_CSS, animations: 'disabled' }); await P.click('#tourNext'); await sleep(150); }
  check(`${L} tour: 5 distinct steps (results, filters, job page, tracker, AI key), Done closes it and it stays done`, new Set(titles).size === 5 && (await P.isHidden('#tour')) && (await store('tourDone')) === true, titles.join(' | '));
  check(`${L} tour: menu can replay it`, await (async () => { await P.click('#menuBtn'); await P.click('#tourBtn'); const v = await P.isVisible('#tour'); await P.click('#tourSkip'); return v && (await P.isHidden('#tour')); })());

  // ---- results ----
  const rows = await P.$$eval('#jobsList .jrow', (r) => r.map((x) => ({ t: x.querySelector('.t').textContent, meta: x.querySelector('.meta')?.textContent ?? null, src: x.querySelector('.src').textContent })));
  const metas = rows.map((r) => r.meta || '').join('\n');
  check(`${L} results: no empty company line (a hiring post that names no company or place has no meta line at all)`, rows.every((r) => r.meta === null || r.meta.trim().length > 0), rows.filter((r) => r.meta !== null && !r.meta.trim()).map((r) => r.t).join(';'));
  check(`${L} results: many relevant Makkah jobs (${rows.length}) from several sources`, rows.length >= 8 && new Set(rows.map((r) => r.src.split(' · ')[0])).size >= 3, rows.map((r) => `${r.t} | ${r.src}`).join(' ; '));
  check(`${L} results: strict location (no Riyadh, Jeddah or Taif when "nearby" is off; the Veolia Riyadh role is gone)`, !/Riyadh|الرياض|Jeddah|جدة|Taif|الطائف|Veolia/.test(metas), metas);
  check(`${L} results: every row shows its source and when it was posted`, rows.every((r) => r.src.trim().length > 2), rows.map((r) => r.src).join(' ; '));
  check(`${L} results: senior, unrelated and 40-day-old postings filtered out`, !rows.some((r) => /Senior Data Engineer|Housekeeping|Old Posting/.test(r.t + r.meta)));
  check(`${L} results: hiring post from X/LinkedIn found by web search`, rows.some((r) => /(Hiring post|منشور توظيف)/.test(r.src)), rows.map((r) => r.src).join(';'));
  const status = await P.textContent('#jobsWhere');
  check(`${L} results: status names the city and the 15-day window`, (ar ? /مكة المكرمة/.test(status) && /15/.test(status) : /Makkah/.test(status) && /15/.test(status)), status);
  check(`${L} results: "+N in Jeddah & Taif" hint offers nearby cities`, await P.isVisible('#nearbyHint') && /(Jeddah|جدة)/.test(await P.textContent('#nearbyHint')), await P.textContent('#nearbyHint'));
  check(`${L} results: no null/undefined/NaN on screen`, (await textProblems(P)).length === 0, JSON.stringify(await textProblems(P)));
  await P.screenshot({ path: path.join(SHOTS, `v22-${lang}-3-results.png`) , style: SHOT_CSS, animations: 'disabled' });
  const cache = await store('jobsCache');
  check(`${L} results: per-source counts saved with the search`, Object.keys(cache.bySource || {}).length >= 3, JSON.stringify(cache.bySource));

  // ---- filters ----
  await P.click('#filterBtn');
  check(`${L} filters: panel opens with city, posted (default 15 days), level, nearby, remote, exclude, sources`, (await P.isVisible('#filters')) && (await P.inputValue('#fDays')) === '15' && (await P.inputValue('#fCity')) === 'makkah' && (await P.isChecked('#fRemote')) && !(await P.isChecked('#fNearby')));
  await P.screenshot({ path: path.join(SHOTS, `v22-${lang}-3b-filters.png`) , style: SHOT_CSS, animations: 'disabled' });
  await P.check('#fNearby');
  await P.click('#fApply');
  await P.waitForFunction(() => !document.querySelector('#sjRefresh').disabled, null, { timeout: 60000 });
  await sleep(300);
  const metas2 = (await P.$$eval('#jobsList .jrow .meta', (r) => r.map((x) => x.textContent))).join('\n');
  await P.screenshot({ path: path.join(SHOTS, `v22-${lang}-3c-results-nearby.png`), style: SHOT_CSS, animations: 'disabled' });
  check(`${L} filters: "Nearby" adds Jeddah/Taif, still never Riyadh`, /(Jeddah|جدة|Taif|الطائف)/.test(metas2) && !/Riyadh|الرياض/.test(metas2), metas2);
  await P.click('#filterBtn');
  await P.uncheck('#fNearby');
  await P.fill('#fExclude', 'support');
  await P.selectOption('#fDays', '3');
  await P.click('#fApply');
  await P.waitForFunction(() => !document.querySelector('#sjRefresh').disabled, null, { timeout: 60000 });
  await sleep(300);
  const rows3 = await P.$$eval('#jobsList .jrow .t', (r) => r.map((x) => x.textContent));
  check(`${L} filters: exclude words + 3-day window applied`, rows3.length < rows.length && !rows3.some((x) => /support/i.test(x)), rows3.join(';'));
  await P.click('#fAlert').catch(async () => { await P.click('#filterBtn'); await P.click('#fAlert'); });
  await sleep(300);
  const alerts = await store('alerts');
  check(`${L} alerts: "Alert me" saves the search (seeded with current results) and lists it`, alerts?.length === 1 && alerts[0].cityId === 'makkah' && alerts[0].seen.length >= 1 && (await P.$$('#alertsList li')).length === 1);
  await P.click('#filterBtn').catch(() => {});
  if (await P.isVisible('#filters')) { /* already open */ } else await P.click('#filterBtn');
  await P.fill('#fExclude', ''); await P.selectOption('#fDays', '15'); await P.click('#fApply');
  await P.waitForFunction(() => !document.querySelector('#sjRefresh').disabled, null, { timeout: 60000 });
  await sleep(300);

  // ---- job page + insights ----
  const liRows = await P.$$('#jobsList .jrow');
  for (const r of liRows) { if (/LinkedIn/.test(await (await r.$('.src')).textContent())) { await (await r.$('.jrow-main')).click(); break; } }
  await P.waitForSelector('#jobView:not([hidden])');
  await P.waitForFunction(() => document.querySelectorAll('#gapHave .chip, #gapMiss .chip').length > 0 || /(doesn|لا يذكر)/.test(document.querySelector('#gapStatus').textContent), null, { timeout: 20000 });
  const have = await P.$$eval('#gapHave .chip', (c) => c.map((x) => x.textContent));
  const miss = await P.$$eval('#gapMiss .chip', (c) => c.map((x) => x.textContent));
  check(`${L} job page: keyword gap from the job post (on your CV vs missing)`, have.length >= 2 && miss.length >= 1, `${have} | ${miss}`);
  check(`${L} job page: source + posted date line, one primary action`, (await P.textContent('#jvSrc')).length > 4 && (await P.$$('#jobView button.primary:visible')).length === 1);
  await P.screenshot({ path: path.join(SHOTS, `v22-${lang}-4-job.png`), fullPage: true, style: SHOT_CSS_FULL, animations: 'disabled' });
  const skillsBefore = (await store('profile')).skills.length;
  await P.click('#gapMiss .chip');
  check(`${L} job page: tapping a missing skill adds it to the profile`, (await store('profile')).skills.length === skillsBefore + 1);
  await P.click('#insPrepBtn');
  const prep = await P.$$eval('#prepList li', (l) => l.map((x) => x.textContent));
  check(`${L} interview prep: role questions${ar ? ' in masculine Arabic (عرّفنا)' : ''}`, prep.length >= 6 && (!ar || prep.some((q) => q.includes('عرّفنا'))), prep.slice(0, 3).join(' | '));
  await P.screenshot({ path: path.join(SHOTS, `v22-${lang}-4b-prep.png`), fullPage: true, style: SHOT_CSS_FULL, animations: 'disabled' });

  // ---- AI without a key: explains instead of a dead button ----
  await P.click('#prepAi');
  check(`${L} AI button without a key opens a sheet that leads to Settings`, await P.isVisible('#sheet'));
  await P.click('#sheetActions [data-act="go"]');
  await P.waitForSelector('#tab-settings:not([hidden])');
  check(`${L} settings: ONE API key field; provider/model pickers only under Advanced`, (await P.isVisible('#aiKey')) && (await P.$$('#tab-settings input[type=password]:visible')).length === 1 && !(await P.$eval('#tab-settings details.inset', (d) => d.open)));
  await P.fill('#aiKey', 'hello world');
  await P.click('#aiKeySave');
  await P.waitForFunction(() => document.querySelector('#aiKeyStatus').classList.contains('err'));
  check(`${L} settings: a non-key is refused with a plain message`, /(look like|يبدو)/.test(await P.textContent('#aiKeyStatus')), await P.textContent('#aiKeyStatus'));
  await P.fill('#aiKey', 'AIzaSyBAD000000000000000000000000000000');
  await P.click('#aiKeySave');
  await P.waitForFunction(() => document.querySelector('#aiKeyStatus').classList.contains('err') && !/Checking|جارٍ/.test(document.querySelector('#aiKeyStatus').textContent));
  check(`${L} settings: a rejected key says so`, /(accept|يقبل)/.test(await P.textContent('#aiKeyStatus')), await P.textContent('#aiKeyStatus'));
  await P.fill('#aiKey', 'AIzaSyTEST00000000000000000000000000000');
  await P.click('#aiKeySave');
  await P.waitForFunction(() => document.querySelector('#aiKeyStatus').classList.contains('ok'), null, { timeout: 15000 });
  const s1 = await store('settings');
  check(`${L} settings: key recognised as Gemini, cheap model picked automatically (gemini-3.5-flash-lite), shown masked`, s1.aiKey?.provider === 'gemini' && s1.aiKey.model === 'gemini-3.5-flash-lite' && /Gemini/.test(await P.textContent('#aiKeyStatus')) && (await P.getAttribute('#aiKey', 'placeholder')).includes('…'), JSON.stringify(s1.aiKey));
  await P.screenshot({ path: path.join(SHOTS, `v22-${lang}-6-settings.png`), fullPage: true, style: SHOT_CSS_FULL, animations: 'disabled' });

  // ---- apply kit + Gmail send (CV attached, confirm first) ----
  await P.click('.tabs [data-tab="jobs"]');
  await P.click('#jobsList .jrow .jrow-main');
  await P.click('#jvKit');
  await P.waitForSelector('#kit:not([hidden])');
  await P.click('#kitCoverAi');
  await P.waitForFunction(() => /AI|مسودة/.test(document.querySelector('#kitCover').value), null, { timeout: 15000 });
  check(`${L} AI: cover letter written with the saved key (${ar ? 'Arabic prompt' : 'model gemini-3.5-flash-lite'})`, ar ? /متحمس/.test(await P.inputValue('#kitCover')) : /gemini-3.5-flash-lite/.test(await P.inputValue('#kitCover')), await P.inputValue('#kitCover'));
  await P.fill('#kitTo', 'hr@makkah-dev.sa');
  await P.click('#kitGmail');
  await P.waitForSelector('#sheet:not([hidden])');
  const sheetText = await P.textContent('#sheet');
  check(`${L} Gmail: confirm sheet shows recipient, subject and the CV attachment before sending`, sheetText.includes('hr@makkah-dev.sa') && sheetText.includes('cv-makkah.txt'), sheetText.slice(0, 200));
  await P.screenshot({ path: path.join(SHOTS, `v22-${lang}-5-gmail-confirm.png`) , style: SHOT_CSS, animations: 'disabled' });
  await P.click('#sheetActions [data-act="send"]');
  await P.waitForFunction(() => /(sent|أُرسل)/i.test(document.querySelector('#kitStatus').textContent) || document.querySelector('#kitStatus').classList.contains('err'), null, { timeout: 45000 });
  const gm = await ctx.newPage(); await gm.goto('https://mail.google.com/mail/u/0/'); const sent = await gm.evaluate(() => JSON.parse(localStorage.getItem('gmail-sent') || 'null')); await gm.close();
  check(`${L} Gmail: email sent from the signed-in Gmail with the CV attached`, sent && sent.to === 'hr@makkah-dev.sa' && sent.files.some((f) => f.name === 'cv-makkah.txt') && sent.body.length > 40, JSON.stringify(sent).slice(0, 300) + ' | ' + (await P.textContent('#kitStatus')));
  await P.click('#kitApplied');
  await P.click('#kitClose');
  await sleep(200);
  check(`${L} duplicate warning: the job page now says you already applied`, await P.isVisible('#jvDup'), await P.textContent('#jvDup'));

  // ---- WhatsApp: hiring post → contact → link once (QR) → confirm → sent ----
  await P.click('#jvBack');
  const postRow = await P.$$('#jobsList .jrow');
  let opened = false;
  for (const r of postRow) { if (/(Hiring post|منشور توظيف)/.test(await r.textContent())) { await (await r.$('.jrow-main')).click(); opened = true; break; } }
  check(`${L} hiring post: contact button shown (phone found in the post)`, opened && (await P.isVisible('#jvContact')));
  await P.click('#jvContact');
  await P.waitForSelector('#tab-outreach:not([hidden])');
  check(`${L} messages: number + recruiter message prefilled from the post`, /(966|05)/.test(await P.inputValue('#orPhone')) && (await P.inputValue('#orBody')).length > 40, await P.inputValue('#orPhone'));
  await sleep(600);
  await P.screenshot({ path: path.join(SHOTS, `v22-${lang}-7-messages.png`), fullPage: true, style: SHOT_CSS_FULL, animations: 'disabled' });
  check(`${L} messages: WhatsApp and Gmail status shown (Gmail signed in)`, /(test.user@gmail.com|تم تسجيل الدخول)/.test(await P.textContent('#gmState')) || /test.user/.test(await P.textContent('#gmState')), await P.textContent('#gmState'));
  await P.click('#orWa');
  await P.waitForSelector('#sheet:not([hidden])');
  await P.click('#sheetActions [data-act="send"]');
  await P.waitForFunction(() => document.querySelector('#sheetTitle').textContent && document.querySelector('#sheetActions [data-act="retry"]'), null, { timeout: 40000 });
  check(`${L} WhatsApp: first send asks to link once with the QR code (in-panel sheet, no pop-up)`, await P.isVisible('#sheetActions [data-act="retry"]'));
  const waPage = ctx.pages().find((p) => p.url().startsWith('https://web.whatsapp.com'));
  await waPage.evaluate(() => window.__link && window.__link());
  await sleep(800);
  await P.click('#sheetActions [data-act="retry"]');
  await P.waitForFunction(() => /(sent|أُرسلت)/i.test(document.querySelector('#orStatus').textContent) || document.querySelector('#orStatus').classList.contains('err'), null, { timeout: 40000 });
  const waSent = await waPage.evaluate(() => JSON.parse(localStorage.getItem('wa-sent') || '[]'));
  check(`${L} WhatsApp: message sent to the recruiter's number (from the post) after confirmation`, waSent.length === 1 && ['966551234567', '966557654321'].includes(waSent[0].phone) && waSent[0].text.length > 40 && !/We are hiring|on X:/.test(waSent[0].text), JSON.stringify(waSent) + ' | ' + (await P.textContent('#orStatus')));
  check(`${L} WhatsApp: ${ar ? 'Arabic message that reads right for any sender (وأرغب في التقديم, no merged or mismatched forms)' : 'English message'}`, ar ? (waSent[0]?.text.includes('وأرغب في التقديم') && !/مهتمة|\/ة/.test(waSent[0]?.text || '')) : /I'd like to apply/.test(waSent[0]?.text || ''), waSent[0]?.text);
  await P.evaluate(() => chrome.runtime.sendMessage({ type: 'wa-status' })).then((r) => check(`${L} WhatsApp: status reads "linked" afterwards`, r.state === 'ready', JSON.stringify(r)));

  // ---- save from a job page + fill ----
  const jobTab = await ctx.newPage();
  await jobTab.goto('https://careers.haramain-analytics.sa/jobs/1');
  await jobTab.bringToFront();
  await P.click('.tabs [data-tab="home"]');
  await P.waitForFunction(() => !document.querySelector('#pageCard').hidden, null, { timeout: 8000 }).catch(() => {});
  check(`${L} save from page: Home reads the open job posting (schema.org JobPosting)`, (await P.isVisible('#pageCard')) && /Junior Data Analyst/.test(await P.textContent('#pageTitle')), await P.textContent('#pageTitle'));
  check(`${L} fill: enabled on the application page, no red errors`, !(await P.isDisabled('#bigFill')) && (await P.isHidden('#fillHint')) && !(await P.$('#home .status.err')));
  await P.click('#pageSave');
  await sleep(300);
  const tr = await store('tracker');
  const savedJob = tr.find((j) => j.title === 'Junior Data Analyst');
  check(`${L} save from page: saved with company, location and salary`, savedJob && savedJob.company === 'Haramain Analytics' && /Makkah/.test(savedJob.location) && /8000/.test(savedJob.salary), JSON.stringify(savedJob));
  await P.click('#bigFill');
  await P.waitForFunction(() => /\d/.test(document.querySelector('#homeStatus').textContent), null, { timeout: 10000 }).catch(() => {});
  check(`${L} fill: form on the job page filled (no permission prompt)`, /\d/.test(await P.textContent('#homeStatus')) && (await jobTab.inputValue('input[name=email]')) === 'abdulsamee.b@example.com', await P.textContent('#homeStatus'));
  const ctxSave = await P.evaluate(async () => { const [tab] = await chrome.tabs.query({ url: 'https://careers.haramain-analytics.sa/*' }); return chrome.runtime.sendMessage({ type: 'save-tab', tabId: tab.id }); });
  check(`${L} context menu "Save job to Wazifati" path: recognises the job is already saved`, ctxSave.ok && ctxSave.added === false, JSON.stringify(ctxSave));
  await jobTab.close();
  // a page that is not a job application: neutral hint, no error
  await P.evaluate(async () => { await chrome.tabs.update((await chrome.tabs.query({ active: true, currentWindow: true }))[0]?.id, {}).catch(() => {}); });

  // ---- gender switch ----
  await P.click('.tabs [data-tab="profile"]');
  await P.click('#genderSeg [data-gender="female"]');
  await sleep(200);
  if (ar) {
    const txt = await P.evaluate(() => document.querySelector('[data-i18n="ocSub"]').textContent);
    check('AR gender: switching to female re-renders Arabic copy (أضيفي … واختاري)', txt.includes('أضيفي') && txt.includes('واختاري'), txt);
    const letter = await P.evaluate(async () => { const m = await import(chrome.runtime.getURL('js/outreach.js')); const { profile } = await chrome.storage.local.get('profile'); return m.renderTemplate('application', 'ar', profile, { title: 'محلل بيانات', company: 'X' }, '').body; });
    check('AR gender: generated letter uses the feminine form (مستعدة، شاكرةً) and no slash forms', letter.includes('مستعدة') && letter.includes('شاكرةً') && !/\/ة/.test(letter), letter);
  } else check('EN gender: choice saved in the profile', (await store('profile')).gender === 'female');
  await P.click('#genderSeg [data-gender="male"]');

  // ---- alerts in the background ----
  const alertRun = await P.evaluate(() => chrome.runtime.sendMessage({ type: 'run-alerts', force: true }));
  check(`${L} alerts: background check runs headless (service worker) and reports new jobs`, alertRun.ok && alertRun.checked === 1 && Number.isFinite(alertRun.fresh), JSON.stringify(alertRun));

  // ---- dashboard ----
  const D = await ctx.newPage();
  watchErrors(D, `dash-${lang}`, errors);
  await D.goto(`chrome-extension://${extId}/dashboard.html`);
  await sleep(600);
  const dText = await D.evaluate(() => document.body.innerText);
  check(`${L} dashboard: follow-ups listed without "nullnull" or raw values`, /(Follow-ups|المتابعات)/.test(dText) && !/null|undefined|NaN/.test(dText) && (await textProblems(D)).length === 0, (await textProblems(D)).join(';'));
  await D.screenshot({ path: path.join(SHOTS, `v22-${lang}-8-dashboard.png`), fullPage: true, style: SHOT_CSS_FULL, animations: 'disabled' });
  const write = await D.$('.write-btn');
  if (write) {
    await write.click();
    await sleep(400);
    check(`${L} dashboard: "Write" hands the follow-up to the side panel's Messages (no Gmail pop-up tab)`, await P.isVisible('#tab-outreach') && (await P.inputValue('#orTemplate')) === 'followup', await P.inputValue('#orTemplate'));
  } else check(`${L} dashboard: follow-up row present`, false, 'no .write-btn');
  await D.close();

  check(`${L} permissions: no permission prompt was requested anywhere in the flow`, (await P.evaluate(() => window.__perm)) === 0);
  check(`${L} network: LinkedIn, Google, WhatsApp, Gmail, remote and company sources all used (${JSON.stringify(stats)})`, stats.linkedin > 0 && stats.google > 0 && stats.wa > 0 && stats.gmail > 0 && stats.remote > 0 && stats.ats > 0);
  await ctx.close();
}

await flow('ar');
await flow('en');
const relevant = errors.filter((e) => !/Failed to load resource/.test(e));
check('no unexpected console errors (side panel, dashboard, service worker)', relevant.length === 0, relevant.join('\n'));
const failed = results.filter((r) => !r.ok);
fs.mkdirSync(path.join(root, 'test-output'), { recursive: true });
fs.writeFileSync(path.join(root, 'test-output', 'e2e-v22.json'), JSON.stringify(results, null, 2));
console.log(`\nE2E-v22: ${results.length - failed.length}/${results.length} checks passed in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
process.exit(failed.length ? 1 : 0);
