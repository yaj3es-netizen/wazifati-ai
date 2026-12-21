// Wazifati AI – one entry point for the local (Makkah region) sources, for search.js:
//   const r = await fetchLocalSources({ cityId: 'jeddah', nearby: false, days: 15, sources, fetchImpl, warmup });
// Mourjan and Telegram are plain fetches (credentials: 'omit'). Tanqeeb, Naukrigulf and Bayt are fetched with
// credentials: 'include' so the browser's own WAF/Cloudflare cookies ride along; when the answer is still a challenge,
// `warmup(url)` (background.js, see INTEGRATION.md) loads the page once in an inactive tab and returns the in-page
// scrape, and the fetch is retried once. Nothing loops: one warm-up per source per run.
import { DEFAULT_DAYS, withinDays, dedupeReposts, isChallengePage, sleep } from './common.js';
import { fetchMourjan } from './mourjan.js';
import { fetchTelegramChannel, TELEGRAM_CHANNELS } from './telegram.js';
import { tanqeebUrl, parseTanqeeb, tanqeebItemsToJobs } from './tanqeeb.js';
import { naukrigulfUrl, parseNaukrigulf, naukrigulfItemsToJobs, isNaukrigulfShell } from './naukrigulf.js';
import { baytUrl, parseBayt, baytItemsToJobs } from './bayt.js';
import { LINKEDIN_GEO, linkedinGeoUrl, parseLinkedinGeo } from './linkedin-geo.js';

export const LOCAL_CITIES = ['makkah', 'jeddah', 'taif'];
export const LOCAL_SOURCE_LABELS = { mourjan: 'Mourjan', telegram: 'Telegram', tanqeeb: 'Tanqeeb', naukrigulf: 'Naukrigulf', bayt: 'Bayt' };
export const DEFAULT_LOCAL_SOURCES = { mourjan: true, telegram: true, tanqeeb: true, naukrigulf: true, bayt: false, linkedinGeo: true };
const NEAR = { makkah: ['jeddah', 'taif'], jeddah: ['makkah'], taif: ['makkah'] };

async function getWithCookies(url, { fetchImpl = globalThis.fetch, timeoutMs = 20000 } = {}) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, { signal: ctl.signal, credentials: 'include', redirect: 'follow', headers: { Accept: 'text/html,application/xhtml+xml' } });
    return { status: res.status, html: await res.text() };
  } catch (e) { return { status: 0, html: '', error: e.message }; } finally { clearTimeout(t); }
}

/** No answer, a missing page or a server error: not a bot check, so no warm-up tab (one quiet "unavailable" instead). */
const isDown = (r) => !r.status || r.status === 404 || r.status === 410 || r.status >= 500;
/** Cookie-carrying page fetch with one warm-up retry. Returns { html, status, challenge, error, warmed, items? }. */
async function guarded(url, { fetchImpl, warmup, scrape, state }) {
  let r = await getWithCookies(url, { fetchImpl });
  if (!isChallengePage(r.html, r.status) && r.status && r.status < 400) return { ...r, challenge: false, warmed: false };
  if (isDown(r) && !isChallengePage(r.html, r.status)) return { ...r, challenge: false, error: r.error || `HTTP ${r.status}`, warmed: false };
  if (typeof warmup !== 'function' || state.warmed) return { ...r, challenge: true, warmed: false };
  state.warmed = true;
  const w = await warmup(url, scrape); // { ok, items?, challenge? } – the tab also leaves the WAF cookie behind
  if (w && Array.isArray(w.items) && w.items.length) return { html: '', status: 200, challenge: false, warmed: true, items: w.items };
  r = await getWithCookies(url, { fetchImpl });
  const challenge = isChallengePage(r.html, r.status) || r.status === 403 || r.status === 429;
  return { ...r, challenge, error: !challenge && (isDown(r) || r.status >= 400) ? r.error || `HTTP ${r.status}` : '', warmed: true };
}

/**
 * Fetch every enabled local source for a city (and its neighbours when nearby). Returns
 * { jobs (deduped, within `days`), bySource: { id: { jobs, requests, status } }, raw }.
 */
export async function fetchLocalSources({ cityId = 'jeddah', nearby = false, days = DEFAULT_DAYS, sources = DEFAULT_LOCAL_SOURCES, fetchImpl = globalThis.fetch, warmup, telegramChannels = TELEGRAM_CHANNELS, now = new Date(), onProgress = () => {} } = {}) {
  if (!LOCAL_CITIES.includes(cityId)) return { jobs: [], bySource: {}, raw: [] };
  const cities = [cityId, ...(nearby ? NEAR[cityId] : [])];
  const use = { ...DEFAULT_LOCAL_SOURCES, ...sources };
  const bySource = {}; const raw = [];
  const tasks = [];
  const done = (id, jobs, extra = {}) => { bySource[id] = { jobs: jobs.length, ...extra }; raw.push(...jobs); onProgress({ stage: id, done: 1, total: 1 }); };
  // one source failing (a parser throw, a network error) never takes the others down: it reports status 'error'
  const add = (id, fn) => tasks.push(fn().catch((e) => done(id, [], { requests: 0, status: 'error', error: String((e && e.message) || e).slice(0, 120) })));

  if (use.mourjan) add('mourjan', async () => {
    const parts = [];
    for (const c of cities) parts.push(await fetchMourjan({ city: c, days, fetchImpl, now, maxPages: 90, gapMs: 500 }));
    done('mourjan', parts.flatMap((p) => p.jobs), { requests: parts.reduce((n, p) => n + p.requests, 0), status: parts.map((p) => p.stoppedBy) });
  });

  if (use.telegram) add('telegram', async () => {
    const res = [];
    for (const ch of telegramChannels.filter((x) => !x.inactive)) res.push(await fetchTelegramChannel(ch.id, { hint: ch.hint, days, fetchImpl, now, gapMs: 600 }));
    done('telegram', res.flatMap((r) => r.jobs), { requests: res.reduce((n, r) => n + r.pages, 0), status: Object.fromEntries(res.map((r) => [r.channel, r.stoppedBy])) });
  });

  if (use.tanqeeb) add('tanqeeb', async () => {
    const state = { warmed: false }; const jobs = []; let requests = 0; const status = {};
    for (const c of cities) {
      for (let page = 1; page <= 8; page++) {
        requests++;
        const g = await guarded(tanqeebUrl({ city: c, page }), { fetchImpl, warmup, scrape: 'tanqeeb', state });
        if (g.error) { status[c] = page === 1 ? 'error' : 'end'; break; }
        if (g.challenge) { status[c] = 'challenge'; break; }
        const found = g.items ? tanqeebItemsToJobs(g.items, { now }) : parseTanqeeb(g.html, { now, status: g.status }).jobs;
        jobs.push(...found);
        const fresh = found.filter((j) => !j.promoted && withinDays(j, days, { now: now.getTime() }));
        if (!found.length || fresh.length < found.filter((j) => !j.promoted).length || g.items) { status[c] = g.items ? 'dom' : 'cutoff'; break; }
        await sleep(800);
      }
    }
    done('tanqeeb', jobs, { requests, status });
  });

  if (use.naukrigulf) add('naukrigulf', async () => {
    const state = { warmed: false }; const jobs = []; let requests = 0; const status = {};
    for (const c of cities) {
      for (let page = 1; page <= 6; page++) {
        requests++;
        const url = naukrigulfUrl({ city: c, page, freshness: days });
        let g = await guarded(url, { fetchImpl, warmup, scrape: 'naukrigulf', state });
        // the live site answers a fetch with its app shell (cards drawn by script): read the list in the warm-up tab once
        if (!g.items && !g.error && !g.challenge && isNaukrigulfShell(g.html) && typeof warmup === 'function' && !state.warmed) {
          state.warmed = true;
          const w = await warmup(url, 'naukrigulf');
          if (w && Array.isArray(w.items) && w.items.length) g = { html: '', status: 200, challenge: false, warmed: true, items: w.items };
          else if (w && w.challenge) g = { ...g, challenge: true };
        }
        if (g.error) { status[c] = page === 1 ? 'error' : 'end'; break; }
        if (g.challenge) { status[c] = 'challenge'; break; }
        const r = g.items ? { jobs: naukrigulfItemsToJobs(g.items, { now }), total: 0 } : parseNaukrigulf(g.html, { now, status: g.status });
        jobs.push(...r.jobs);
        if (r.jobs.length < 30 || page * 30 >= r.total || g.items) { status[c] = g.items ? 'dom' : 'end'; break; }
        await sleep(800);
      }
    }
    done('naukrigulf', jobs, { requests, status });
  });

  if (use.bayt) add('bayt', async () => {
    const state = { warmed: false }; const jobs = []; let requests = 0; const status = {};
    for (const c of cities) {
      for (let page = 1; page <= 6; page++) {
        requests++;
        const g = await guarded(baytUrl({ city: c, page, days: 30 }), { fetchImpl, warmup, scrape: 'bayt', state });
        if (g.error) { status[c] = page === 1 ? 'error' : 'end'; break; }
        if (g.challenge) { status[c] = 'needs-visit'; break; } // Cloudflare wants the user to open bayt.com once
        const found = g.items ? baytItemsToJobs(g.items, { now }) : parseBayt(g.html, { now, status: g.status }).jobs;
        jobs.push(...found);
        if (found.length < 30 || !found.some((j) => withinDays(j, days, { now: now.getTime() })) || g.items) { status[c] = 'end'; break; }
        await sleep(1000);
      }
    }
    done('bayt', jobs, { requests, status });
  });

  if (use.linkedinGeo) add('linkedin', async () => {
    const jobs = []; let requests = 0;
    for (const c of cities) {
      for (let start = 0; start < 100; start += 10) {
        requests++;
        let html = '';
        try { const res = await fetchImpl(linkedinGeoUrl({ geoId: LINKEDIN_GEO[c], days, start }), { credentials: 'omit' }); if (!res.ok) break; html = await res.text(); } catch (_) { break; }
        const found = parseLinkedinGeo(html, { now });
        jobs.push(...found);
        if (found.length < 10) break;
        await sleep(1200);
      }
    }
    done('linkedin', jobs, { requests });
  });

  await Promise.all(tasks);
  const fresh = raw.filter((j) => withinDays(j, days, { now: now.getTime() }));
  return { jobs: dedupeReposts(fresh), bySource, raw };
}

export * from './common.js';
export * from './mourjan.js';
export * from './telegram.js';
export * from './tanqeeb.js';
export * from './naukrigulf.js';
export * from './bayt.js';
export * from './linkedin-geo.js';
