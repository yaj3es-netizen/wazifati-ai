// Dev diagnostic (not a suite, not shipped): side-panel reload time over N reloads with no clicks, to spot load-time regressions.
// Usage: [WAZIFATI_EXT=dir] N=25 node tools/diag-panel-reload.mjs   (v2.2.1: external sprite 1.0→2.4 s growing; fixed 0.12–0.19 s flat)
import { launch, sleep, fx } from '../tests/lib.mjs';
const { ctx, extId, sw } = await launch('diag', { locale: 'en-US', lang: 'en-US' });
for (const p of ctx.pages()) if (/onboarding/.test(p.url())) await p.close();
const wait = ctx.waitForEvent('page', { predicate: (p) => p.url().includes('sidepanel.html') });
await sw.evaluate(() => chrome.windows.create({ url: chrome.runtime.getURL('sidepanel.html'), type: 'popup', width: 420, height: 860 }));
const W = await wait; W.setDefaultTimeout(30000);
await W.evaluate(async () => { await chrome.storage.local.set({ settings: { lang: '', theme: 'light', liGapMs: 0, webGapMs: 0 } }); });
await W.reload(); await W.waitForSelector('#wizard:not([hidden])');
await W.setInputFiles('#wzCv', fx('cv-makkah.txt'));
await W.waitForFunction(() => /ok|err/.test(document.querySelector('#wzCvStatus').className), null, { timeout: 20000 });
await W.click('#wzGo'); await W.waitForSelector('#tab-jobs:not([hidden])', { timeout: 90000 });
await W.evaluate(async () => chrome.storage.local.set({ tourDone: true }));
const snapshot = await W.evaluate(() => chrome.storage.local.get(null));
const MODE = process.env.MODE || 'restore';
const N = +(process.env.N || 25);
for (let i = 0; i < N; i++) {
  if (MODE === 'restore') await W.evaluate(async (s) => { await chrome.storage.local.clear(); await chrome.storage.local.set(s); }, snapshot);
  const t = Date.now(); await W.reload(); const dt = Date.now() - t;
  await W.waitForSelector('body[data-ready="1"]');
  const info = await W.evaluate(() => { const n = performance.getEntriesByType('navigation')[0]; const res = performance.getEntriesByType('resource'); const slow = res.filter((r) => r.duration > 150).map((r) => `${r.name.split('/').pop()}:${r.duration | 0}`); return { dcl: n.domContentLoadedEventEnd | 0, load: n.loadEventStart | 0, res: res.length, uses: document.querySelectorAll('use').length, nodes: document.getElementsByTagName('*').length, slow: slow.slice(0, 6) }; });
  const store = await W.evaluate(async () => JSON.stringify(await chrome.storage.local.get(null)).length);
  const tabs = await sw.evaluate(async () => (await chrome.tabs.query({})).length);
  console.log(i, dt, JSON.stringify(info), 'store', store, 'tabs', tabs, 'pages', ctx.pages().length);
}
await ctx.close();
