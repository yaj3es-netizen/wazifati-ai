// v2.2.2 unit checks: Naukrigulf and Tanqeeb parsers against REAL pages saved from Chromium on 2026-12-21
// (tests/fixtures/local/real, inline JS stripped, gzipped), the Naukrigulf Makkah slug, Bayt's real Cloudflare page,
// per-source empty / blocked / error states (one quiet status, no warm-up for a dead site, one failing source never
// takes the others down), storage-full fallback, service-worker listeners that cannot leave unhandled rejections,
// tracker contact data kept across screens and CSV, and the schema 3 → 4 upgrade from a full v2.2.0 profile.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const REAL_NOW = new Date(Date.UTC(2026, 11, 21, 9, 45)); // pages saved 2026-12-21 ~12:45 Riyadh time

export async function runV222(test, assert, { ext, root }) {
  const real = (n) => zlib.gunzipSync(fs.readFileSync(path.join(root, 'tests/fixtures/local/real', `${n}.html.gz`))).toString('utf8');
  const NG = await import(path.join(ext, 'js/local/naukrigulf.js'));
  const TQ = await import(path.join(ext, 'js/local/tanqeeb.js'));
  const BT = await import(path.join(ext, 'js/local/bayt.js'));
  const C = await import(path.join(ext, 'js/local/common.js'));
  const LOCAL = await import(path.join(ext, 'js/local/local.js'));
  const LS = await import(path.join(ext, 'js/local-search.js'));
  const TR = await import(path.join(ext, 'js/tracker.js'));
  const storage = await import(path.join(ext, 'js/storage.js'));
  const I = await import(path.join(ext, 'js/i18n.js'));

  // ---------------- Naukrigulf (real pages) ----------------
  await test('v2.2.2 Naukrigulf: Makkah uses "makkah-al-mukarramah" ("mecca" is a keyword search, "makkah" an empty page)', () => {
    assert.equal(NG.naukrigulfUrl({ city: 'makkah' }), 'https://www.naukrigulf.com/jobs-in-makkah-al-mukarramah?freshness=15');
    assert.equal(NG.naukrigulfUrl({ city: 'makkah', page: 2 }), 'https://www.naukrigulf.com/jobs-in-makkah-al-mukarramah-2?freshness=15');
    assert.equal(NG.naukrigulfUrl({ city: 'jeddah' }), 'https://www.naukrigulf.com/jobs-in-jeddah?freshness=15');
    // the real "jobs-in-mecca" page: one keyword hit, placed in Madinah → strict Makkah keeps none of it
    const kw = NG.parseNaukrigulf(real('naukrigulf-mecca-keyword'), { now: REAL_NOW });
    assert.equal(kw.jobs.filter((j) => j.city === 'makkah' || (j.cities || []).includes('makkah')).length, 0, JSON.stringify(kw.jobs.map((j) => j.location)));
  });
  await test('v2.2.2 Naukrigulf real Makkah page: every card parsed with title, company, location, date, snippet; Makkah strict', () => {
    const r = NG.parseNaukrigulf(real('naukrigulf-makkah-al-mukarramah'), { now: REAL_NOW });
    assert.equal(r.challenge, false);
    assert.ok(r.jobs.length >= 9, String(r.jobs.length));
    assert.equal(r.jobs.length, new Set(r.jobs.map((j) => j.id)).size);
    for (const j of r.jobs) {
      assert.ok(j.title && j.company && j.location && j.date && j.snippet.length > 30, JSON.stringify(j));
      assert.ok(!j.title.endsWith(j.company), `company split from title: ${j.title} / ${j.company}`);
      assert.ok(j.cities.includes('makkah'), j.location);
      assert.match(j.url, /^https:\/\/www\.naukrigulf\.com\/.+-jid-\d{12}$/);
    }
    const pd = r.jobs.find((j) => /Project Director/.test(j.title));
    assert.equal(pd.title, 'Project Director'); assert.equal(pd.company, 'Parsons Corporation'); // company inside the title link (web job)
  });
  await test('v2.2.2 Naukrigulf real Jeddah page: 30 cards, companies from the info-org link, total for paging', () => {
    const r = NG.parseNaukrigulf(real('naukrigulf-jeddah'), { now: REAL_NOW });
    assert.equal(r.jobs.length, 30);
    assert.ok(r.total > 30, String(r.total));
    assert.ok(r.jobs.every((j) => j.company && j.date && j.cities.includes('jeddah')), JSON.stringify(r.jobs.filter((j) => !j.company).map((j) => j.title)));
    assert.ok(r.jobs.filter((j) => C.withinDays(j, 15, { now: REAL_NOW.getTime() })).length >= 20);
  });
  await test('v2.2.2 Naukrigulf warm-up route: in-page card HTML → the same jobs as the page parser', () => {
    const h = real('naukrigulf-makkah-al-mukarramah');
    const cards = h.split(/(?=<div class="ng-box srp-tuple")/).slice(1).map((c) => ({ html: c.split('<div class="bellywidget"')[0] }));
    const viaDom = NG.naukrigulfItemsToJobs(cards, { now: REAL_NOW });
    const viaPage = NG.parseNaukrigulf(h, { now: REAL_NOW }).jobs;
    assert.deepEqual(viaDom.map((j) => [j.id, j.title, j.company]), viaPage.map((j) => [j.id, j.title, j.company]));
    assert.equal(typeof LOCAL.scrapeNaukrigulfInPage, 'function');
    const bg = fs.readFileSync(path.join(ext, 'background.js'), 'utf8');
    assert.match(bg, /naukrigulf: scrapeNaukrigulfInPage/);
  });

  await test('v2.2.2 Naukrigulf real fetch answer is an app shell (no cards) → read once in the warm-up tab, never "0 jobs, ok"', async () => {
    const shell = real('naukrigulf-spa-shell'); const page = real('naukrigulf-makkah-al-mukarramah');
    assert.equal(NG.isNaukrigulfShell(shell), true); assert.equal(NG.isNaukrigulfShell(page), false);
    assert.equal(NG.isNaukrigulfShell('<html><body>No jobs</body></html>'), false); assert.equal(C.isChallengePage(shell, 200), false);
    const cards = page.split(/(?=<div class="ng-box srp-tuple")/).slice(1).map((c) => ({ html: c.split('<div class="bellywidget"')[0] }));
    const warm = [];
    const fetchImpl = async () => ({ status: 200, text: async () => shell });
    const only = { mourjan: false, telegram: false, tanqeeb: false, naukrigulf: true, bayt: false, linkedinGeo: false };
    const r = await LOCAL.fetchLocalSources({ cityId: 'makkah', now: REAL_NOW, fetchImpl, warmup: async (u, kind) => { warm.push([u, kind]); return { ok: true, items: cards }; }, sources: only });
    assert.deepEqual(warm, [['https://www.naukrigulf.com/jobs-in-makkah-al-mukarramah?freshness=15', 'naukrigulf']]);
    assert.equal(r.bySource.naukrigulf.jobs, cards.length); assert.ok(cards.length >= 5); assert.equal(r.bySource.naukrigulf.status.makkah, 'dom');
    const none = await LOCAL.fetchLocalSources({ cityId: 'makkah', now: REAL_NOW, fetchImpl, warmup: async () => ({ ok: false, skipped: 'recent' }), sources: only });
    assert.equal(none.bySource.naukrigulf.jobs, 0); assert.equal(none.bySource.naukrigulf.status.makkah, 'end');
    const noTab = await LOCAL.fetchLocalSources({ cityId: 'makkah', now: REAL_NOW, fetchImpl, warmup: null, sources: only });
    assert.equal(noTab.bySource.naukrigulf.jobs, 0);
  });

  // ---------------- Tanqeeb (real pages) ----------------
  for (const [name, city] of [['tanqeeb-jeddah', 'jeddah'], ['tanqeeb-makkah', 'makkah']]) {
    await test(`v2.2.2 Tanqeeb real ${city} page: data-job-* fields, strict city, dates, next page`, () => {
      const r = TQ.parseTanqeeb(real(name), { now: REAL_NOW });
      assert.equal(r.challenge, false);
      assert.ok(r.jobs.length >= 20, String(r.jobs.length));
      assert.ok(r.jobs.every((j) => j.title && j.company && j.date && j.city === city && j.location === `${city === 'makkah' ? 'Makkah' : 'Jeddah'}, Saudi Arabia`), JSON.stringify(r.jobs.find((j) => !j.title || !j.company || !j.date || j.city !== city)));
      assert.ok(r.jobs.every((j) => /^https:\/\/saudi\.tanqeeb\.com\/jobs-in-[a-z-]+\/all\/jobs\/\d+\.html$/.test(j.url)));
      assert.ok(r.jobs.filter((j) => !j.promoted && C.withinDays(j, 15, { now: REAL_NOW.getTime() })).length >= 10);
      assert.ok(r.jobs.some((j) => j.promoted), 'promoted cards flagged');
      assert.ok(r.jobs.every((j) => !/^Full Time\s+(?:mourjan|LinkedIn)/i.test(j.snippet)), 'snippet is type · experience · category, not the card header');
      assert.equal(r.next, `https://saudi.tanqeeb.com${city === 'makkah' ? '/s/jobs/jobs-in-Saudi-Arabia/jobs-in-makkah' : '/s/jobs/jobs-in-jeddah'}/page/2?order_by=most_recent`);
    });
  }
  await test('v2.2.2 Tanqeeb: salary and source from the card data; Arabic original title kept for city matching', () => {
    const r = TQ.parseTanqeeb(real('tanqeeb-jeddah'), { now: REAL_NOW });
    assert.ok(r.jobs.some((j) => /^SAR \d/.test(j.salary)));
    assert.ok(r.jobs.some((j) => j.via === 'mourjan') && r.jobs.some((j) => j.via === 'jadarat') && r.jobs.some((j) => j.via === 'naukrigulf'), JSON.stringify([...new Set(r.jobs.map((j) => j.via))]));
    assert.ok(r.jobs.every((j) => j.via), 'every real card names where it came from');
    assert.ok(r.jobs.some((j) => j.titleAlt && /[\u0600-\u06FF]/.test(j.titleAlt)));
    // the synthetic-markup path (no data attributes) still works
    const tq = TQ.parseTanqeeb('<div class="JOB-00000000000000000000000000000000"><h2><a href="/jobs-in-saudi/all/jobs/021575669.html">Cashier</a></h2><p>On-site - Saudi - Makkah</p><p>3 hours ago</p></div>', { now: REAL_NOW });
    assert.equal(tq.jobs[0].city, 'makkah'); assert.equal(tq.jobs[0].title, 'Cashier');
  });

  // ---------------- Bayt (real Cloudflare page) ----------------
  await test('v2.2.2 Bayt: the real Cloudflare "Just a moment" page is a challenge (never parsed as 0 jobs)', () => {
    const h = real('bayt-cloudflare-challenge');
    assert.equal(C.isChallengePage(h, 403), true);
    assert.equal(BT.parseBayt(h, { status: 403 }).challenge, true);
  });

  // ---------------- empty / blocked / error states ----------------
  const only = (src) => ({ mourjan: false, telegram: false, tanqeeb: false, naukrigulf: false, bayt: false, linkedinGeo: false, ...src });
  await test('v2.2.2 states: a site that does not answer is "error" (no warm-up tab); a 403 is a bot check (one warm-up)', async () => {
    const warm = [];
    const warmup = async (u, kind) => { warm.push(kind); return { ok: true, items: [] }; };
    const dead = async () => { throw new TypeError('Failed to fetch'); };
    const a = await LOCAL.fetchLocalSources({ cityId: 'makkah', now: REAL_NOW, fetchImpl: dead, warmup, sources: only({ naukrigulf: true, tanqeeb: true }) });
    assert.equal(a.bySource.naukrigulf.status.makkah, 'error'); assert.equal(a.bySource.tanqeeb.status.makkah, 'error');
    assert.deepEqual(warm, [], 'no tab for a site that is down');
    const e503 = await LOCAL.fetchLocalSources({ cityId: 'jeddah', now: REAL_NOW, fetchImpl: async () => ({ status: 503, text: async () => 'Service Unavailable' }), warmup, sources: only({ naukrigulf: true }) });
    assert.equal(e503.bySource.naukrigulf.status.jeddah, 'error'); assert.deepEqual(warm, []);
    const f403 = await LOCAL.fetchLocalSources({ cityId: 'jeddah', now: REAL_NOW, fetchImpl: async () => ({ status: 403, text: async () => '<html><title>403 Forbidden</title></html>' }), warmup, sources: only({ tanqeeb: true }) });
    assert.equal(f403.bySource.tanqeeb.status.jeddah, 'challenge'); assert.deepEqual(warm, ['tanqeeb']);
    const empty = await LOCAL.fetchLocalSources({ cityId: 'jeddah', now: REAL_NOW, fetchImpl: async () => ({ status: 200, text: async () => '<html><body>No jobs</body></html>' }), warmup, sources: only({ naukrigulf: true }) });
    assert.equal(empty.bySource.naukrigulf.jobs, 0); assert.equal(empty.bySource.naukrigulf.status.jeddah, 'end');
  });
  await test('v2.2.2 states: one source throwing never rejects the search; the others still return jobs', async () => {
    const page = real('naukrigulf-jeddah');
    const fetchImpl = async (u) => ({ status: 200, text: async () => (/naukrigulf/.test(u) ? page : '<html></html>') });
    const warmup = async () => { throw new Error('tab crashed'); };
    const r = await LOCAL.fetchLocalSources({ cityId: 'jeddah', now: REAL_NOW, fetchImpl: async (u) => (/tanqeeb/.test(u) ? { status: 202, text: async () => '' } : fetchImpl(u)), warmup, sources: only({ naukrigulf: true, tanqeeb: true }) });
    assert.equal(r.bySource.tanqeeb.status, 'error'); assert.match(r.bySource.tanqeeb.error, /tab crashed/);
    assert.ok(r.bySource.naukrigulf.jobs >= 30 && r.jobs.some((j) => j.source === 'naukrigulf'));
  });
  await test('v2.2.2 states: localSummary → one status per source (error only when nothing came back and every part failed)', () => {
    const s = LS.localSummary({
      naukrigulf: { jobs: 0, status: { makkah: 'error' } }, mourjan: { jobs: 0, status: { 'makkah:ar': 'HTTP 503', 'makkah:en': 'Failed to fetch' } },
      telegram: { jobs: 12, status: { a: 'HTTP 404', b: 'cutoff' } }, tanqeeb: { jobs: 0, status: { makkah: 'challenge' } }, bayt: { jobs: 0, status: { makkah: 'needs-visit' } }, empty: { jobs: 0, status: { makkah: 'end' } },
    });
    assert.deepEqual(Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v.status])), { naukrigulf: 'error', mourjan: 'error', telegram: 'ok', tanqeeb: 'challenge', bayt: 'needs-visit', empty: 'ok' });
    assert.deepEqual(LS.localSummary({ error: 'boom' }, ['mourjan', 'naukrigulf']), { mourjan: { jobs: 0, requests: 0, status: 'error' }, naukrigulf: { jobs: 0, requests: 0, status: 'error' } });
    assert.equal(LS.localSummary(null), null);
  });
  await test('v2.2.2 states: storage full → results still returned, page cache dropped instead', async () => {
    const mem = LS.memoryStore();
    let fails = 1; const sets = [];
    const store = { get: mem.get, set: async (o) => { sets.push(Object.keys(o.localCache || {}).length); if (fails-- > 0) throw new Error('QUOTA_BYTES quota exceeded'); return mem.set(o); } };
    const page = real('naukrigulf-jeddah');
    const r = await LS.fetchLocalCached({ cityId: 'jeddah', store, gapMs: 0, now: REAL_NOW, fetchImpl: async (u) => ({ ok: true, status: 200, text: async () => (/naukrigulf/.test(u) ? page : '<html></html>') }), sources: { mourjan: true, telegram: false, tanqeeb: false, naukrigulf: true, bayt: false } });
    assert.ok(r.jobs.length > 0 && sets.length === 2, JSON.stringify(sets));
    assert.deepEqual(mem.data.localCache, {});
  });
  await test('v2.2.2 copy: one short note per state, EN + AR, no slash forms, no em-dash', () => {
    for (const k of ['localDown', 'searchFail', 'localChallenge', 'baytVisit']) {
      for (const l of ['en', 'ar']) {
        const v = I.t(k, { s: 'Naukrigulf' }, l);
        assert.ok(v && v !== k && v.length <= 70 && !/—/.test(v) && !/[\u0600-\u06FF]\/[\u0600-\u06FF]/.test(v), `${l} ${k}: ${v}`);
      }
    }
    assert.equal(I.t('localDown', { s: 'Naukrigulf' }, 'en'), 'Naukrigulf didn’t respond. We’ll retry next search.');
    const sp = fs.readFileSync(path.join(ext, 'js/sidepanel.js'), 'utf8');
    assert.match(sp, /t\('localDown', \{ s: down\.join\(and\) \}\)/);
    assert.match(sp, /state\.searchError \? t\('searchFail'\)/);
  });

  // ---------------- service worker: no unhandled rejections from chrome.* calls ----------------
  await test('v2.2.2 service worker: async listeners are wrapped, chrome.* promises are awaited or caught, menus check lastError', () => {
    const bg = fs.readFileSync(path.join(ext, 'background.js'), 'utf8');
    assert.ok(!/addListener\(async/.test(bg), 'every async listener goes through safe()');
    for (const call of ['notifications.create', 'tabs.create', 'alarms.create', 'notifications.clear']) {
      for (const m of bg.matchAll(new RegExp(`chrome\\.${call.replace('.', '\\.')}\\(`, 'g'))) {
        const before = bg.slice(Math.max(0, m.index - 14), m.index);
        assert.ok(/quiet\($|await $|return $/.test(before), `${call} at ${bg.slice(0, m.index).split('\n').length}: ${before}`);
      }
    }
    assert.equal((bg.match(/contextMenus\.create\([^;]*noLastError\);/g) || []).length, 2);
    assert.match(bg, /\/\^https\?:\\\/\\\/\/i\.test\(job\.url/);
  });

  // ---------------- data in step across screens ----------------
  await test('v2.2.2 tracker: phone and last contact survive save, CSV export and import; sends stamp the tracker entry', () => {
    const e = TR.makeEntry({ title: 'Cashier', company: 'Panda', url: 'https://x.test/1', contact: { emails: ['hr@panda.test'], phones: ['966501234567'] }, match: { score: 71 }, lastContactAt: '2026-12-20T10:00:00.000Z', lastContactVia: 'whatsapp' });
    assert.equal(e.contactPhone, '966501234567'); assert.equal(e.matchScore, 71); assert.equal(e.lastContactVia, 'whatsapp');
    const csv = TR.toCSV([e]);
    assert.ok(csv.startsWith('\uFEFFtitle,company,location,url,status'));
    const back = TR.fromCSV(csv)[0];
    assert.equal(back.contactPhone, '966501234567'); assert.equal(back.lastContactAt, '2026-12-20T10:00:00.000Z'); assert.equal(back.contactEmail, 'hr@panda.test');
    const sp = fs.readFileSync(path.join(ext, 'js/sidepanel.js'), 'utf8');
    assert.match(sp, /sendGmail\(\{ to: \$\('#orEmail'\)[^\n]*\)\) await noteSent\(\$\('#orJob'\)\.value, 'gmail'\)/);
    assert.match(sp, /sendWhatsApp\(\{ phone: \$\('#orPhone'\)[^\n]*\)\) await noteSent\(\$\('#orJob'\)\.value, 'whatsapp'\)/);
    assert.match(sp, /contactPhone: waNumber\(phone\) \|\| phone, lastContactAt/);
    // a tracker change made elsewhere (dashboard, "Save job" menu) also refreshes the Messages job list and the saved marks
    assert.match(sp, /changes\.tracker && !document\.hasFocus\(\)\) \{[^\n]*renderOutreachJobs\(\);[^\n]*renderJobs\(\)/);
  });
  await test('v2.2.2 storage: a full v2.2.0 profile (schema 3) upgrades to 4 with every user value kept', async () => {
    const mem = {};
    globalThis.chrome = { storage: { local: { get: async (k) => { const ks = Array.isArray(k) ? k : [k]; return Object.fromEntries(ks.filter((x) => x in mem).map((x) => [x, JSON.parse(JSON.stringify(mem[x]))])); }, set: async (o) => { Object.assign(mem, JSON.parse(JSON.stringify(o))); } } } };
    const v220 = {
      schemaVersion: 3,
      settings: { lang: 'ar', theme: 'dark', reminderDays: 5, dailyGoal: 3, aiProviders: [{ id: 'gemini', key: 'k', on: true }] },
      profile: { name: 'سارة', gender: 'f', skills: ['Excel'], cvParsedAt: '2026-12-10T08:00:00.000Z' },
      search: { cityId: 'jeddah', nearby: true, remote: false, days: 30, level: 'entry', exclude: ['sales'], sources: { boards: true, linkedin: true, remoteApis: false, web: false } },
      alerts: [{ id: 'a1', cityId: 'makkah', sources: { web: false, linkedin: true }, seen: ['x'] }],
      tracker: [{ id: 't1', title: 'Accountant', company: 'Almarai', url: 'https://x.test/a', status: 'applied', appliedAt: '2026-12-11T09:00:00.000Z', followUpAt: '2026-12-18T09:00:00.000Z', contactEmail: 'hr@almarai.test' }, null, { title: 'no id' }],
      answers: [{ id: 'q1', q: 'Notice period?', a: '30 days' }],
      keywords: [{ term: 'محاسب', on: true }],
      jobsCache: { at: '2026-12-15T10:00:00.000Z', cityId: 'jeddah', ranked: [{ id: 'gh:1', title: 'Accountant', match: { score: 80, where: 'city' } }], bySource: { greenhouse: 1 } },
    };
    Object.assign(mem, JSON.parse(JSON.stringify(v220)));
    await storage.migrateStorage();
    assert.equal(mem.schemaVersion, 4);
    assert.equal(mem.settings.lang, 'ar'); assert.equal(mem.settings.theme, 'dark'); assert.equal(mem.settings.reminderDays, 5); assert.equal(mem.settings.localWarmup, true);
    assert.deepEqual(mem.profile, v220.profile);
    assert.deepEqual({ ...mem.search, sources: undefined }, { ...v220.search, sources: undefined });
    assert.deepEqual(mem.search.sources, { ...v220.search.sources, mourjan: true, telegram: true, tanqeeb: true, naukrigulf: true, bayt: false });
    assert.equal(mem.alerts[0].sources.linkedin, true); assert.equal(mem.alerts[0].sources.web, false); assert.equal(mem.alerts[0].sources.naukrigulf, true); assert.deepEqual(mem.alerts[0].seen, ['x']);
    assert.deepEqual(mem.tracker, [v220.tracker[0]], 'malformed rows dropped, the real one untouched');
    assert.deepEqual(mem.answers, v220.answers); assert.deepEqual(mem.keywords, v220.keywords); assert.deepEqual(mem.jobsCache, v220.jobsCache);
    assert.equal(LS.localSummary(mem.jobsCache.local), null, 'an old cache without local statuses shows no note');
    const snap = JSON.stringify(mem);
    await storage.migrateStorage();
    assert.equal(JSON.stringify(mem), snap, 'second run changes nothing');
    delete globalThis.chrome;
  });
}
