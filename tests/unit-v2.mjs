// v2.0 unit checks (Wazifati AI): dashboard statistics, "one location" ranking + widening, GCC location data,
// Fursa v1.x → v2 storage migration and backups, rebrand + i18n coverage for the new pages, DOM-safety scans.
import fs from 'node:fs';
import path from 'node:path';

export async function runV2(test, assert, { ext, root }) {
  const { kpis, pipeline, weeklyApplications, followUps, topMatches, startOfWeek } = await import(path.join(ext, 'js/stats.js'));
  const { rankForLocation, countryOf, locationMatches, filterAndRank, remoteFitsGcc } = await import(path.join(ext, 'js/match.js'));
  const { normalizeUrl } = await import(path.join(ext, 'js/tracker.js'));
  const { STRINGS } = await import(path.join(ext, 'js/i18n.js'));
  const dict = JSON.parse(fs.readFileSync(path.join(ext, 'data/keywords.json'), 'utf8'));
  const loc = (id) => dict.locations.find((l) => l.id === id);

  const NOW = new Date('2026-12-17T12:00:00'); // a Thursday
  const d = (days) => new Date(NOW.getTime() - days * 864e5).toISOString();
  const T = [
    { id: '1', title: 'A', status: 'saved', savedAt: d(1), updatedAt: d(1) },
    { id: '2', title: 'B', status: 'applied', savedAt: d(3), appliedAt: d(2), followUpAt: d(0.5), updatedAt: d(2) },
    { id: '3', title: 'C', status: 'interview', savedAt: d(20), appliedAt: d(15), updatedAt: d(5) },
    { id: '4', title: 'D', status: 'offer', savedAt: d(40), appliedAt: d(30), updatedAt: d(3) },
    { id: '5', title: 'E', status: 'rejected', savedAt: d(25), appliedAt: d(24), followUpAt: d(1), updatedAt: d(4) },
    { id: '6', title: 'F', status: 'applied', savedAt: d(9), appliedAt: d(8), followUpAt: new Date(NOW.getTime() + 3 * 864e5).toISOString(), updatedAt: d(8) },
    { id: '7', title: 'G', status: 'applied', savedAt: d(70), appliedAt: d(70), followUpAt: d(2), followUpDone: true, updatedAt: d(60) },
  ];

  await test('v2 stats: KPIs (applications, this week, interviews, offers, response rate, due)', () => {
    const k = kpis(T, NOW);
    assert.equal(k.total, 7); assert.equal(k.saved, 1); assert.equal(k.applied, 6);
    assert.equal(k.appliedThisWeek, 1); assert.equal(k.interviews, 2); assert.equal(k.offers, 1);
    assert.equal(k.responseRate, Math.round((3 / 6) * 100)); // interview + offer + rejected of 6 applications
    assert.equal(k.followUpsDue, 1); // #2 only: #5 rejected, #7 done, #6 in the future
    assert.deepEqual(kpis([], NOW), { total: 0, saved: 0, applied: 0, interviews: 0, offers: 0, responseRate: 0, appliedThisWeek: 0, followUpsDue: 0 });
  });
  await test('v2 stats: pipeline groups by status, newest activity first, unknown status → saved', () => {
    const p = pipeline([...T, { id: 'x', title: 'X', status: 'weird', updatedAt: d(0) }]);
    assert.deepEqual(Object.keys(p), ['saved', 'applied', 'interview', 'offer', 'rejected']);
    assert.deepEqual(p.applied.map((j) => j.id), ['2', '6', '7']);
    assert.deepEqual(p.saved.map((j) => j.id), ['x', '1']);
  });
  await test('v2 stats: applications per week (8 weeks, Sunday start, old/future ignored)', () => {
    assert.equal(startOfWeek(NOW, 0).getDay(), 0);
    assert.equal(startOfWeek(NOW, 1).getDay(), 1);
    const w = weeklyApplications([...T, { id: 'f', appliedAt: new Date(NOW.getTime() + 864e5).toISOString() }, { id: 'bad', appliedAt: 'nope' }], { weeks: 8, now: NOW, weekStart: 0 });
    assert.equal(w.length, 8);
    assert.ok(w.every((x, i) => !i || x.start > w[i - 1].start));
    assert.equal(w[7].count, 1); // #2 (2 days ago, same week)
    assert.equal(w.reduce((a, x) => a + x.count, 0), 5); // #7 is 70 days old → outside 8 weeks
  });
  await test('v2 stats: follow-ups due now vs next 7 days (done / offer / rejected excluded)', () => {
    const f = followUps(T, { now: NOW, days: 7 });
    assert.deepEqual(f.due.map((j) => j.id), ['2']);
    assert.deepEqual(f.upcoming.map((j) => j.id), ['6']);
  });
  await test('v2 stats: top matches skip tracked (normalised URL) and senior roles', () => {
    const ranked = [{ url: 'https://x.com/a?utm_source=li', match: { score: 90 } }, { url: 'https://x.com/b', match: { score: 80, senior: true } }, { url: 'https://x.com/c', match: { score: 70 } }, { title: 'no url' }];
    assert.deepEqual(topMatches(ranked, [{ url: 'https://www.x.com/a' }], 8, normalizeUrl).map((j) => j.url), ['https://x.com/c']);
  });

  await test('v2 locations: GCC countries in the dictionary, every city has a country entry', () => {
    const ccs = [...new Set(dict.locations.filter((l) => l.cc).map((l) => l.cc))].sort();
    assert.deepEqual(ccs, ['ae', 'bh', 'kw', 'om', 'qa', 'sa']);
    for (const cc of ccs) assert.ok(dict.locations.some((l) => l.cc === cc && (l.kind === 'country' || l.id === 'saudi')), cc);
    assert.equal(new Set(dict.locations.map((l) => l.id)).size, dict.locations.length);
    assert.ok(dict.locations.every((l) => l.en && l.ar));
  });
  await test('v2 locations: country entries match their cities and short names (UAE, Qatar…)', () => {
    assert.ok(locationMatches({ location: 'Dubai, United Arab Emirates' }, [loc('uae')]));
    assert.ok(locationMatches({ location: 'Abu Dhabi - UAE' }, [loc('uae')]));
    assert.ok(locationMatches({ location: 'الدوحة' }, [loc('qatar')]));
    assert.ok(locationMatches({ location: 'Office', country: 'om' }, [loc('oman')]));
    assert.ok(!locationMatches({ location: 'Riyadh, Saudi Arabia' }, [loc('uae')]));
    assert.ok(locationMatches({ location: 'Kuwait City, Kuwait' }, [loc('kuwait')]));
    assert.equal(countryOf(loc('jeddah'), dict.locations).id, 'saudi');
    assert.equal(countryOf(loc('dubai'), dict.locations).id, 'uae');
    assert.equal(countryOf(loc('uae'), dict.locations).id, 'uae');
    assert.equal(countryOf(loc('remote'), dict.locations), null);
  });
  const jobs = [
    { url: 'u1', title: 'Data Analyst', location: 'Riyadh, Saudi Arabia', date: '2026-12-01' },
    { url: 'u2', title: 'Junior Data Analyst', location: 'Jeddah, Saudi Arabia' },
    { url: 'u3', title: 'Data Analyst', location: 'Remote - EMEA', remote: true },
    { url: 'u4', title: 'Senior Data Analyst', location: 'Riyadh' },
    { url: 'u5', title: 'Data Analyst', location: 'Dubai, UAE' },
    { url: 'u6', title: 'Chef', location: 'Riyadh' },
    { url: 'u7', title: 'Data Analyst', location: 'Remote - USA', remote: true },
  ];
  const kw = [{ term: 'Data Analyst' }];
  await test('v2 one location: chosen city first; widened to country + remote only when few matches', () => {
    const r = rankForLocation(jobs, loc('riyadh'), { keywords: kw }, dict.locations, 5);
    assert.deepEqual(r.ranked.map((j) => j.url), ['u1', 'u2', 'u3']); // Riyadh first, then Jeddah (Saudi), then remote; senior + Dubai + Chef out
    assert.equal(r.widened, true);
    assert.deepEqual(r.locations.map((l) => l.id), ['riyadh', 'saudi', 'remote']);
    const enough = rankForLocation(jobs, loc('riyadh'), { keywords: kw }, dict.locations, 1);
    assert.deepEqual(enough.ranked.map((j) => j.url), ['u1']);
    assert.equal(enough.widened, false);
    const rem = rankForLocation(jobs, loc('remote'), { keywords: kw }, dict.locations, 5);
    assert.deepEqual(rem.ranked.map((j) => j.url), ['u3']);
    assert.equal(rem.widened, false);
    const uae = rankForLocation(jobs, loc('dubai'), { keywords: kw }, dict.locations, 5);
    assert.deepEqual(uae.ranked.map((j) => j.url), ['u5', 'u3']);
    assert.equal(filterAndRank(jobs, { keywords: kw, locations: [loc('saudi')] }).length, 3);
  });
  await test('v2 one location: widening skips remote roles limited to another region (Remote - USA), keeps EMEA/global', () => {
    assert.equal(remoteFitsGcc({ location: 'Remote - USA' }), false);
    assert.equal(remoteFitsGcc({ location: 'Remote (Canada)' }), false);
    assert.equal(remoteFitsGcc({ location: 'Remote - EMEA' }), true);
    assert.equal(remoteFitsGcc({ location: 'Global Remote' }), true);
    assert.equal(remoteFitsGcc({ location: 'Remote' }), true);
    assert.equal(remoteFitsGcc({ location: 'Remote, UK / Dubai' }), true);
    const r = rankForLocation(jobs, loc('riyadh'), { keywords: kw }, dict.locations, 5);
    assert.ok(!r.ranked.some((j) => j.url === 'u7'));
  });
  await test('v2.1 region-limited remote roles (Dropbox "Remote - US: Select locations") never reach GCC results', () => {
    for (const l of ['Remote - US: Select locations', 'US-Remote', 'Remote - United States', 'Remote (US & Canada)', 'Remote - Europe', 'Remote - Kenya', 'Remote - LATAM']) assert.equal(remoteFitsGcc({ location: l, remote: true }), false, l);
    assert.equal(remoteFitsGcc({ location: 'Remote', country: 'US', remote: true }), false, 'Lever/SmartRecruiters country code outside the GCC');
    for (const l of ['Remote - EMEA', 'Remote – Worldwide', 'Remote - Middle East', 'Remote, Saudi Arabia', 'Anywhere', 'Remote']) assert.equal(remoteFitsGcc({ location: l, remote: true }), true, l);
    assert.equal(remoteFitsGcc({ location: 'Remote', country: 'sa', remote: true }), true);
    const dropbox = { url: 'd1', title: 'Backend Product Software Engineer, Data Analyst Platform', company: 'Dropbox', location: 'Remote - US: Select locations', remote: true };
    const global = { url: 'g1', title: 'Data Analyst', company: 'Metabase', location: 'Global Remote', remote: true };
    const pool = [...jobs, dropbox, global];
    const wide = rankForLocation(pool, loc('riyadh'), { keywords: kw }, dict.locations, 5).ranked.map((j) => j.url);
    assert.ok(!wide.includes('d1') && wide.includes('g1'), JSON.stringify(wide));
    const rem = rankForLocation(pool, loc('remote'), { keywords: kw }, dict.locations, 5).ranked.map((j) => j.url);
    assert.ok(!rem.includes('d1') && rem.includes('g1'), JSON.stringify(rem));
    // advanced search with "Remote" ticked: the same rule applies
    const adv = filterAndRank(pool, { keywords: kw, locations: [loc('riyadh'), loc('remote')] }).map((j) => j.url);
    assert.ok(!adv.includes('d1') && !adv.includes('u7') && adv.includes('g1') && adv.includes('u3'), JSON.stringify(adv));
  });

  // ---------- storage migration with a mocked chrome.storage.local ----------
  const mem = {};
  globalThis.chrome = { storage: { local: {
    get: async (keys) => Object.fromEntries((Array.isArray(keys) ? keys : [keys]).filter((k) => k in mem).map((k) => [k, structuredClone(mem[k])])),
    set: async (o) => { Object.assign(mem, structuredClone(o)); },
    clear: async () => { for (const k of Object.keys(mem)) delete mem[k]; },
  } } };
  const storage = await import(path.join(ext, 'js/storage.js'));
  await test('v2 migration: Fursa v1.x storage → schemaVersion 2 (AI settings, bad rows dropped, data kept, idempotent)', async () => {
    await chrome.storage.local.set({
      profile: { name: 'Omar' }, onboardingDone: true, answers: [{ id: 'a', q: 'Q?', a: 'A' }, null, { a: 'no question' }],
      tracker: [{ id: 't1', title: 'Accountant', status: 'applied' }, { title: 'no id' }, 'garbage'], locations: 'riyadh',
      settings: { lang: 'ar', ai: { enabled: true, baseUrl: 'https://openrouter.ai/api/v1', apiKey: 'sk-or-x', model: 'm' } },
    });
    const r = await storage.migrateStorage();
    assert.equal(r.migrated, true);
    assert.equal(mem.schemaVersion, 4);
    assert.equal(mem.migratedFrom.from, '1.x');
    assert.equal(mem.search.cityId, ''); // v2.2: one city (none chosen in Fursa) + strict search defaults
    assert.equal(mem.search.days, 15);
    assert.deepEqual(mem.tracker.map((j) => j.id), ['t1']);
    assert.deepEqual(mem.answers.map((x) => x.id), ['a']);
    assert.deepEqual(mem.locations, ['saudi', 'remote']);
    assert.equal(mem.settings.lang, 'ar');
    assert.equal(mem.settings.aiProviders[0].id, 'openrouter');
    assert.equal(mem.settings.aiProviders[0].apiKey, 'sk-or-x');
    assert.equal(mem.profile.name, 'Omar');
    assert.deepEqual(await storage.migrateStorage(), { migrated: false }); // second run is a no-op
  });
  await test('v2 migration: fresh install just stamps the schema (nothing invented)', async () => {
    await chrome.storage.local.clear();
    assert.deepEqual(await storage.migrateStorage(), { migrated: false });
    assert.deepEqual(Object.keys(mem).sort(), ['schemaVersion', 'search']);
    assert.equal(mem.search.cityId, '');
  });
  await test('v2 backups: export is app "wazifati" v2 without keys; Fursa + Wazifati backups import; others refused', async () => {
    await chrome.storage.local.clear();
    await chrome.storage.local.set({ profile: { name: 'Sara' }, jobsCache: { ranked: [] }, settings: { aiKey: { key: 'AIzaSyD-secret-key-123456789012345', provider: 'gemini' }, aiProviders: [{ id: 'groq', apiKey: 'gsk_secret', enabled: true }] } });
    const b = await storage.exportAll();
    assert.equal(b.app, 'wazifati'); assert.equal(b.version, 2);
    assert.ok(!JSON.stringify(b).includes('gsk_secret') && !JSON.stringify(b).includes('AIzaSyD-secret')); assert.ok(!('jobsCache' in b.data));
    await chrome.storage.local.clear();
    assert.equal(await storage.importAll({ app: 'fursa', version: 1, data: { profile: { name: 'Fursa user' }, tracker: [{ id: 'z', title: 'HR' }], settings: { ai: { apiKey: '' } } } }), 3);
    assert.equal(mem.profile.name, 'Fursa user'); assert.equal(mem.schemaVersion, 4); assert.ok(Array.isArray(mem.settings.aiProviders));
    assert.ok(await storage.importAll(b));
    assert.equal(mem.profile.name, 'Sara');
    await assert.rejects(storage.importAll({ app: 'other', data: {} }), /Wazifati AI \(or Fursa\) backup/);
    await assert.rejects(storage.importAll({ app: 'fursa', data: null }));
  });
  delete globalThis.chrome;

  // ---------- rebrand, i18n coverage, DOM safety ----------
  await test('v2 rebrand: user-facing names are Wazifati AI / وظيفتي (Fursa only named for migration)', () => {
    const m = JSON.parse(fs.readFileSync(path.join(ext, 'manifest.json'), 'utf8'));
    assert.equal(m.version, '2.2.2');
    const en = JSON.parse(fs.readFileSync(path.join(ext, '_locales/en/messages.json'), 'utf8'));
    const ar = JSON.parse(fs.readFileSync(path.join(ext, '_locales/ar/messages.json'), 'utf8'));
    assert.match(en.extName.message, /^Wazifati AI/); assert.equal(en.extShortName.message, 'Wazifati AI');
    assert.match(ar.extName.message, /^وظيفتي/);
    assert.equal(STRINGS.en.appName, 'Wazifati AI'); assert.equal(STRINGS.ar.appName, 'وظيفتي');
    const fursaKeys = Object.keys(STRINGS.en).filter((k) => /fursa/i.test(STRINGS.en[k]) || /فرصة/.test(STRINGS.ar[k]) && !/فرصة (وظيفية|لمناقشة)/.test(STRINGS.ar[k]));
    assert.deepEqual(fursaKeys.sort(), ['restoreTip']); // the restore tooltip (first run + dashboard) names Fursa backups
    for (const f of ['sidepanel.html', 'dashboard.html', 'onboarding.html', 'background.js', 'js/sidepanel.js', 'js/dashboard.js', 'js/outreach.js', 'content/autofill.js', 'privacy.html']) {
      // code comments may explain the Fursa heritage; user-visible text and strings may not (privacy policy: migration notes only)
      const s = fs.readFileSync(path.join(ext, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
      const hits = (s.match(/Fursa|فرصة(?! (وظيفية|لمناقشة))/g) || []).length;
      const allowed = f === 'privacy.html' ? 6 : 0;
      assert.ok(hits <= allowed, `${f}: ${hits} brand hits`);
    }
  });
  await test('v2 i18n: every key used by the dashboard + first run exists in EN and AR; no raw keys', () => {
    for (const f of ['dashboard.html', 'sidepanel.html']) {
      const html = fs.readFileSync(path.join(ext, f), 'utf8');
      const used = [...html.matchAll(/data-i18n(?:-placeholder|-title|-aria)?="(\w+)"/g)].map((m) => m[1]);
      assert.deepEqual(used.filter((k) => !STRINGS.en[k] || !STRINGS.ar[k]), [], f);
    }
    for (const f of ['js/dashboard.js', 'js/sidepanel.js']) {
      const js = fs.readFileSync(path.join(ext, f), 'utf8');
      const used = [...js.matchAll(/\bt\('(\w+)'/g)].map((m) => m[1]);
      assert.deepEqual([...new Set(used.filter((k) => !STRINGS.en[k] || !STRINGS.ar[k]))], [], f);
    }
    for (const k of Object.keys(STRINGS.en)) { assert.ok(STRINGS.en[k].trim(), `empty en ${k}`); assert.ok(STRINGS.ar[k].trim(), `empty ar ${k}`); }
    assert.ok(/[\u0600-\u06FF]/.test(STRINGS.ar.ocTitle) && /[\u0600-\u06FF]/.test(STRINGS.ar.dbPipeline));
  });
  await test('v2.1 copy: no dead strings – every EN/AR key is used by a page, a script or a dynamic key family', () => {
    let src = '';
    for (const f of ['sidepanel.html', 'dashboard.html']) src += fs.readFileSync(path.join(ext, f), 'utf8');
    const walk = (dir) => { for (const f of fs.readdirSync(dir)) { const p = path.join(dir, f); if (fs.statSync(p).isDirectory()) { if (!['lib', 'fonts'].includes(f)) walk(p); } else if (p.endsWith('.js') && !p.endsWith('i18n.js')) src += fs.readFileSync(p, 'utf8'); } };
    walk(ext);
    const used = new Set([...src.matchAll(/data-i18n(?:-placeholder|-title|-aria)?="([\w-]+)"/g), ...src.matchAll(/'([A-Za-z_][\w-]*)'/g)].map((m) => m[1]));
    const dynamic = /^(aiStatus_|aiErr_|aiKey_|sendErr_|wa_|gm_|last\d+$)/; // built as t(`aiStatus_${status}`) etc.
    const dead = Object.keys(STRINGS.en).filter((k) => !used.has(k) && !dynamic.test(k));
    assert.deepEqual(dead, []);
  });
  await test('v2.1 copy: short labels – nav/menu/buttons ≤ 3 words, first-run strings short (EN + AR)', async () => {
    const labels = ['tabHome', 'tabJobs', 'tabTracker', 'tabProfile', 'tabSettings', 'tabKeywords', 'tabOutreach', 'tabAnswers', 'ocGo', 'ocLoc', 'ocCvDrop', 'wzNoCv', 'ocRestore', 'wzSkip', 'bigFill', 'bigFind', 'bigTrack', 'dashOpen', 'applyKit', 'fetchJobs', 'kitApplied', 'save', 'saveTracker', 'open', 'menuDark', 'menuLight', 'help', 'kpiApplied', 'kpiInterviews', 'kpiResponse', 'kpiDue', 'dbPipeline', 'dbFollow', 'dbMatches', 'dbAnswers', 'dbData', 'sendGmail', 'sendWa', 'fApply', 'fAlert', 'aiKeySave', 'tourNext', 'tourSkip', 'insGap', 'insPrep'];
    for (const l of ['en', 'ar']) for (const k of labels) assert.ok(STRINGS[l][k].trim().split(/\s+/).length <= 3, `${l}.${k}: ${STRINGS[l][k]}`);
    // measured as the user reads them: rendered for each gender (m, f, neutral) and a two-digit count
    const { t: tr, setGender } = await import(path.join(ext, 'js/i18n.js'));
    for (const g of ['m', 'f', '']) { setGender(g); for (const l of ['en', 'ar']) for (const k of ['ocTitle', 'ocSub', 'ocCvHint', 'results', 'cvParsed']) assert.ok(tr(k, { n: 12 }, l).length <= 45, `${l}.${k}[${g}]: ${tr(k, { n: 12 }, l)}`); }
    setGender('');
    // nothing on the main screens reads like a paragraph
    const long = Object.entries(STRINGS.en).filter(([k, v]) => v.length > 120 && !['stConfirmDelete', 'waLinkText', 'tour1B', 'tour3B'].includes(k)).map(([k]) => k);
    assert.deepEqual(long, []);
  });
  await test('v2.1 fonts: IBM Plex Sans Arabic bundled locally (WOFF2) with its OFL licence; CSS loads no remote fonts', () => {
    for (const w of ['Regular', 'Medium', 'SemiBold']) { const b = fs.readFileSync(path.join(ext, `fonts/IBMPlexSansArabic-${w}.woff2`)); assert.equal(b.subarray(0, 4).toString('latin1'), 'wOF2'); }
    assert.match(fs.readFileSync(path.join(ext, 'licenses/IBMPlexSansArabic-OFL.txt'), 'utf8'), /SIL Open Font License, Version 1\.1/);
    assert.match(fs.readFileSync(path.join(root, 'licenses/IBMPlexSansArabic-OFL.txt'), 'utf8'), /Reserved Font Name "Plex"/);
    for (const f of ['css/app.css', 'css/dashboard.css', 'css/page.css']) { const css = fs.readFileSync(path.join(ext, f), 'utf8'); assert.ok(!/@import\s+url\(\s*['"]?https?:|url\(\s*['"]?https?:/i.test(css), f); }
    assert.match(fs.readFileSync(path.join(ext, 'css/app.css'), 'utf8'), /url\("\.\.\/fonts\/IBMPlexSansArabic-Regular\.woff2"\)/);
  });
  await test('v2 security: no innerHTML/outerHTML/insertAdjacentHTML/document.write in extension code', () => {
    const files = [];
    const walk = (dir) => { for (const f of fs.readdirSync(dir)) { const p = path.join(dir, f); if (fs.statSync(p).isDirectory()) { if (f !== 'lib') walk(p); } else if (p.endsWith('.js')) files.push(p); } };
    walk(ext);
    for (const p of files) assert.ok(!/\.(innerHTML|outerHTML)\s*=|insertAdjacentHTML|document\.write\(/.test(fs.readFileSync(p, 'utf8')), p);
  });
  await test('v2 dashboard: page loads only local module script + shared design system; no new permissions', () => {
    const html = fs.readFileSync(path.join(ext, 'dashboard.html'), 'utf8');
    assert.deepEqual([...html.matchAll(/<script[^>]*src="([^"]+)"/g)].map((m) => m[1]), ['js/dashboard.js', 'js/sprite.js']); // + the local icon sprite (v2.2.1)
    assert.ok(html.includes('css/app.css') && html.includes('css/dashboard.css'));
    const m = JSON.parse(fs.readFileSync(path.join(ext, 'manifest.json'), 'utf8'));
    assert.deepEqual([...m.permissions].sort(), ['activeTab', 'alarms', 'contextMenus', 'notifications', 'scripting', 'sidePanel', 'storage']);
    const sp = fs.readFileSync(path.join(ext, 'js/sidepanel.js'), 'utf8');
    assert.ok(sp.includes("chrome.runtime.getURL('dashboard.html')"));
  });
  await test('v2 docs: README states local-first (data on device) and lists cloud sync as a future item', () => {
    const r = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
    assert.match(r, /stays in your browser|stays on (your|this) device/i);
    assert.match(r, /no server/i);
    assert.match(r, /cloud sync/i);
    assert.match(r, /Fursa/);
  });
}
