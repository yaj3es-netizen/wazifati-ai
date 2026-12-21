// Live check through the BUILT extension (real network, no test doubles): loads the unzipped release folder in Chromium,
// sets up the Makkah fixture CV's profile and keywords, runs a search from the side panel for one city, and records what
// the panel saved: jobs shown by source, local sources' fetched counts and statuses, timing.
// Usage: WAZIFATI_EXT=/tmp/wazifati-zip [HEADED=1 DISPLAY=:99] node tools/live-extension.mjs makkah [--nearby] [--bayt] [--out test-output/x.json]
// HEADED=1 runs a visible Chromium (on Xvfb in the sandbox): Naukrigulf answers headless Chromium with HTTP/2 errors.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { parseCvText } from '../extension/js/parser.js';
import { expandKeywords } from '../extension/js/keywords.js';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const EXT = process.env.WAZIFATI_EXT || path.join(root, 'extension');
const args = process.argv.slice(2);
const cityId = args[0] && !args[0].startsWith('--') ? args[0] : 'makkah';
const nearby = args.includes('--nearby');
const bayt = args.includes('--bayt');
const out = args.includes('--out') ? args[args.indexOf('--out') + 1] : '';
const dict = JSON.parse(fs.readFileSync(path.join(root, 'extension/data/keywords.json'), 'utf8'));
const profile = parseCvText(fs.readFileSync(path.join(root, 'tests/fixtures/cv-makkah.txt'), 'utf8'), dict);
const keywords = expandKeywords(profile, dict).keywords.slice(0, 16).map((k) => ({ ...k, on: true }));
const pv = process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY;
const proxy = pv ? (() => { const u = new URL(pv); return { server: `${u.protocol}//${u.host}`, username: decodeURIComponent(u.username), password: decodeURIComponent(u.password), bypass: '127.0.0.1,localhost' }; })() : undefined;
const version = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8')).version;

const ctx = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'wazifati-live-')), {
  channel: 'chromium', headless: !process.env.HEADED, proxy, viewport: { width: 1280, height: 900 }, locale: 'en-US', timezoneId: 'Asia/Riyadh',
  args: ['--no-sandbox', `--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--lang=en-US'],
});
let [sw] = ctx.serviceWorkers();
if (!sw) sw = await ctx.waitForEvent('serviceworker', { timeout: 20000 });
const extId = new URL(sw.url()).host;
const errors = [];
sw.on('console', (m) => { if (m.type() === 'error') errors.push(`[sw] ${m.text()}`); });
await new Promise((r) => setTimeout(r, 800));
for (const p of ctx.pages()) if (/onboarding\.html/.test(p.url())) await p.close();
await sw.evaluate(async ({ profile, keywords, cityId, nearby, bayt }) => {
  const { search = {} } = await chrome.storage.local.get('search');
  await chrome.storage.local.set({ onboardingDone: true, tourDone: true, profile, keywords, search: { ...search, cityId, nearby, remote: true, days: 15, level: 'any', levelSetByUser: true, exclude: [], sources: { ...(search.sources || {}), bayt } } });
  self.__tabs = []; self.__wins = 0;
  chrome.tabs.onCreated.addListener((t) => self.__tabs.push({ url: t.pendingUrl || t.url || '', active: t.active }));
  chrome.windows.onCreated.addListener((w) => { self.__wins++; });
}, { profile, keywords, cityId, nearby, bayt });
// Sandbox only: the network goes through an authenticated proxy, and a tab the extension opens before any Playwright page
// has answered the proxy's sign-in loads Chromium's error page (seen with the Naukrigulf warm-up tab). One neutral page first.
if (proxy) { const warm = await ctx.newPage(); await warm.goto('https://example.com/', { timeout: 30000 }).catch(() => {}); await warm.close(); }
const P = await ctx.newPage();
P.on('console', (m) => { if (m.type() === 'error') errors.push(`[panel] ${m.text()}`); });
await P.goto(`chrome-extension://${extId}/sidepanel.html`);
await P.waitForSelector('#home:not([hidden]), #tab-jobs:not([hidden])', { timeout: 20000 });
await P.click('.tabs [data-tab="jobs"]');
const t0 = Date.now();
await P.click('#sjRefresh');
await new Promise((r) => setTimeout(r, 500));
await P.waitForFunction(() => !document.querySelector('#sjRefresh').disabled, null, { timeout: 600000, polling: 1000 });
const seconds = Math.round((Date.now() - t0) / 1000);
await new Promise((r) => setTimeout(r, 500));
const shown = await P.textContent('#jobsStatus');
const note = (await P.isVisible('#localNote')) ? await P.textContent('#localNoteText') : '';
const data = await P.evaluate(() => chrome.storage.local.get(['jobsCache', 'sourceState', 'localCache']));
const tabs = await sw.evaluate(() => ({ tabs: self.__tabs, wins: self.__wins }));
const cache = data.jobsCache || {};
const byWhere = (cache.ranked || []).reduce((m, j) => ((m[j.match.where] = (m[j.match.where] || 0) + 1), m), {});
const result = {
  at: new Date().toISOString(), version, extension: EXT, cityId, nearby, bayt, seconds, shownLine: shown, localNote: note,
  shownBySource: cache.bySource || {}, shownByWhere: byWhere, shownTotal: Number((shown.match(/\d[\d,]*/) || ['0'])[0].replace(/,/g, '')),
  localFetched: Object.fromEntries(Object.entries(cache.local || {}).map(([k, v]) => [k, v])),
  sourceState: { tanqeeb: data.sourceState?.tanqeeb, naukrigulf: data.sourceState?.naukrigulf, bayt: data.sourceState?.bayt, mourjanLastSeen: data.sourceState?.mourjan?.lastSeen, telegramChannels: Object.keys(data.sourceState?.telegram?.lastSeen || {}).length },
  warmupTabs: tabs.tabs.filter((t) => /tanqeeb|bayt|naukrigulf/.test(t.url)), windowsCreated: tabs.wins, keywords: keywords.map((k) => k.term),
  sample: (cache.ranked || []).filter((j) => ['mourjan', 'telegram', 'tanqeeb', 'naukrigulf', 'bayt'].includes(j.source)).slice(0, 8).map((j) => `${j.source} | ${j.title} | ${j.location} | ${(j.date || '').slice(0, 10)}`),
  errors,
};
if (out) { fs.mkdirSync(path.dirname(path.resolve(root, out)), { recursive: true }); fs.writeFileSync(path.resolve(root, out), JSON.stringify(result, null, 2)); }
console.log(JSON.stringify(result, null, 1));
await ctx.close();
