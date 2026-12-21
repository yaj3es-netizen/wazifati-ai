// Wazifati AI – local sources for Makkah, Jeddah and Taif, with incremental fetching.
// The parsers in ./local/ are the sourcing-lab modules, copied unchanged. This file adds what the lab left as a follow-up
// (INTEGRATION.md §7): Mourjan and Telegram are read incrementally. The newest ad id per city and language (Mourjan) and
// the newest post id per channel (Telegram) are kept in `sourceState.*.lastSeen`; the next search stops paging as soon as
// it reaches them, caps the pages it reads, and merges the new items with the jobs kept from earlier searches
// (`localCache`). Tanqeeb, Naukrigulf and Bayt go through fetchLocalSources() as the lab wrote it (cookie fetch + one
// warm-up). Everything is deduped across sources with dedupeReposts().
import { fetchLocalSources, LOCAL_CITIES, DEFAULT_LOCAL_SOURCES, dedupeReposts, withinDays, cutoffMs, parseMourjan, mourjanUrl, MOURJAN_SKIP, TELEGRAM_CHANNELS, telegramUrl, parseTelegramPage, telegramPostsToJobs } from './local/local.js';

export { LOCAL_CITIES };
/** The window the local sources read: the last 15 days at most (the user's own filter can only make it shorter). */
export const LOCAL_MAX_DAYS = 15;
const NEAR = { makkah: ['jeddah', 'taif'], jeddah: ['makkah'], taif: ['makkah'] };
/** Page caps. A first run reads back to the 15-day cutoff (Jeddah Arabic needs ~49 pages); later runs stop at the last ad seen. */
export const MOURJAN_CAP = { first: 60, next: 8 };
export const TELEGRAM_CAP = { first: 18, next: 4 };
const CACHE_MAX_AGE = 3 * 864e5; // older caches are rebuilt from scratch (the gap could be too wide to bridge)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** A tiny key/value store over chrome.storage.local (or an in-memory one in Node/tests). */
export function memoryStore(init = {}) {
  const data = JSON.parse(JSON.stringify(init));
  return { data, get: async (k) => ({ [k]: data[k] }), set: async (o) => { Object.assign(data, JSON.parse(JSON.stringify(o))); } };
}
function chromeStore() {
  const a = globalThis.chrome && chrome.storage && chrome.storage.local;
  return a ? { get: (k) => a.get(k), set: (o) => a.set(o) } : memoryStore();
}

/** Keep only what the UI and the dedupe need, so the cache stays small in chrome.storage. */
const slim = (j) => ({ ...j, snippet: String(j.snippet || '').slice(0, 400) });
const adNum = (id) => Number(String(id || '').replace(/^\D+/, '')) || 0;

/**
 * One Mourjan city section in one language, incremental. `prev` = { lastSeen, at, days, jobs } from an earlier search.
 * Pages are read until the oldest regular (non-premium) ad is older than the cutoff, until a page holds an ad seen last
 * time, or until the cap. Returns { jobs, lastSeen, requests, stoppedBy, incremental }.
 */
export async function fetchMourjanIncremental({ city, lang = 'ar', days = LOCAL_MAX_DAYS, prev = null, fetchImpl = globalThis.fetch, now = new Date(), gapMs = 400, caps = MOURJAN_CAP, batch = 3 } = {}) {
  const nowMs = now.getTime();
  const usable = prev && prev.lastSeen && (nowMs - new Date(prev.at || 0).getTime()) < CACHE_MAX_AGE && (prev.days || 0) >= days;
    const cap = usable ? caps.next : caps.first;
  const cut = cutoffMs(days, nowMs);
  const fresh = new Map(); let requests = 0; let stoppedBy = 'cap'; let newest = usable ? prev.lastSeen : 0;
  let newestDate = usable ? prev.lastSeenDate || '' : '';
  const seenAt = usable && prev.lastSeenDate ? new Date(prev.lastSeenDate).getTime() : 0;
  // pages are read `batch` at a time (Mourjan has no WAF; 3 parallel requests, then a pause) and checked in order
  const getPage = async (page) => {
    try {
      const res = await fetchImpl(mourjanUrl({ city, lang, page }), { credentials: 'omit', headers: { Accept: 'text/html' } });
      if (!res.ok) return { error: `HTTP ${res.status}` };
      return { html: await res.text() };
    } catch (e) { return { error: e.message || 'network' }; }
  };
  let page = 1; let done = false;
  while (!done && page <= cap) {
    if (requests) await sleep(gapMs);
    const batchPages = []; for (let k = 0; k < (usable ? 1 : batch) && page <= cap; k++) batchPages.push(page++);
    requests += batchPages.length;
    const got = await Promise.all(batchPages.map(getPage));
    for (const g of got) {
      if (g.error) { stoppedBy = g.error; done = true; break; }
      const found = parseMourjan(g.html, { now, keepSkipped: true });
      if (!found.length) { stoppedBy = 'empty'; done = true; break; }
      for (const j of found) {
        if (!j.premium && adNum(j.id) > newest) newest = adNum(j.id);
        if (!j.premium && j.date && j.date > newestDate) newestDate = j.date;
        if (!MOURJAN_SKIP.has(j.category) && withinDays(j, days, { now: nowMs }) && !fresh.has(j.id)) fresh.set(j.id, j);
      }
      const regular = found.filter((j) => !j.premium);
      const dated = regular.filter((j) => j.date);
      const oldest = dated.length ? Math.min(...dated.map((j) => new Date(j.date).getTime())) : Infinity;
      // the last ad seen is on this page, or the page already reaches back to its time (a bumped old ad does not stop us)
      if (usable && (regular.some((j) => adNum(j.id) === prev.lastSeen) || (seenAt && oldest <= seenAt))) { stoppedBy = 'last-seen'; done = true; break; }
      if (oldest < cut) { stoppedBy = 'cutoff'; done = true; break; }
    }
  }
  const merged = new Map();
  for (const j of fresh.values()) merged.set(j.id, j);
  if (usable) for (const j of prev.jobs || []) if (!merged.has(j.id) && withinDays(j, days, { now: nowMs })) merged.set(j.id, j);
  return { jobs: [...merged.values()], lastSeen: newest, lastSeenDate: newestDate, requests, stoppedBy, incremental: !!usable };
}

/** One Telegram channel, incremental: stop at the newest post id seen last time. Same return shape as above. */
export async function fetchTelegramIncremental({ channel, hint = '', days = LOCAL_MAX_DAYS, prev = null, fetchImpl = globalThis.fetch, now = new Date(), gapMs = 500, caps = TELEGRAM_CAP } = {}) {
  const nowMs = now.getTime();
  const usable = prev && prev.lastSeen && (nowMs - new Date(prev.at || 0).getTime()) < CACHE_MAX_AGE && (prev.days || 0) >= days;
  const cap = usable ? caps.next : caps.first;
  const cut = cutoffMs(days, nowMs);
  const posts = []; let before = ''; let requests = 0; let stoppedBy = 'cap'; let newest = usable ? prev.lastSeen : 0;
  for (let page = 1; page <= cap; page++) {
    if (requests) await sleep(gapMs);
    requests++;
    let html;
    try {
      const res = await fetchImpl(telegramUrl(channel, before), { credentials: 'omit', headers: { Accept: 'text/html' } });
      if (!res.ok) { stoppedBy = `HTTP ${res.status}`; break; }
      html = await res.text();
    } catch (e) { stoppedBy = e.message || 'network'; break; }
    const pg = parseTelegramPage(html, { now });
    if (!pg.posts.length) { stoppedBy = page === 1 ? 'no-posts' : 'end'; break; }
    posts.push(...pg.posts);
    newest = Math.max(newest, ...pg.posts.map((p) => p.postId || 0));
    if (usable && pg.posts.some((p) => p.postId <= prev.lastSeen)) { stoppedBy = 'last-seen'; break; }
    const oldest = Math.min(...pg.posts.map((p) => (p.date ? new Date(p.date).getTime() : Infinity)));
    if (oldest < cut) { stoppedBy = 'cutoff'; break; }
    if (!pg.before) { stoppedBy = 'end'; break; }
    before = pg.before;
  }
  const ids = new Set();
  const fresh = posts.filter((p) => !ids.has(p.postId) && ids.add(p.postId) && (!usable || p.postId > prev.lastSeen) && withinDays(p, days, { now: nowMs }));
  const { jobs, dropped } = telegramPostsToJobs(fresh, { hint });
  const merged = new Map(jobs.map((j) => [j.id, j]));
  if (usable) for (const j of prev.jobs || []) if (!merged.has(j.id) && withinDays(j, days, { now: nowMs })) merged.set(j.id, j);
  return { jobs: [...merged.values()], lastSeen: newest, requests, stoppedBy, dropped: dropped.length, incremental: !!usable };
}

/** Run async jobs with at most `n` at a time. */
async function pool(items, n, fn) {
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); } }));
  return out;
}

/**
 * Every enabled local source for a city (plus its neighbours when nearby). Returns
 * { jobs (deduped, within `days`), bySource: { id: { jobs, requests, status } } }.
 * opts: cityId, nearby, days, sources ({ mourjan, telegram, tanqeeb, naukrigulf, bayt }), fetchImpl, warmup (null in the
 * background: alerts never open tabs), store ({ get, set }), telegramChannels, gapMs, now, onProgress.
 */
export async function fetchLocalCached({ cityId, nearby = false, days = LOCAL_MAX_DAYS, sources = {}, fetchImpl = globalThis.fetch, warmup = null, store = chromeStore(), telegramChannels = null, gapMs = null, now = new Date(), onProgress = () => {} } = {}) {
  if (!LOCAL_CITIES.includes(cityId)) return { jobs: [], bySource: {} };
  const d = Math.max(1, Math.min(LOCAL_MAX_DAYS, Number(days) || LOCAL_MAX_DAYS));
  const use = { ...DEFAULT_LOCAL_SOURCES, ...sources, linkedinGeo: false };
  const cities = [cityId, ...(nearby ? NEAR[cityId] : [])];
  const { sourceState = {} } = await store.get('sourceState');
  const { localCache = {} } = await store.get('localCache');
  const cache = { mourjan: { ...(localCache.mourjan || {}) }, telegram: { ...(localCache.telegram || {}) } };
  const state = { ...sourceState, mourjan: { ...(sourceState.mourjan || {}), lastSeen: { ...((sourceState.mourjan || {}).lastSeen || {}) } }, telegram: { ...(sourceState.telegram || {}), lastSeen: { ...((sourceState.telegram || {}).lastSeen || {}) } } };
  const at = now.toISOString();
  const bySource = {}; const raw = []; const tasks = [];
  // a source that throws reports { jobs: 0, status: 'error' } and never rejects the whole search
  const add = (id, fn) => tasks.push(fn().catch((e) => { bySource[id] = { jobs: 0, requests: 0, status: 'error', error: String((e && e.message) || e).slice(0, 120) }; }));

  if (use.mourjan) add('mourjan', async () => {
    const parts = await pool(cities.flatMap((c) => ['ar', 'en'].map((lang) => ({ c, lang }))), 3, async ({ c, lang }) => {
      const key = `${c}:${lang}`;
      const r = await fetchMourjanIncremental({ city: c, lang, days: d, prev: cache.mourjan[key] ? { ...cache.mourjan[key], lastSeen: state.mourjan.lastSeen[key] || cache.mourjan[key].lastSeen } : null, fetchImpl, now, gapMs: gapMs ?? 400 });
      if (r.lastSeen) { state.mourjan.lastSeen[key] = r.lastSeen; cache.mourjan[key] = { lastSeen: r.lastSeen, lastSeenDate: r.lastSeenDate, at, days: d, jobs: r.jobs.map(slim) }; }
      return { key, ...r };
    });
    // the same ad id appears in the Arabic and English lists (a translation) and in more than one section: keep one
    const byId = new Map();
    for (const j of parts.flatMap((p) => p.jobs)) if (!byId.has(j.id)) byId.set(j.id, j);
    const jobs = [...byId.values()];
    raw.push(...jobs);
    bySource.mourjan = { jobs: jobs.length, requests: parts.reduce((n, p) => n + p.requests, 0), status: Object.fromEntries(parts.map((p) => [p.key, p.stoppedBy])) };
    onProgress({ stage: 'mourjan' });
  });

  if (use.telegram) add('telegram', async () => {
    const chans = (Array.isArray(telegramChannels) && telegramChannels.length ? telegramChannels : TELEGRAM_CHANNELS).filter((x) => x && x.id && !x.inactive);
    const res = await pool(chans, 3, async (ch) => {
      const r = await fetchTelegramIncremental({ channel: ch.id, hint: ch.hint || '', days: d, prev: cache.telegram[ch.id] ? { ...cache.telegram[ch.id], lastSeen: state.telegram.lastSeen[ch.id] || cache.telegram[ch.id].lastSeen } : null, fetchImpl, now, gapMs: gapMs ?? 500 });
      if (r.lastSeen) { state.telegram.lastSeen[ch.id] = r.lastSeen; cache.telegram[ch.id] = { lastSeen: r.lastSeen, at, days: d, jobs: r.jobs.map(slim) }; }
      return { channel: ch.id, ...r };
    });
    const jobs = res.flatMap((r) => r.jobs);
    raw.push(...jobs);
    bySource.telegram = { jobs: jobs.length, requests: res.reduce((n, r) => n + r.requests, 0), status: Object.fromEntries(res.map((r) => [r.channel, r.stoppedBy])), dropped: res.reduce((n, r) => n + (r.dropped || 0), 0) };
    onProgress({ stage: 'telegram' });
  });

  if (use.tanqeeb || use.naukrigulf || use.bayt) add('tanqeeb', async () => {
    const r = await fetchLocalSources({ cityId, nearby, days: d, fetchImpl, warmup, now, sources: { mourjan: false, telegram: false, tanqeeb: !!use.tanqeeb, naukrigulf: !!use.naukrigulf, bayt: !!use.bayt, linkedinGeo: false }, onProgress });
    Object.assign(bySource, r.bySource);
    raw.push(...r.jobs);
  });

  await Promise.all(tasks);
  // re-read: the background warm-up may have stamped tanqeeb/bayt/naukrigulf while this search ran
  const { sourceState: cur = {} } = await store.get('sourceState').catch(() => ({}));
  const nextState = { ...cur, mourjan: state.mourjan, telegram: state.telegram };
  // storage full (10 MB without unlimitedStorage): keep the search result, drop the page cache (the next run reads fresh)
  await store.set({ sourceState: nextState, localCache: cache }).catch(() => store.set({ sourceState: nextState, localCache: {} }).catch(() => {}));
  const fresh = raw.filter((j) => withinDays(j, d, { now: now.getTime() }));
  return { jobs: dedupeReposts(fresh), bySource };
}

/** What the local sources reported, kept small: { id: { jobs, status } } with status 'challenge' | 'needs-visit' | 'error' | 'ok'. */
export function localSummary(local, enabled = null) {
  if (!local || typeof local !== 'object') return null;
  // the whole local step threw: every enabled local source is unavailable this time
  if (local.error) return enabled ? Object.fromEntries(enabled.map((id) => [id, { jobs: 0, requests: 0, status: 'error' }])) : null;
  const down = (x) => /^(?:error|HTTP [45]\d\d)$|network|fetch|abort|timeout/i.test(String(x || ''));
  const out = {};
  for (const [id, v] of Object.entries(local)) {
    if (!v || typeof v !== 'object') continue;
    const st = (typeof v.status === 'object' && v.status ? Object.values(v.status) : [v.status]).filter((x) => x !== undefined);
    // "unavailable" only when nothing came back and every part of the source failed (one quiet channel is not news)
    const error = !(v.jobs > 0) && st.length > 0 && st.every(down);
    out[id] = { jobs: v.jobs || 0, requests: v.requests || 0, status: st.includes('needs-visit') ? 'needs-visit' : st.includes('challenge') ? 'challenge' : error ? 'error' : 'ok' };
  }
  return out;
}
