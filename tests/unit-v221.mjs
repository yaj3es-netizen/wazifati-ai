// v2.2.1 unit checks: local sources wired into the search (strict text-based city, 15-day window, cross-source repost
// dedupe, non-job Telegram posts filtered, contacts), incremental Mourjan/Telegram fetch (stops at the last ad seen,
// page caps), LinkedIn geoIds, storage schema 4 (new source flags, sourceState/localCache never exported), alerts never
// warm up a tab, outreach copy in English never carries Arabic name/degree, empty hiring-post meta line.
import fs from 'node:fs';
import path from 'node:path';
import { cachedFetch, cachedPage } from './unit-local.mjs';

const NOW = new Date('2026-12-19T19:45:00Z'); // the local fixtures were saved on 2026-12-19, ~22:30 Riyadh time

export async function runV221(test, assert, { ext, root }) {
  const LS = await import(path.join(ext, 'js/local-search.js'));
  const SEARCH = await import(path.join(ext, 'js/search.js'));
  const S = await import(path.join(ext, 'js/sources.js'));
  const M = await import(path.join(ext, 'js/match.js'));
  const O = await import(path.join(ext, 'js/outreach.js'));
  const TR = await import(path.join(ext, 'js/translit.js'));
  const C = await import(path.join(ext, 'js/local/common.js'));
  const storage = await import(path.join(ext, 'js/storage.js'));

  // ---------------- the lab modules are copied unchanged ----------------
  await test('v2.2.1 local: extension/js/local/*.js are the sourcing-lab parsers, byte for byte', () => {
    const lab = path.resolve(root, '../sourcing-lab/parsers');
    const files = fs.readdirSync(path.join(ext, 'js/local')).sort();
    assert.deepEqual(files, ['bayt.js', 'common.js', 'linkedin-geo.js', 'local.js', 'mourjan.js', 'naukrigulf.js', 'tanqeeb.js', 'telegram.js']);
    // v2.2.2 hardened these against real pages (tests/fixtures/local/real) and per-source error states; the rest stay byte-identical to the lab
    const HARDENED = new Set(['naukrigulf.js', 'tanqeeb.js', 'local.js']);
    if (fs.existsSync(lab)) for (const f of files.filter((x) => !HARDENED.has(x))) assert.equal(fs.readFileSync(path.join(ext, 'js/local', f), 'utf8'), fs.readFileSync(path.join(lab, f), 'utf8'), f);
  });

  // ---------------- incremental fetch ----------------
  await test('v2.2.1 incremental: Mourjan reads to the 15-day cutoff once, then stops at the last ad seen (1 page per language)', async () => {
    const store = LS.memoryStore();
    const calls = [];
    const fetchImpl = async (u, init) => { calls.push([u, init && init.credentials]); return cachedFetch(u); };
    const a = await LS.fetchLocalCached({ cityId: 'taif', fetchImpl, store, gapMs: 0, now: NOW, sources: { telegram: false, tanqeeb: false, naukrigulf: false } });
    assert.deepEqual(a.bySource.mourjan.status, { 'taif:ar': 'cutoff', 'taif:en': 'cutoff' });
    const first = a.bySource.mourjan.requests;
    assert.ok(first >= 8 && a.bySource.mourjan.jobs > 80, JSON.stringify(a.bySource.mourjan));
    assert.ok(calls.every(([u, c]) => /mourjan\.com\/sa\/taif\//.test(u) && c === 'omit'), 'Taif slug, no cookies');
    assert.ok(store.data.sourceState.mourjan.lastSeen['taif:ar'] > 0 && store.data.localCache.mourjan['taif:ar'].jobs.length > 50);
    const b = await LS.fetchLocalCached({ cityId: 'taif', fetchImpl, store, gapMs: 0, now: NOW, sources: { telegram: false, tanqeeb: false, naukrigulf: false } });
    assert.deepEqual(b.bySource.mourjan.status, { 'taif:ar': 'last-seen', 'taif:en': 'last-seen' });
    assert.equal(b.bySource.mourjan.requests, 2, 'one page per language');
    assert.ok(Math.abs(b.bySource.mourjan.jobs - a.bySource.mourjan.jobs) <= 1, `${a.bySource.mourjan.jobs} → ${b.bySource.mourjan.jobs}: kept jobs merged back`);
    assert.ok(first > b.bySource.mourjan.requests * 4);
  });

  await test('v2.2.1 incremental: Mourjan page caps (first run ≤ 60 pages per language, later runs ≤ 8); Makkah slug is "mecca"', async () => {
    assert.deepEqual(LS.MOURJAN_CAP, { first: 60, next: 8 });
    const urls = [];
    // an endless section: every page has fresh ads, so only the cap can stop it
    const page = cachedPage('https://www.mourjan.com/sa/mecca/jobs/vacancies/');
    assert.ok(page, 'saved Makkah page');
    const fetchImpl = async (u) => { urls.push(u); return { ok: true, status: 200, text: async () => page.replace(/datetime="[^"]+"/g, `datetime="${NOW.toISOString()}"`) }; };
    const r = await LS.fetchMourjanIncremental({ city: 'makkah', lang: 'ar', fetchImpl, now: NOW, gapMs: 0, caps: { first: 7, next: 2 } });
    assert.equal(r.stoppedBy, 'cap'); assert.ok(r.requests <= 7 + 2, String(r.requests));
    assert.ok(urls.every((u) => u.startsWith('https://www.mourjan.com/sa/mecca/jobs/vacancies/')), urls[0]);
    const again = await LS.fetchMourjanIncremental({ city: 'makkah', lang: 'ar', fetchImpl, now: NOW, gapMs: 0, caps: { first: 7, next: 2 }, prev: { lastSeen: 1, lastSeenDate: '2026-12-01T00:00:00Z', at: NOW.toISOString(), days: 15, jobs: [] } });
    assert.equal(again.requests, 2); assert.equal(again.stoppedBy, 'cap');
  });

  await test('v2.2.1 incremental: Telegram stops at the newest post seen last time; cache older than 3 days is rebuilt', async () => {
    const store = LS.memoryStore();
    const chans = [{ id: 'makkahjobs', hint: 'makkah' }];
    const a = await LS.fetchLocalCached({ cityId: 'makkah', fetchImpl: cachedFetch, store, gapMs: 0, now: NOW, telegramChannels: chans, sources: { mourjan: false, tanqeeb: false, naukrigulf: false } });
    assert.equal(a.bySource.telegram.status.makkahjobs, 'cutoff'); assert.ok(a.bySource.telegram.requests >= 5);
    const b = await LS.fetchLocalCached({ cityId: 'makkah', fetchImpl: cachedFetch, store, gapMs: 0, now: NOW, telegramChannels: chans, sources: { mourjan: false, tanqeeb: false, naukrigulf: false } });
    assert.equal(b.bySource.telegram.status.makkahjobs, 'last-seen'); assert.equal(b.bySource.telegram.requests, 1);
    assert.equal(b.bySource.telegram.jobs, a.bySource.telegram.jobs);
    const later = new Date(NOW.getTime() + 4 * 864e5);
    const c = await LS.fetchLocalCached({ cityId: 'makkah', fetchImpl: cachedFetch, store, gapMs: 0, now: later, telegramChannels: chans, sources: { mourjan: false, tanqeeb: false, naukrigulf: false } });
    assert.notEqual(c.bySource.telegram.status.makkahjobs, 'last-seen', 'stale cache is not trusted');
  });

  // ---------------- the full search: strict city, nearby, 15 days, dedupe, Telegram filtering, contacts ----------------
  const offline = (u) => (/mourjan|t\.me\/s\//.test(u) ? cachedFetch(u) : Promise.resolve({ ok: false, status: 404, text: async () => '' }));
  const localOnly = { boards: false, linkedin: false, remoteApis: false, web: false, tanqeeb: false, naukrigulf: false };
  const run = (o) => SEARCH.runSearch({ fetchImpl: offline, localGapMs: 0, localStore: LS.memoryStore(), sources: localOnly, now: NOW.getTime(), ...o });

  await test('v2.2.1 search: Makkah is strict – every local job names Makkah in its own text (no Jeddah, Taif, Riyadh or channel-city posts)', async () => {
    const r = await run({ cityId: 'makkah', nearby: false, remote: false });
    assert.ok(r.ranked.length >= 600, `Makkah strict ${r.ranked.length}`);
    assert.ok(r.ranked.every((j) => j.match.where === 'city' && (j.city === 'makkah' || (!j.city && j.cities.includes('makkah')))));
    assert.ok(r.ranked.every((j) => j.location === 'Makkah'), 'shown as Makkah');
    const bySrc = M.sourceBreakdown(r.ranked);
    assert.ok(bySrc.mourjan > 100 && bySrc.telegram > 400, JSON.stringify(bySrc));
    // Mourjan's Makkah section has Jeddah/Taif/Qunfudhah ads: they must not be counted for Makkah
    assert.ok(r.raw.some((j) => j.source === 'mourjan' && j.url.includes('/sa/mecca/') && j.city !== 'makkah'), 'section ads placed elsewhere exist');
    assert.ok(!r.ranked.some((j) => j.source === 'mourjan' && j.city && j.city !== 'makkah'));
    // @makkahjobs is a "Makkah" channel whose posts are mostly elsewhere
    assert.ok(!r.ranked.some((j) => j.channel === 'makkahjobs' && !j.cities.includes('makkah')));
  });

  await test('v2.2.1 search: Nearby adds Jeddah and Taif (and city-channel posts with no city as "unclear"), never Riyadh', async () => {
    const strict = await run({ cityId: 'makkah', nearby: false, remote: false });
    const near = await run({ cityId: 'makkah', nearby: true, remote: false });
    const w = {}; near.ranked.forEach((j) => { w[j.match.where] = (w[j.match.where] || 0) + 1; });
    assert.ok(Math.abs(w.city - strict.ranked.length) <= 10, `${w.city} vs ${strict.ranked.length}`);
    assert.ok(w.nearby > 1500 && w.unclear > 0, JSON.stringify(w));
    assert.ok(near.ranked.filter((j) => j.match.where === 'nearby').every((j) => ['jeddah', 'taif'].includes(j.city)));
    assert.ok(near.ranked.filter((j) => j.match.where === 'unclear').every((j) => j.source === 'telegram' && j.cityHint === 'makkah' && !j.city && !(j.otherCities || []).length));
    assert.ok(!near.ranked.some((j) => /riyadh|الرياض/i.test(j.location)));
    // city rows first, then nearby, then unclear
    const order = near.ranked.map((j) => ({ city: 0, nearby: 1, unclear: 2 }[j.match.where]));
    assert.ok(order.every((x, i) => i === 0 || x >= order[i - 1]));
  });

  await test('v2.2.1 search: Jeddah strict; local window is 15 days even when the filter says 30', async () => {
    const r = await run({ cityId: 'jeddah', nearby: false, remote: false, days: 30 });
    assert.ok(r.ranked.length > 1400, `Jeddah strict ${r.ranked.length}`);
    assert.ok(r.ranked.every((j) => j.city === 'jeddah' || (!j.city && j.cities.includes('jeddah'))));
    assert.ok(r.raw.every((j) => C.withinDays(j, 15, { now: NOW.getTime() })), 'nothing older than 15 days');
  });

  await test('v2.2.1 search: reposts collapse across sources; digest items stay apart; non-job Telegram posts are dropped; contacts kept', async () => {
    const r = await run({ cityId: 'jeddah', nearby: true, remote: true });
    const ids = r.raw.map((j) => j.id);
    assert.equal(new Set(ids).size, ids.length, 'one record per posting');
    assert.ok(r.raw.some((j) => (j.alsoOn || []).length || (j.dupes || []).length), 'some reposts merged');
    assert.ok(r.local.telegram.dropped > 50, `non-job posts filtered: ${r.local.telegram.dropped}`);
    assert.ok(!r.raw.some((j) => j.source === 'telegram' && /سداد قروض|تمويل شخصي|ابحث عن عمل|باحثه عن عمل|^\W*(?:ال)?تدريب تعاوني/.test(C.normText(j.title))), 'no spam, job-seeker or co-op-only posts');
    const digest = r.ranked.filter((j) => j.kind === 'digest' && j.url === r.ranked.find((x) => x.kind === 'digest')?.url);
    assert.ok(digest.length >= 2, 'items of one digest post are separate jobs');
    const tg = r.ranked.filter((j) => j.source === 'telegram');
    assert.ok(tg.filter((j) => j.contact && j.contact.apply).length / tg.length > 0.9, 'Telegram jobs carry an apply contact');
    assert.ok(tg.some((j) => j.contact && j.contact.whatsapp && j.contact.whatsapp[0]) && tg.some((j) => j.contact && j.contact.emails && j.contact.emails[0]));
    const rem = r.ranked.filter((j) => j.match.where === 'remote');
    assert.ok(rem.length > 0 && rem.every((j) => j.remote && !j.city));
  });

  await test('v2.2.1 dedupeJobs: Telegram digest items that share a post URL are not merged; "Confidential" is not a company match', () => {
    const base = { url: 'https://t.me/TanqeebJeddah/1', source: 'telegram', kind: 'digest', location: 'Jeddah', date: NOW.toISOString() };
    const out = S.dedupeJobs([{ ...base, id: 'tg:T/1#1', title: 'محاسب' }, { ...base, id: 'tg:T/1#2', title: 'مصمم جرافيك' }, { ...base, id: 'tg:T/1#3', title: 'كاشير' }]);
    assert.equal(out.length, 3);
    const conf = S.dedupeJobs([{ id: 'ng:1', title: 'Accountant', company: 'Confidential', location: 'Jeddah', url: 'https://www.naukrigulf.com/a-jid-191226000001', source: 'naukrigulf' }, { id: 'ng:2', title: 'Accountant', company: 'Confidential', location: 'Jeddah', url: 'https://www.naukrigulf.com/b-jid-191226000002', source: 'naukrigulf' }]);
    assert.equal(conf.length, 2);
  });

  await test('v2.2.1 local sources: Tanqeeb/Naukrigulf/Bayt fetched with cookies, one warm-up each, Bayt needs a visit; no warm-up function → no tab', async () => {
    const calls = []; const warm = [];
    const fetchImpl = async (u, init = {}) => { calls.push([u, init.credentials]); if (/tanqeeb|bayt|naukrigulf/.test(u)) return { ok: true, status: 202, text: async () => '' }; return cachedFetch(u); };
    const r = await LS.fetchLocalCached({ cityId: 'makkah', fetchImpl, now: NOW, store: LS.memoryStore(), gapMs: 0, warmup: async (u, kind) => { warm.push(kind); return { ok: true, items: [] }; }, sources: { mourjan: false, telegram: false, tanqeeb: true, naukrigulf: true, bayt: true } });
    assert.deepEqual(warm.sort(), ['bayt', 'naukrigulf', 'tanqeeb']);
    assert.equal(r.bySource.tanqeeb.status.makkah, 'challenge'); assert.equal(r.bySource.bayt.status.makkah, 'needs-visit');
    assert.ok(calls.filter(([u]) => /tanqeeb|bayt|naukrigulf/.test(u)).every(([, c]) => c === 'include'));
    assert.ok(!calls.some(([u]) => /naukrigulf\.com\/jobs-in-mecca/.test(u)), 'Naukrigulf reads "mecca" as a keyword, never use it');
    assert.ok(calls.some(([u]) => u.includes('naukrigulf.com/jobs-in-makkah-al-mukarramah')) && calls.some(([u]) => u.includes('bayt.com/en/saudi-arabia/jobs/jobs-in-mecca/')));
    const quiet = await LS.fetchLocalCached({ cityId: 'makkah', fetchImpl, now: NOW, store: LS.memoryStore(), gapMs: 0, warmup: null, sources: { mourjan: false, telegram: false, tanqeeb: true, naukrigulf: false, bayt: false } });
    assert.equal(quiet.bySource.tanqeeb.status.makkah, 'challenge');
    const bg = fs.readFileSync(path.join(ext, 'background.js'), 'utf8');
    assert.match(bg, /runSearch\(\{ localWarmup: null,/, 'alerts pass no warm-up');
    assert.ok(!/chrome\.windows\.create/.test(bg.slice(bg.indexOf('async function warmupTab'), bg.indexOf('chrome.alarms.onAlarm'))), 'the warm-up never creates a window');
    assert.match(bg, /active: false/); assert.match(bg, /finally \{ chrome\.tabs\.remove\(tab\.id\)/);
  });

  await test('v2.2.1 LinkedIn: Makkah, Jeddah and Taif search by geoId (province only for nearby places without one)', () => {
    const P = SEARCH.linkedinPlan({ city: { id: 'makkah', cc: 'sa', near: ['jeddah', 'taif'] }, nearby: true, terms: ['Data Analyst'] });
    assert.equal(P.sweep[0].geoId, 102270457);
    assert.ok(P.rest.filter((x) => !x.remote).every((x) => [102141819, 104028027].includes(x.geoId)));
    const J = SEARCH.linkedinPlan({ city: { id: 'jeddah', cc: 'sa', near: ['makkah', 'rabigh'] }, nearby: true, terms: ['Data Analyst'] });
    assert.ok(J.rest.some((x) => x.geoId === 100955028), 'Rabigh → province');
    const u = new URL(S.linkedinUrl({ keyword: 'x', location: 'Mecca', geoId: 102270457 }));
    assert.equal(u.searchParams.get('geoId'), '102270457'); assert.equal(u.searchParams.get('location'), null);
    const R = SEARCH.linkedinPlan({ city: { id: 'riyadh', cc: 'sa', near: [] }, terms: ['x'] });
    assert.ok(!R.sweep[0].geoId, 'other cities keep location=');
  });

  await test('v2.2.1 strict city: localCityMatch never uses the section or channel city', () => {
    assert.equal(M.localCityMatch({ city: '', cities: [], cityHint: 'makkah', location: 'Makkah' }, 'makkah'), '');
    assert.equal(M.localCityMatch({ city: '', cities: [], cityHint: 'makkah' }, 'makkah', { nearby: true }), 'unclear');
    assert.equal(M.localCityMatch({ city: '', cities: [], cityHint: 'makkah', otherCities: ['الرياض'] }, 'makkah', { nearby: true }), '');
    assert.equal(M.localCityMatch({ city: 'jeddah', cities: ['jeddah'] }, 'makkah'), '');
    assert.equal(M.localCityMatch({ city: 'jeddah', cities: ['jeddah'] }, 'makkah', { nearby: true }), 'nearby');
    assert.equal(M.localCityMatch({ city: '', cities: ['makkah', 'jeddah'] }, 'makkah'), 'city');
    assert.equal(M.localCityMatch({ city: '', cities: [], remote: true }, 'makkah', { remote: true }), 'remote');
    const { ranked } = M.rankForCity([{ id: 'mj:1', title: 'كاشير', source: 'mourjan', url: 'https://www.mourjan.com/sa/mecca/jobs/vacancies/1/', location: 'Makkah', city: '', cities: [], otherCities: ['القنفذه'], date: new Date().toISOString() }], { cityId: 'makkah' });
    assert.equal(ranked.length, 0, 'a Qunfudhah ad in the Makkah section');
  });

  // ---------------- storage ----------------
  await test('v2.2.1 storage: schema 4 adds the local source flags (Bayt off) without overwriting choices; fetch state is never exported', async () => {
    const mem = {};
    globalThis.chrome = { storage: { local: { get: async (k) => { const ks = Array.isArray(k) ? k : [k]; return Object.fromEntries(ks.filter((x) => x in mem).map((x) => [x, JSON.parse(JSON.stringify(mem[x]))])); }, set: async (o) => { Object.assign(mem, JSON.parse(JSON.stringify(o))); }, clear: async () => { for (const k of Object.keys(mem)) delete mem[k]; } } } };
    Object.assign(mem, { schemaVersion: 3, search: { cityId: 'makkah', sources: { boards: true, linkedin: false, remoteApis: true, web: true } }, alerts: [{ id: 'a1', cityId: 'jeddah', sources: { web: false } }], sourceState: { tanqeeb: { warmedAt: 1 } }, localCache: { mourjan: {} }, settings: {} });
    await storage.migrateStorage();
    assert.equal(mem.schemaVersion, 4);
    assert.deepEqual(mem.search.sources, { boards: true, linkedin: false, remoteApis: true, web: true, mourjan: true, telegram: true, tanqeeb: true, naukrigulf: true, bayt: false });
    assert.equal(mem.alerts[0].sources.web, false); assert.equal(mem.alerts[0].sources.mourjan, true);
    mem.search.sources.telegram = false;
    await storage.migrateStorage();
    assert.equal(mem.search.sources.telegram, false, 'idempotent, user choice kept');
    const b = await storage.exportAll();
    assert.ok(!('sourceState' in b.data) && !('localCache' in b.data));
    await storage.importAll({ app: 'wazifati', version: 2, data: { profile: { name: 'x' }, sourceState: { evil: 1 }, localCache: { x: 1 } } });
    assert.deepEqual(mem.sourceState, { tanqeeb: { warmedAt: 1 } }, 'import ignores fetch state');
    assert.equal(storage.DEFAULT_SETTINGS.localWarmup, true); assert.equal(storage.DEFAULT_SETTINGS.telegramChannels, null);
    delete globalThis.chrome;
  });

  // ---------------- cosmetic fixes ----------------
  await test('v2.2.1 outreach: English messages use an English name and degree (transliterated / translated), Arabic stays Arabic', () => {
    const p = { name: 'محمد عبدالله العتيبي', degree: 'بكالوريوس محاسبة، جامعة الملك عبدالعزيز', skills: ['Excel', 'SAP', 'محاسبة'] };
    const en = O.recruiterMessage(p, { title: 'Accountant', company: 'Almarai' }, 'en');
    assert.ok(!/[\u0600-\u06FF]/.test(en), en);
    assert.match(en, /this is Mohammed\b/); assert.match(en, /Bachelor's degree in Accounting/);
    const body = O.renderTemplate('application', 'en', p, { title: 'Accountant', company: 'Almarai' }, '').body;
    assert.ok(!/[\u0600-\u06FF]/.test(body) && /Mohammed Abdullah Alotaibi/.test(body), body);
    const ar = O.recruiterMessage(p, { title: 'محاسب' }, 'ar');
    assert.match(ar, /محمد عبدالله العتيبي/); assert.match(ar, /بكالوريوس محاسبة/);
    assert.equal(O.nameFor({ name: 'محمد', nameEn: 'Mohamed Ali' }, 'en'), 'Mohamed Ali', 'a matching-language field wins');
    assert.equal(O.degreeFor({ degree: 'بكالوريوس نظم معلومات', education: ['Bachelor of Science in Information Systems, KAU, 2024'] }, 'en'), 'Bachelor of Science in Information Systems');
    assert.equal(O.degreeFor({ degree: 'Bachelor of Accounting' }, 'ar'), '', 'no English degree in Arabic copy');
    assert.deepEqual(['نورة الشهري', 'عبد الرحمن القرشي', 'سلمان بن خالد'].map(TR.transliterateName), ['Noura Alshehri', 'Abdulrahman Alqurashi', 'Salman bin Khalid']);
  });

  await test('v2.2.1 UI: hiring-post rows have no empty company line; dashboard time uses the browser time zone', () => {
    const sp = fs.readFileSync(path.join(ext, 'js/sidepanel.js'), 'utf8');
    assert.match(sp, /function rowMeta\(j, lang\)[\s\S]{0,600}return parts\.length \? h\('span', \{ class: 'meta' \}, \.\.\.parts\) : null;/); // v2.2.1 icon UI: company + place as icon items
    assert.ok(!/h\('span', \{ class: 'meta', dir: 'auto', text: \[j\.company/.test(sp), 'no unconditional meta span');
    const db = fs.readFileSync(path.join(ext, 'js/dashboard.js'), 'utf8');
    assert.match(db, /resolvedOptions\(\)\.timeZone/); assert.match(db, /dbMatchesAt', \{ d: fmtLocalTime\(/);
  });
}
