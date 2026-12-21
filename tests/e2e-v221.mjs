// v2.2.1 end-to-end in the real extension (Chromium, AR dark + EN light, Riyadh time zone): the local sources for Makkah
// (Mourjan, Telegram channels, Tanqeeb, Naukrigulf, Bayt) served from the pages the sourcing lab saved on 2026-12-19
// (dates moved so the jobs keep their age). Checks: the Makkah strict and Nearby counts equal what the same pipeline
// computes in Node from the same pages; nothing outside Makkah when Nearby is off; Tanqeeb's bot check → one inactive tab
// (no window, closed again) whose list lands in the results, then a "checking" note on the next search; Bayt's toggle and
// its "open bayt.com once" link; settings switches; no empty company line; English outreach never carries the Arabic name;
// dashboard time on the local clock; alerts never open a tab. Screenshots → store/screenshots/raw/v221-*.png
import fs from 'node:fs';
import path from 'node:path';
import { launch, watchErrors, sleep, textProblems, makeChecker, root, EXT, localPage, LIVE, startTanqeebTabServer } from './lib.mjs';

const SHOTS = path.join(root, 'store/screenshots/raw');
fs.mkdirSync(SHOTS, { recursive: true });
const SHOT_CSS = '#toast{display:none!important}';
const SHOT_CSS_FULL = '#toast{display:none!important} .tabs{display:none!important}';
const { results, check } = makeChecker();
const errors = [];
const t0 = Date.now();
const { runSearch } = await import(path.join(EXT, 'js/search.js'));
const { memoryStore } = await import(path.join(EXT, 'js/local-search.js'));

const KEYWORDS = ['محاسب', 'Accountant', 'كاشير', 'Cashier', 'سائق', 'Driver', 'مبيعات', 'Sales', 'مندوب', 'باريستا', 'Barista', 'فني', 'Technician', 'مشرف', 'Supervisor', 'سكرتير', 'Receptionist']
  .map((term, i) => ({ term, on: true, source: i % 2 ? 'cv' : 'dictionary' }));
const SKILLS = ['Excel', 'SAP', 'خدمة العملاء'];
const PROFILE = { name: 'محمد عبدالله العتيبي', firstName: 'محمد', lastName: 'عبدالله العتيبي', email: 'm.otaibi@example.com', phone: '+966501234567', city: 'مكة المكرمة', degree: 'بكالوريوس محاسبة', university: 'جامعة أم القرى', graduationYear: '2024', skills: SKILLS, gender: 'male' };
const LOCAL_ONLY = { boards: false, linkedin: false, remoteApis: false, web: false, mourjan: true, telegram: true, tanqeeb: true, naukrigulf: true, bayt: false };
const BAYT_CHALLENGE = '<!doctype html><html><head><title>Just a moment...</title></head><body><div id="cf-chl-widget"></div><script src="https://challenges.cloudflare.com/turnstile/v0/api.js"></script></body></html>';

// What the warm-up tab's in-page scrape returns for TANQEEB_TAB_HTML (lib.mjs), as Chromium renders it
const TANQEEB_ITEMS = [
  { url: 'https://saudi.tanqeeb.com/jobs-in-saudi/all/jobs/021575669.html', title: 'Sales and Marketing Manager', company: 'Altopaz Holding', text: 'Full TimeLinkedIn\nSales and Marketing Manager\nOn-site - Saudi - Makkah\n3 hours ago\nAltopaz Holding', promoted: false },
  { url: 'https://saudi.tanqeeb.com/jobs-in-saudi/all/jobs/021575670.html', title: 'محاسب عام', company: 'Confidential', text: 'Full TimeTanqeeb.com\nمحاسب عام\nOn-site - Saudi - Makkah\n5 hours ago\nConfidential', promoted: false },
];
/** The same search computed in Node from the same saved pages. warm: the warm-up tab's items (first search only). */
async function expected({ cityId, nearby, sources, warm = false }) {
  const fetchImpl = async (url) => {
    const page = /mourjan\.com|t\.me\//.test(url) ? localPage(url) : null;
    if (page !== null) return { ok: true, status: 200, text: async () => page };
    if (/tanqeeb/.test(url)) return { ok: true, status: 202, text: async () => '' };
    if (/bayt\.com/.test(url)) return { ok: false, status: 403, text: async () => BAYT_CHALLENGE };
    if (/mourjan|t\.me/.test(url)) return { ok: true, status: 200, text: async () => '<html><body></body></html>' };
    return { ok: true, status: 200, text: async () => '<html><head><title>Job</title></head><body>stub</body></html>' };
  };
  return runSearch({ cityId, nearby, remote: false, remoteScope: 'any', days: 15, keywords: KEYWORDS, skills: SKILLS, exclude: [], level: 'any', sources, fetchImpl, localGapMs: 0, localStore: memoryStore(), localWarmup: warm ? async () => ({ ok: true, items: TANQEEB_ITEMS }) : null });
}

async function panel(ctx, extId, label, sw) {
  const waitPage = ctx.waitForEvent('page', { predicate: (p) => p.url().includes('sidepanel.html') });
  await sw.evaluate(() => chrome.windows.create({ url: chrome.runtime.getURL('sidepanel.html'), type: 'popup', width: 420, height: 860 }));
  const P = await waitPage;
  await P.setViewportSize({ width: 420, height: 860 });
  watchErrors(P, label, errors);
  await P.evaluate(() => { window.__opened = []; chrome.tabs.create = async (o) => { window.__opened.push(o.url); return { id: -1 }; }; });
  return P;
}
const storeOf = (P) => (k) => P.evaluate((key) => chrome.storage.local.get(key).then((x) => x[key]), k);
const waitSearch = async (P) => { await sleep(300); await P.waitForFunction(() => !document.querySelector('#sjRefresh').disabled, null, { timeout: 110000 }); await sleep(400); };
const countOf = async (P) => Number(((await P.textContent('#jobsStatus')).match(/\d[\d,]*/) || ['-1'])[0].replace(/,/g, ''));

async function flow(lang) {
  const ar = lang === 'ar';
  const L = ar ? 'AR' : 'EN';
  const tq = await startTanqeebTabServer(); // the warm-up tab's Tanqeeb (see lib.mjs)
  const { ctx, extId, sw, stats } = await launch(`e2e221-${lang}`, { ...(ar ? { locale: 'ar-SA', lang: 'ar', dark: true } : {}), local: 'fixtures', timezoneId: 'Asia/Riyadh', tanqeebTabPort: tq.port });
  sw.on('console', (m) => { if (m.type() === 'error') errors.push(`[sw-${lang}] ${m.text()}`); });
  await ctx.route('https://www.bayt.com/**', (r) => r.fulfill({ status: 403, contentType: 'text/html', body: BAYT_CHALLENGE }));
  for (const p of ctx.pages()) if (/onboarding\.html/.test(p.url())) await p.close();
  // seed a set-up user (the first run is covered by the other suites): Makkah, local sources only, fast paging
  await sw.evaluate(async ({ PROFILE, KEYWORDS, LOCAL_ONLY, lang }) => {
    await chrome.storage.local.set({ schemaVersion: 4, onboardingDone: true, tourDone: true, profile: PROFILE, keywords: KEYWORDS, settings: { lang, theme: 'system', localGapMs: 0, liGapMs: 0, webGapMs: 0 },
      search: { cityId: 'makkah', nearby: false, remote: false, remoteScope: 'any', days: 15, level: 'any', levelSetByUser: true, exclude: [], sources: LOCAL_ONLY } });
    self.__tabsMade = []; self.__winsMade = 0;
    chrome.tabs.onCreated.addListener((t) => self.__tabsMade.push({ active: t.active, url: t.pendingUrl || t.url || '', windowId: t.windowId }));
    chrome.windows.onCreated.addListener(() => { self.__winsMade++; });
  }, { PROFILE, KEYWORDS, LOCAL_ONLY, lang });
  const P = await panel(ctx, extId, `panel-${lang}`, sw);
  const store = storeOf(P);
  await P.reload();
  await P.evaluate(() => { window.__opened = []; chrome.tabs.create = async (o) => { window.__opened.push(o.url); return { id: -1 }; }; });
  await P.waitForSelector('#home:not([hidden]), #tab-jobs:not([hidden])', { timeout: 15000 });
  await sw.evaluate(() => { self.__winsMade = 0; }); // the side panel's own window does not count
  const winsBefore = await sw.evaluate(() => chrome.windows.getAll().then((w) => w.length));
  const tabsBefore = await sw.evaluate(() => self.__tabsMade.length);

  // ---- Makkah, strict ----
  await P.click('.tabs [data-tab="jobs"]');
  await P.click('#sjRefresh');
  await waitSearch(P);
  const strictUi = await countOf(P);
  const cache1 = await store('jobsCache');
  const exp1 = await expected({ cityId: 'makkah', nearby: false, sources: LOCAL_ONLY, warm: true });
  const tq1 = cache1.bySource?.tanqeeb || 0;
  check(`${L} Makkah strict: ${strictUi} jobs = ${exp1.ranked.length} computed in Node from the same pages and the warm-up tab's list`, strictUi > 150 && strictUi === exp1.ranked.length && tq1 === (exp1.bySource.tanqeeb || 0), JSON.stringify({ strictUi, node: exp1.ranked.length, tq1, ui: cache1.bySource, nodeBy: exp1.bySource }));
  check(`${L} Makkah strict: Mourjan, Telegram and Tanqeeb all in the results`, cache1.bySource.mourjan > 40 && cache1.bySource.telegram > 100 && tq1 >= 1, JSON.stringify(cache1.bySource));
  check(`${L} Makkah strict: every result is in Makkah by its own text (no Jeddah, Taif, Riyadh, no "unclear")`, cache1.ranked.every((j) => j.match.where === 'city' && j.location === 'Makkah'), JSON.stringify(cache1.ranked.find((j) => j.match.where !== 'city' || j.location !== 'Makkah')));
  const metas = await P.$$eval('#jobsList .jrow', (r) => r.map((x) => (x.querySelector('.meta') ? x.querySelector('.meta').textContent : null)));
  check(`${L} rows: no Jeddah, Taif or Riyadh on screen`, !metas.some((m) => m && /Jeddah|جدة|Taif|الطائف|Riyadh|الرياض/.test(m)), metas.filter((m) => m && /Jeddah|جدة|Taif|الطائف|Riyadh|الرياض/.test(m)).slice(0, 3).join(';'));
  check(`${L} rows: no empty company line (rows with neither company nor place have no meta line)`, metas.every((m) => m === null || m.trim().length > 0) && metas.length >= 150, metas.filter((m) => m !== null && !m.trim()).length);
  const srcs = await P.$$eval('#jobsList .jrow .src', (r) => r.map((x) => x.textContent));
  check(`${L} rows: local sources labelled in the UI language`, ar ? srcs.some((s) => /مرجان/.test(s)) && srcs.some((s) => /تيليجرام/.test(s)) && !srcs.some((s) => /Mourjan|Telegram/.test(s)) : srcs.some((s) => /Mourjan/.test(s)) && srcs.some((s) => /Telegram/.test(s)), srcs.slice(0, 4).join(';'));
  check(`${L} rows: "+N in Jeddah & Taif" hint offers nearby cities`, (await P.isVisible('#nearbyHint')) && /(Jeddah|جدة)/.test(await P.textContent('#nearbyHint')), await P.textContent('#nearbyHint'));
  // the warm-up: one inactive tab in the existing normal window, no window, closed again
  const made = await sw.evaluate(() => self.__tabsMade);
  const tqTabs = made.slice(tabsBefore).filter((t) => /tanqeeb/.test(t.url));
  check(`${L} Tanqeeb warm-up: one inactive tab, no new window, tab closed afterwards`, tqTabs.length === 1 && tqTabs.every((t) => t.active === false) && (await sw.evaluate(() => self.__winsMade)) === 0 && (await sw.evaluate(() => chrome.windows.getAll().then((w) => w.length))) === winsBefore && (await sw.evaluate(() => chrome.tabs.query({ url: 'https://saudi.tanqeeb.com/*' }).then((t) => t.length))) === 0, JSON.stringify({ tqTabs, wins: winsBefore }));
  check(`${L} Tanqeeb: extension fetches carry the WAF challenge, the warm-up loads the list once`, stats.tanqeeb >= 1 && tq.hits === 1 && stats.mourjan >= 10 && stats.telegram >= 40, JSON.stringify({ ...stats, tabHits: tq.hits }));
  const st1 = await store('sourceState');
  check(`${L} fetch state saved (Mourjan/Telegram last seen, Tanqeeb warmed by the DOM route)`, st1.mourjan.lastSeen['makkah:ar'] > 0 && Object.keys(st1.telegram.lastSeen).length >= 9 && st1.tanqeeb.lastStatus === 'dom', JSON.stringify(st1).slice(0, 300));
  check(`${L} results: no null/undefined/NaN on screen`, (await textProblems(P)).length === 0, JSON.stringify(await textProblems(P)));
  await P.screenshot({ path: path.join(SHOTS, `v221-${lang}-1-makkah.png`), style: SHOT_CSS, animations: 'disabled' });

  // ---- Makkah + Nearby (incremental: Makkah pages stop at the last ad seen) ----
  const reqBefore = { mourjan: stats.mourjan, telegram: stats.telegram };
  await P.click('#filterBtn');
  await P.check('#fNearby');
  await P.click('#fApply');
  await waitSearch(P);
  const nearUi = await countOf(P);
  const cache2 = await store('jobsCache');
  const exp2 = await expected({ cityId: 'makkah', nearby: true, sources: LOCAL_ONLY });
  const w2 = {}; exp2.ranked.forEach((j) => { w2[j.match.where] = (w2[j.match.where] || 0) + 1; });
  check(`${L} Makkah + Nearby: ${nearUi} jobs = ${exp2.ranked.length} computed from the saved pages (Tanqeeb now reports its check)`, nearUi === exp2.ranked.length && !cache2.bySource?.tanqeeb && nearUi > strictUi * 2, JSON.stringify({ nearUi, node: exp2.ranked.length, w2, ui: cache2.bySource }));
  check(`${L} Makkah + Nearby: Makkah first, then Jeddah/Taif, then city-channel posts with no city; never Riyadh`, w2.nearby > 500 && cache2.ranked.slice(0, 50).every((j) => j.match.where === 'city') && !cache2.ranked.some((j) => /Riyadh/.test(j.location)), JSON.stringify(w2));
  check(`${L} incremental: Telegram re-read only its newest pages (${stats.telegram - reqBefore.telegram} requests for 9 channels)`, stats.telegram - reqBefore.telegram <= 18, stats.telegram - reqBefore.telegram);
  check(`${L} Tanqeeb: second search inside 30 min → no second tab, a quiet "checking" note instead`, (await sw.evaluate(() => self.__tabsMade.filter((t) => /tanqeeb/.test(t.url)).length)) === 1 && (await P.isVisible('#localNote')) && /(Tanqeeb|تنقيب)/.test(await P.textContent('#localNoteText')), await P.textContent('#localNoteText'));
  await P.screenshot({ path: path.join(SHOTS, `v221-${lang}-2-makkah-nearby.png`), style: SHOT_CSS, animations: 'disabled' });
  await P.click('#filterBtn');
  await P.uncheck('#fNearby');
  await P.click('#fApply');
  await waitSearch(P);

  // ---- a Telegram job: apply link, contact → English message without Arabic name/degree ----
  const srcList = await P.$$eval('#jobsList .jrow .src', (r) => r.map((x) => x.textContent));
  const openTelegram = async (want) => {
    for (let i = 0; i < srcList.length; i++) {
      if (!/(Telegram|تيليجرام)/.test(srcList[i])) continue;
      await P.locator('#jobsList .jrow .jrow-main').nth(i).click();
      await P.waitForSelector('#jobView:not([hidden])');
      if (await P.isVisible(want)) return true;
      await P.click('#jvBack');
      await P.waitForSelector('#tab-jobs:not([hidden])');
    }
    return false;
  };
  const withLink = await openTelegram('#jvApply');
  check(`${L} Telegram job: page shows "Apply link" for a post with its own apply link`, withLink);
  if (withLink) {
    await P.click('#jvApply');
    const last = await P.evaluate(() => window.__opened.slice(-1)[0] || '');
    check(`${L} Telegram job: "Apply link" opens the post's own link (not the channel post)`, last.startsWith('https://') && !/t\.me\/(?:s\/)?[A-Za-z_]+\/\d+$/.test(last), last);
    await P.screenshot({ path: path.join(SHOTS, `v221-${lang}-3-telegram-job.png`), fullPage: true, style: SHOT_CSS_FULL, animations: 'disabled' });
    await P.click('#jvBack');
    await P.waitForSelector('#tab-jobs:not([hidden])');
  }
  const withContact = await openTelegram('#jvContact');
  check(`${L} Telegram job: "Contact" shown for a post with a phone or email`, withContact);
  if (withContact) {
    await P.click('#jvContact');
    await P.waitForSelector('#tab-outreach:not([hidden])');
    check(`${L} contact: number or email from the post prefilled`, /\d{9}/.test(await P.inputValue('#orPhone')) || /@/.test(await P.inputValue('#orEmail')), `${await P.inputValue('#orPhone')} ${await P.inputValue('#orEmail')}`);
    await P.selectOption('#orLang', 'en');
    await P.dispatchEvent('#orLang', 'change');
    await sleep(300);
    const body = await P.inputValue('#orBody');
    // the role keeps the post's own title (an Arabic post stays Arabic there); the sender's name and degree are English
    check(`${L} outreach in English: name and degree in English (no محمد عبدالله العتيبي, no بكالوريوس)`, body.length > 40 && /Mohammed Abdullah Alotaibi/.test(body) && /Bachelor's degree in Accounting/.test(body) && !/محمد|العتيبي|بكالوريوس|جامعة/.test(body), body.slice(0, 400));
    await P.selectOption('#orLang', 'ar');
    await P.dispatchEvent('#orLang', 'change');
    await sleep(200);
    check(`${L} outreach in Arabic keeps the Arabic name`, /محمد/.test(await P.inputValue('#orBody')), (await P.inputValue('#orBody')).slice(0, 200));
  }

  // ---- settings: local source switches (Bayt opt-in, Telegram off/on) ----
  await P.click('.tabs [data-tab="settings"]');
  await P.waitForSelector('#tab-settings:not([hidden])');
  const sw0 = await P.$$eval('#stLocalGroup input', (i) => i.map((x) => [x.id, x.checked]));
  check(`${L} settings: local sites group with 5 source switches (Bayt off by default) + background tab switch (on)`, JSON.stringify(sw0) === JSON.stringify([['stSrcMourjan', true], ['stSrcTelegram', true], ['stSrcTanqeeb', true], ['stSrcNaukrigulf', true], ['stSrcBayt', false], ['stLocalWarmup', true]]), JSON.stringify(sw0));
  await P.evaluate(() => document.querySelector('#stLocalGroup').scrollIntoView({ block: 'center' }));
  await sleep(200);
  await P.screenshot({ path: path.join(SHOTS, `v221-${lang}-4-settings-local.png`), style: SHOT_CSS, animations: 'disabled' });
  await P.click('#stSrcBayt');
  await P.click('#stSrcTelegram');
  await sleep(200);
  const s3 = (await store('search')).sources;
  check(`${L} settings: switches save into the search sources`, s3.bayt === true && s3.telegram === false && s3.mourjan === true, JSON.stringify(s3));
  await P.click('.tabs [data-tab="jobs"]');
  await P.click('#sjRefresh');
  await waitSearch(P);
  const cache3 = await store('jobsCache');
  check(`${L} Telegram off → no Telegram jobs; Bayt on → "open bayt.com once" link (never opened by itself)`, !cache3.bySource.telegram && (await P.isVisible('#baytOpen')) && /(bayt|بيت)/i.test(await P.textContent('#localNoteText')) && !(await sw.evaluate(() => self.__tabsMade.some((t) => /bayt\.com/.test(t.url) && t.active))), JSON.stringify({ by: cache3.bySource, note: await P.textContent('#localNoteText') }));
  await P.click('#baytOpen');
  check(`${L} Bayt link opens bayt.com in a tab the user asked for`, /bayt\.com/.test(await P.evaluate(() => window.__opened.slice(-1)[0] || '')));
  await P.click('.tabs [data-tab="settings"]');
  await P.click('#stSrcTelegram');
  await P.click('#stSrcBayt');
  await sleep(200);
  check(`${L} settings: switches back`, (await store('search')).sources.telegram === true && (await store('search')).sources.bayt === false);

  // ---- v2.2.2: a local site that does not answer → one short note, no warm-up tab, the other sources still listed ----
  const downRoute = (r) => r.abort('connectionfailed');
  await ctx.route('https://www.naukrigulf.com/**', downRoute);
  const tabsBeforeDown = await sw.evaluate(() => self.__tabsMade.length);
  await P.click('.tabs [data-tab="jobs"]');
  await P.click('#sjRefresh');
  await waitSearch(P);
  const noteDown = (await P.isVisible('#localNote')) ? await P.textContent('#localNoteText') : '';
  const cache4 = await store('jobsCache');
  check(`${L} v2.2.2 Naukrigulf down → one short "didn’t respond" note, no warm-up tab, other sources still shown`, (ar ? /تعذّر الوصول إلى (Naukrigulf|نوكري)/ : /Naukrigulf didn’t respond\./).test(noteDown) && cache4.local?.naukrigulf?.status === 'error' && (await sw.evaluate(() => self.__tabsMade.length)) === tabsBeforeDown && cache4.bySource.mourjan > 0 && (await countOf(P)) > 0, JSON.stringify({ noteDown, local: cache4.local }));
  await ctx.unroute('https://www.naukrigulf.com/**', downRoute);

  // ---- alerts never open a tab ----
  const tabsBeforeAlert = await sw.evaluate(() => self.__tabsMade.length);
  await sw.evaluate(() => chrome.storage.local.get('sourceState').then(({ sourceState }) => chrome.storage.local.set({ sourceState: { ...sourceState, tanqeeb: { warmedAt: 0 } } }))); // the 30-min gap would hide a warm-up
  const alertRun = await P.evaluate(() => chrome.runtime.sendMessage({ type: 'run-alerts', force: true }));
  check(`${L} alerts: background check runs with the local sources and opens no tab or window`, alertRun.ok && alertRun.checked === 1 && (await sw.evaluate(() => self.__tabsMade.length)) === tabsBeforeAlert && (await sw.evaluate(() => self.__winsMade)) === 0, JSON.stringify(alertRun));

  // ---- dashboard: "from your search" on the local clock ----
  const D = await ctx.newPage();
  watchErrors(D, `dash-${lang}`, errors);
  await D.goto(`chrome-extension://${extId}/dashboard.html`);
  await D.click('#tabMatches').catch(() => {});
  await sleep(600);
  const at = (await store('jobsCache')).at;
  const riyadh = new Date(new Date(at).getTime() + 3 * 3600e3).toISOString().slice(11, 16);
  const shown = await D.textContent('#matchesAt');
  check(`${L} dashboard: "from your search" time is local (Riyadh ${riyadh}, not UTC ${at.slice(11, 16)})`, shown.includes(riyadh), shown);
  check(`${L} dashboard: no raw values`, (await textProblems(D)).length === 0, (await textProblems(D)).join(';'));
  await D.close();

  check(`${L} internet: every local site was answered by the test doubles (no live requests)`, LIVE || (stats.mourjan > 0 && stats.telegram > 0));
  await ctx.close();
  await tq.close();
}

await flow('ar');
await flow('en');
const relevant = errors.filter((e) => !/Failed to load resource/.test(e));
check('no unexpected console errors (side panel, dashboard, service worker)', relevant.length === 0, relevant.join('\n'));
const failed = results.filter((r) => !r.ok);
fs.mkdirSync(path.join(root, 'test-output'), { recursive: true });
fs.writeFileSync(path.join(root, 'test-output', 'e2e-v221.json'), JSON.stringify(results, null, 2));
console.log(`\nE2E-v221: ${results.length - failed.length}/${results.length} checks passed in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
process.exit(failed.length ? 1 : 0);
