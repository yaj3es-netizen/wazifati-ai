// v2.2 unit checks: gendered Arabic (no slash forms anywhere), strict city matching + clean locations, new job sources
// (LinkedIn public search, remote APIs, web/social dorks), dedupe + recency, one-key AI provider detection, job insights
// (keyword gap, interview prep, salary, duplicate warning), sending helpers, copy rules and the v2.2 storage migration.
import fs from 'node:fs';
import path from 'node:path';

export async function runV22(test, assert, { ext, root }) {
  const G = await import(path.join(ext, 'js/gender.js'));
  const P = await import(path.join(ext, 'js/places.js'));
  const S = await import(path.join(ext, 'js/sources.js'));
  const M = await import(path.join(ext, 'js/match.js'));
  const K = await import(path.join(ext, 'js/aikey.js'));
  const I = await import(path.join(ext, 'js/insights.js'));
  const O = await import(path.join(ext, 'js/outreach.js'));
  const KIT = await import(path.join(ext, 'js/kit.js'));
  const AI = await import(path.join(ext, 'js/ai.js'));
  const SEND = await import(path.join(ext, 'js/send.js'));
  const SEARCH = await import(path.join(ext, 'js/search.js'));
  const J = await import(path.join(ext, 'js/jobs.js'));
  const I18N = await import(path.join(ext, 'js/i18n.js'));
  const { parseCvText } = await import(path.join(ext, 'js/parser.js'));
  const dict = JSON.parse(fs.readFileSync(path.join(ext, 'data/keywords.json'), 'utf8'));
  const fixture = (f) => fs.readFileSync(path.join(root, 'tests/fixtures', f), 'utf8');
  const apiFx = (f) => fs.readFileSync(path.join(root, 'tests/fixtures/api', f), 'utf8');

  // ---------------- gender ----------------
  await test('v2.2 gender: first-name lists (≥ 200 Arabic + 300 English names each way) and real names', () => {
    const c = G.NAME_COUNTS;
    assert.ok(c.maleAr >= 200 && c.femaleAr >= 180 && c.maleEn >= 300 && c.femaleEn >= 300, JSON.stringify(c));
    const cases = { 'عبدالسميع حامد بخاري': 'm', 'عبد السميع بخاري': 'm', 'فاطمة الزهراني': 'f', 'نورة القحطاني': 'f', 'حمزة علي': 'm', 'أسامة': 'm', 'لمى': 'f', 'Sara Al-Qahtani': 'f', 'Abdul Rahman Saleh': 'm', 'Eng. Khalid Omar': 'm', 'Mrs Reem': 'f', 'م. نورة': 'f' };
    for (const [n, g] of Object.entries(cases)) assert.equal(G.genderFromName(n).gender, g, n);
    assert.equal(G.genderFromName('Alaa Hassan').gender, ''); // unisex → ask
  });
  await test('v2.2 gender: CV cues win (خريجة, Gender: Female, women\'s university); explicit profile choice wins over everything', () => {
    assert.equal(G.detectGender({ name: 'Alaa Hassan' }, 'أنا خريجة نظم معلومات').gender, 'f');
    assert.equal(G.detectGender({ name: 'Nour' }, 'Gender: Male').gender, 'm');
    assert.equal(G.detectGender({ name: 'X Y' }, 'Princess Nourah University').gender, 'f');
    assert.equal(G.detectGender({ name: 'Sara', gender: 'male' }, 'خريجة').gender, 'm');
    const cv = parseCvText(fixture('cv-makkah.txt'), dict);
    const d = G.detectGender(cv, fixture('cv-makkah.txt'));
    assert.equal(d.gender, 'm'); assert.ok(d.confidence >= 0.8, JSON.stringify(d));
    const en = G.detectGender(parseCvText(fixture('cv-en.txt'), dict), fixture('cv-en.txt'));
    assert.equal(en.gender, 'f'); // SARA AL-QAHTANI
  });
  await test('v2.2 gender: renderGendered + i18n t() pick the right form; neutral form when unknown (masculine only for a two-form token)', () => {
    assert.equal(G.renderGendered('أنت {g:مستعد|مستعدة}', 'f'), 'أنت مستعدة');
    assert.equal(G.renderGendered('أنت {g:مستعد|مستعدة}', ''), 'أنت مستعد');
    assert.equal(G.renderGendered('{g:أنت مستعد|أنتِ مستعدة|يمكنك البدء}', ''), 'يمكنك البدء');
    I18N.setLang('ar'); I18N.setGender('f');
    assert.ok(I18N.t('ocNeedCv').startsWith('أضيفي'));
    I18N.setGender('m');
    assert.ok(I18N.t('ocNeedCv').startsWith('أضف '));
    I18N.setLang('en'); I18N.setGender('');
  });
  await test('v2.2 gender: NO slash or bracket gender forms anywhere: UI strings (both genders), HTML pages, templates, kit, prompts, help', () => {
    const offenders = [];
    for (const g of ['m', 'f', '']) {
      I18N.setGender(g);
      for (const k of Object.keys(I18N.STRINGS.ar)) { const v = I18N.t(k, { n: 3, g: 5, d: 'x', s: 'x', e: 'x', p: 'x', m: 'x', h: 12, list: 'x', name: 'x', place: 'x', total: 5, a: 1, b: 2, c: 3, role: 'x', company: 'x', ex: 'x', v: '2.2.0' }, 'ar'); if (G.hasSlashGender(v) || /\{g:/.test(v)) offenders.push(`ar.${k}[${g}]: ${v}`); }
    }
    I18N.setGender('');
    for (const f of ['sidepanel.html', 'dashboard.html', 'onboarding.html', 'help.html', 'privacy.html']) { const html = fs.readFileSync(path.join(ext, f), 'utf8').replace(/<[^>]+>/g, ' '); if (G.hasSlashGender(html)) offenders.push(f); }
    const profiles = [{ name: 'عبدالسميع بخاري', gender: 'male', degree: 'نظم المعلومات', skills: ['SQL'] }, { name: 'نورة القحطاني', genderAuto: 'f', degree: 'محاسبة', skills: ['Excel'] }, { name: 'Alaa', degree: 'IT' }];
    for (const p of profiles) {
      for (const id of O.TEMPLATE_IDS) for (const lang of ['ar', 'en']) for (const rec of ['', 'أحمد', 'Noura', 'Alaa']) { const r = O.renderTemplate(id, lang, p, { title: 'محلل بيانات', company: 'شركة' }, rec); if (G.hasSlashGender(r.subject + r.body)) offenders.push(`tpl ${id}/${lang}`); }
      for (const lang of ['ar', 'en']) {
        const kit = KIT.buildKit({ title: 'محلل بيانات', company: 'أرامكو' }, p, { lang });
        if (G.hasSlashGender(KIT.kitText(kit))) offenders.push(`kit ${lang}`);
        if (G.hasSlashGender(O.recruiterMessage(p, { title: 'محلل' }, lang))) offenders.push(`wa ${lang}`);
        for (const tk of ['answer', 'coverLetter', 'summary', 'interview', 'tailor']) { const task = tk === 'answer' ? AI.TASKS.answer(p, 'لماذا؟', lang) : tk === 'summary' ? AI.TASKS.summary(p, lang) : AI.TASKS[tk](p, { title: 'x' }, lang); if (G.hasSlashGender(task.system + task.user)) offenders.push(`prompt ${tk}`); }
        if (G.hasSlashGender(I.interviewQuestions({ title: 'Data Analyst', company: 'X' }, p, { lang, gender: p.gender === 'male' ? 'm' : p.genderAuto }).join('\n'))) offenders.push('prep');
      }
    }
    // raw source text too (comments included): nothing that would read as a merged form ships
    const files = [];
    const walk = (d) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) { if (!['lib', 'fonts'].includes(f)) walk(p); } else if (/\.(js|html|json)$/.test(f)) files.push(p); } };
    walk(ext);
    for (const p of files) if (G.hasSlashGender(fs.readFileSync(p, 'utf8').replace(/\/[^/\n]*\\u0629[^/\n]*\//g, ''))) offenders.push(path.relative(ext, p));
    assert.deepEqual(offenders, []);
    assert.ok(G.hasSlashGender('مستعد/ة') && G.hasSlashGender('الأستاذ/ة') && G.hasSlashGender('خريج(ة)') && !G.hasSlashGender('مكة/جدة'));
  });
  await test('v2.2 gender: Arabic templates read naturally for a man and a woman (مستعد / مستعدة, شاكرًا / شاكرةً) and address the recipient by name gender', () => {
    const m = O.renderTemplate('application', 'ar', { name: 'عبدالسميع', gender: 'male', degree: 'نظم المعلومات', skills: ['SQL'] }, { title: 'محلل بيانات', company: 'تمارا' }, 'أحمد');
    const f = O.renderTemplate('application', 'ar', { name: 'نورة', genderAuto: 'f', degree: 'نظم المعلومات', skills: ['SQL'] }, { title: 'محلل بيانات', company: 'تمارا' }, 'سارة');
    assert.ok(m.body.includes('وأنا مستعد للمقابلة') && m.body.includes('شاكرًا') && m.body.includes('الأستاذ أحمد المحترم'), m.body);
    assert.ok(f.body.includes('وأنا مستعدة للمقابلة') && f.body.includes('شاكرةً') && f.body.includes('الأستاذة سارة المحترمة'), f.body);
    const neutral = O.renderTemplate('followup', 'ar', { name: 'X', gender: 'male' }, {}, '');
    assert.ok(neutral.body.startsWith('السلام عليكم'), neutral.body);
  });

  // ---------------- places ----------------
  await test('v2.2 places: Makkah spellings (Mecca, Makkah, مكة, مكه, Makkah Al Mukarramah, legacy id "mecca") all map to one city', () => {
    for (const s of ['Mecca', 'Makkah', 'MAKKAH', 'makka', 'مكة', 'مكه', 'مكة المكرمة', 'Makkah Al Mukarramah', 'Makkah al-Mukarramah', 'mecca']) assert.equal(P.cityIdOf(s), 'makkah', s);
    assert.equal(P.cityIdOf('Jiddah'), 'jeddah'); assert.equal(P.cityIdOf('Al-Khobar'), 'khobar'); assert.equal(P.cityIdOf('medina'), 'madinah'); assert.equal(P.cityIdOf('Ar Riyad'), 'riyadh');
  });
  await test('v2.2 places: strict city match (Jeddah, Makkah Province ≠ Makkah; Riyadh never shows for Makkah; region-only counts; nearby only when on)', () => {
    const m = (loc, o) => P.cityMatch({ location: loc }, 'makkah', o);
    assert.equal(m('Mecca, Makkah, Saudi Arabia'), 'city');
    assert.equal(m('Makkah Al Mukarramah'), 'city');
    assert.equal(m('مكة المكرمة، السعودية'), 'city');
    assert.equal(m('Makkah Region'), 'region');
    assert.equal(m('Jeddah, Makkah Province, Saudi Arabia'), '');
    assert.equal(m('Jeddah, Makkah, Saudi Arabia'), '');
    assert.equal(m('Riyadh, RIYADH, Saudi Arabia'), '');
    assert.equal(m('Saudi Arabia'), '');
    assert.equal(m('Jeddah, Makkah, Saudi Arabia', { nearby: true }), 'nearby');
    assert.equal(m('Taif, Saudi Arabia', { nearby: true }), 'nearby');
    assert.equal(m('Riyadh, Saudi Arabia', { nearby: true }), '');
    assert.equal(P.cityMatch({ location: 'Riyadh; Jeddah' }, 'jeddah'), 'city');
  });
  await test('v2.2 places: clean labels ("Riyadh, RIYADH, Saudi Arabia" → "Riyadh, Saudi Arabia"; Arabic city names in the Arabic UI)', () => {
    assert.equal(P.cleanLocation('Riyadh, RIYADH, Saudi Arabia'), 'Riyadh, Saudi Arabia');
    assert.equal(P.cleanLocation('Jeddah, Makkah Province, Saudi Arabia'), 'Jeddah, Saudi Arabia');
    assert.equal(P.cleanLocation('DUBAI, DUBAI, UNITED ARAB EMIRATES'), 'Dubai, United Arab Emirates');
    assert.equal(P.displayLocation('Mecca, Makkah, Saudi Arabia', 'ar'), 'مكة المكرمة');
    assert.equal(P.displayLocation('Riyadh, RIYADH, Saudi Arabia', 'en'), 'Riyadh');
    assert.equal(P.displayLocation('Remote - Saudi Arabia', 'ar'), 'عن بعد · السعودية');
  });
  await test('v2.2 places: remote only when genuinely open to Saudi/GCC (bare "Remote" and other regions excluded)', () => {
    const r = (loc, scope) => P.remoteOpenToGcc({ location: loc, remote: true }, scope);
    assert.ok(r('Remote - Saudi Arabia', 'gcc') && r('Remote, GCC', 'gcc') && r('Remote, EMEA') && r('Remote, Worldwide') && r('Anywhere') && r('Remote, Middle East'));
    assert.ok(r('Europe, Latin America, Asia-Pacific, the Middle East, the U.S.'));
    assert.ok(!r('Remote') && !r('Remote - US') && !r('Remote (Europe)') && !r('USA, Canada') && !r('Remote, EMEA', 'gcc'));
    assert.ok(!P.remoteOpenToGcc({ location: 'Remote', remote: true, country: 'us' }));
  });

  // ---------------- sources ----------------
  await test('v2.2 sources: LinkedIn public job cards parse (real recorded page: title, company, location, date, clean URL)', () => {
    const jobs = S.parseLinkedin(apiFx('linkedin-mecca.html'));
    assert.ok(jobs.length >= 8, `${jobs.length}`);
    const j = jobs[0];
    assert.ok(j.title && j.company && /Mecca|Makkah/.test(j.location) && /^\d{4}-\d\d-\d\dT/.test(j.date) && /^https:\/\/[a-z.]*linkedin\.com\/jobs\/view\//.test(j.url) && !j.url.includes('?'), JSON.stringify(j));
    assert.ok(jobs.every((x) => x.source === 'linkedin' && !/&amp;|<|>/.test(x.title + x.company + x.location)));
    const u = new URL(S.linkedinUrl({ keyword: 'Data Analyst', location: 'Mecca, Saudi Arabia', days: 15, start: 25 }));
    assert.equal(u.searchParams.get('f_TPR'), 'r1296000'); assert.equal(u.searchParams.get('start'), '25');
  });
  await test('v2.2 sources: LinkedIn search is polite (one request at a time, backs off on 429, stops after repeated throttling)', async () => {
    let calls = 0; const seen = [];
    const fetchImpl = async (url) => { calls++; seen.push(url); if (calls >= 2) return { ok: false, status: 429, text: async () => '' }; return { ok: true, status: 200, text: async () => apiFx('linkedin-mecca.html') }; };
    const r = await S.searchLinkedin({ keywords: ['a', 'b', 'c', 'd', 'e'], locations: ['Mecca, Saudi Arabia'], days: 15, pages: 2, gapMs: 1, fetchImpl });
    // 1 good request, then 429s: each is retried after a pause, and the run stops after 4 throttled requests in a row
    assert.ok(r.jobs.length >= 8 && r.throttled === 4 && r.requests === 5, JSON.stringify({ ...r, jobs: r.jobs.length }));
  });
  await test('v2.2 sources: LinkedIn plan pages by 10 cards, retries a 429 once it clears, and reports per-query counts', async () => {
    const page = (n, off) => Array.from({ length: n }, (_, i) => `<li><div data-entity-urn="urn:li:jobPosting:${4000000000 + off + i}"><a class="base-card__full-link" href="https://sa.linkedin.com/jobs/view/x-${4000000000 + off + i}?trk=1"></a><h3 class="base-search-card__title">Data Analyst ${off + i}</h3><h4 class="base-search-card__subtitle">Co</h4><span class="job-search-card__location">Mecca, Makkah, Saudi Arabia</span><time datetime="2026-12-15"></time></div></li>`).join('');
    const starts = []; let thr = 0;
    const fetchImpl = async (url) => { const st = Number(new URL(url).searchParams.get('start')); if (st === 10 && !thr++) return { ok: false, status: 429, text: async () => '' }; starts.push(st); return { ok: true, status: 200, text: async () => page(st < 20 ? 10 : 4, st) }; };
    const r = await S.runLinkedinPlan([{ keyword: '', location: 'Mecca, Saudi Arabia', pages: 30 }], { gapMs: 1, fetchImpl });
    assert.deepEqual(starts, [0, 10, 20]); assert.equal(r.jobs.length, 24); assert.equal(r.throttled, 1);
    assert.equal(r.items[0].found, 24); assert.equal(r.items[0].capped, false);
    const plan = SEARCH.linkedinPlan({ city: P.cityById('makkah'), nearby: true, remote: true, terms: ['Data Analyst', 'محلل بيانات'] });
    assert.equal(plan.sweep.length, 1); assert.equal(plan.sweep[0].keyword, ''); assert.equal(plan.sweep[0].location, 'Mecca, Saudi Arabia');
    assert.ok(plan.rest.some((p) => p.location === 'Jeddah, Saudi Arabia') && plan.rest.some((p) => p.remote && p.location === 'Saudi Arabia'));
    assert.ok(!plan.rest.some((p) => /[\u0600-\u06FF]/.test(p.keyword)), 'Arabic terms are not sent to nearby/remote LinkedIn searches');
  });
  await test('v2.2 ranking: field words make "IT Service Desk Technician" and "ROBLOX Developer" relevant, but not "Customer Support Specialist" or "Kitchen Technician"', () => {
    const kw = ['Data Analyst', 'IT Support Specialist', 'Help Desk Technician', 'Software Developer', 'محلل بيانات'];
    for (const w of ['data', 'developer', 'it', 'software', 'بيانات', 'help desk', 'service desk', 'information technology', 'analytics']) assert.ok(M.fieldWords(kw).includes(w), w);
    for (const w of ['support', 'technician', 'specialist', 'analyst', 'desk', 'محلل']) assert.ok(!M.fieldWords(kw).includes(w), w);
    const mk = (title) => ({ title, company: 'X', location: 'Mecca, Makkah, Saudi Arabia', url: `https://x/${encodeURIComponent(title)}`, date: new Date().toISOString(), source: 'linkedin' });
    const r = M.rankForCity(['IT Service Desk Technician', 'ROBLOX Developer', 'Remote Customer Support Specialist', 'Engineer-Technician (Kitchen)', 'Business Developer', 'it is a great Chef job', 'Front Desk Agent'].map(mk), { cityId: 'makkah', keywords: kw, remote: false });
    assert.deepEqual(r.ranked.map((j) => j.title).sort(), ['IT Service Desk Technician', 'ROBLOX Developer']);
  });
  await test('v2.2 places: "SAU - Makkah - Jiddah" and "Saudi Arabia, Makkah, Jeddah" are Jeddah (Makkah is the province), never Makkah city', () => {
    for (const l of ['SAU - Makkah - Jiddah', 'Europe/Middle East/Africa, Saudi Arabia, Makkah, Jeddah', 'Jeddah, Makkah, Saudi Arabia']) {
      assert.equal(P.cityMatch({ location: l }, 'makkah'), '', l); assert.equal(P.cityMatch({ location: l }, 'makkah', { nearby: true }), 'nearby', l); assert.equal(P.cityMatch({ location: l }, 'jeddah'), 'city', l);
    }
    assert.equal(P.cityMatch({ location: 'Mecca, Makkah, Saudi Arabia' }, 'makkah'), 'city');
  });
  await test('v2.2 ranking: a remote role run from Riyadh shows as "Remote, Saudi Arabia" in Makkah results, never as Riyadh', () => {
    const r = M.rankForCity([{ title: 'Data Analyst', company: 'X', location: 'Riyadh, Riyadh, Saudi Arabia', remote: true, url: 'https://x/1', date: new Date().toISOString(), source: 'linkedin' }], { cityId: 'makkah', keywords: ['Data Analyst'] });
    assert.equal(r.ranked.length, 1); assert.equal(r.ranked[0].match.where, 'remote'); assert.equal(r.ranked[0].location, 'Remote, Saudi Arabia'); assert.ok(!/Riyadh/.test(r.ranked[0].location));
  });
  await test('v2.2 sources: Workday boards (POST search filtered to Saudi Arabia, facet fallback, "Posted 3 Days Ago" dates, Saudi searches only)', async () => {
    const now = Date.parse('2026-12-19T10:00:00Z');
    assert.equal(J.workdayDate('Posted Today', now).slice(0, 10), '2026-12-19'); assert.equal(J.workdayDate('Posted Yesterday', now).slice(0, 10), '2026-12-18');
    assert.equal(J.workdayDate('Posted 3 Days Ago', now).slice(0, 10), '2026-12-16'); assert.ok(J.workdayDate('Posted 30+ Days Ago', now) < '2026-11-19');
    const bodies = [];
    const fetchImpl = async (url, init) => { const b = JSON.parse(init.body); bodies.push(b); if (b.appliedFacets.locationCountry) return { ok: false, status: 400, json: async () => ({}) };
      return { ok: true, status: 200, json: async () => ({ total: 2, jobPostings: [{ title: 'Data Analyst', externalPath: '/job/Jeddah/Data-Analyst_R1', locationsText: 'Jeddah', postedOn: 'Posted 2 Days Ago', bulletFields: ['R1'] }, { title: 'BI Developer', externalPath: '/job/Riyadh/BI_R2', locationsText: '2 Locations', postedOn: 'Posted Today' }] }) }; };
    const r = await J.fetchBoard({ provider: 'workday', token: 'acme.wd3/acme/Careers', name: 'Acme' }, { fetchImpl });
    assert.ok(!r.error, r.error); assert.equal(r.jobs.length, 2);
    assert.equal(r.jobs[0].url, 'https://acme.wd3.myworkdayjobs.com/en-US/Careers/job/Jeddah/Data-Analyst_R1'); assert.equal(r.jobs[1].location, 'Saudi Arabia');
    assert.ok(bodies[0].appliedFacets.locationCountry && bodies[1].appliedFacets.Country, 'falls back to the "Country" facet');
    assert.equal(J.planFetches([{ provider: 'workday', token: 'a/b/c' }], [{ cc: 'ae' }]).length, 0);
    assert.equal(J.planFetches([{ provider: 'workday', token: 'a/b/c' }], [{ cc: 'sa' }]).length, 1);
  });
  await test('v2.2 sources: remote APIs normalise (Remotive, Himalayas, Jobicy, Remote OK, Working Nomads) with scope + date', () => {
    const rm = S.REMOTE_APIS.remotive.parse(JSON.parse(apiFx('remotive-data.json')));
    const hm = S.REMOTE_APIS.himalayas.parse(JSON.parse(apiFx('himalayas-data.json')));
    const jc = S.REMOTE_APIS.jobicy.parse(JSON.parse(apiFx('jobicy-data.json')));
    const ro = S.REMOTE_APIS.remoteok.parse([{ legal: 'x' }, { id: 1, position: 'Data Analyst', company: 'X', location: 'Worldwide', epoch: 1797590000, url: 'https://remoteok.com/x' }]);
    const wn = S.REMOTE_APIS.workingnomads.parse([{ url: 'https://w/1', title: 'Dev', company_name: 'Y', location: 'Anywhere', pub_date: '2026-12-10T10:00:00Z' }]);
    for (const list of [rm, hm, jc, ro, wn]) { assert.ok(list.length, 'empty'); assert.ok(list.every((j) => j.remote && j.title && /^https:/.test(j.url) && j.location.startsWith('Remote')), JSON.stringify(list[0])); }
    assert.ok(hm.some((j) => /Worldwide/.test(j.location)));
  });
  await test('v2.2 sources: smart dorks (ATS sites, boards, LinkedIn/X hiring posts, نوظف, #وظائف_مكة, city spellings, after:date)', () => {
    const d = S.buildDorks({ roles: ['Data Analyst', 'BI Analyst', 'محلل بيانات'], city: { en: 'Makkah', ar: 'مكة المكرمة', searchNames: ['Mecca'] }, days: 15, now: new Date('2026-12-19T12:00:00Z') });
    const all = d.map((x) => x.q).join('\n');
    for (const s of ['site:boards.greenhouse.io', 'site:jobs.lever.co', 'site:*.myworkdayjobs.com', 'site:linkedin.com/jobs/view', 'site:bayt.com', 'site:sa.indeed.com', 'site:linkedin.com/posts', 'site:x.com', '"نوظف"', '#وظائف_مكة', '"Mecca"', '"Makkah"', 'after:2026-12-04', '"Data Analyst"']) assert.ok(all.includes(s), s);
    assert.ok(d.some((x) => x.kind === 'social') && d.some((x) => x.kind === 'ats'));
  });
  await test('v2.2 sources: search results → jobs (company from ATS URL, Bayt "role - city" handled, hiring posts keep phone/email contacts)', () => {
    const jobs = S.resultsToJobs([
      { url: 'https://boards.greenhouse.io/makkahco/jobs/1', title: 'Job Application for Data Analyst at Makkah Co', snippet: '3 days ago · Location: Makkah, Saudi Arabia.' },
      { url: 'https://www.bayt.com/en/saudi-arabia/jobs/bi-analyst-1/', title: 'BI Analyst - Makkah - Bayt.com', snippet: 'Dec 15, 2026 · BI Analyst' },
      { url: 'https://x.com/makkahjobs/status/1', title: 'وظائف مكة on X: "نوظف محلل بيانات"', snippet: 'نوظف محلل بيانات في مكة، واتساب 055 123 4567 أو hr@makkah.sa' },
      { url: 'http://insecure.example/job', title: 'x', snippet: '' },
    ], { now: new Date('2026-12-19T12:00:00Z') });
    assert.equal(jobs.length, 3);
    assert.equal(jobs[0].title, 'Data Analyst'); assert.equal(jobs[0].company, 'Makkah Co'); assert.ok(jobs[0].date.startsWith('2026-12-16'));
    assert.equal(jobs[1].company, ''); assert.equal(jobs[1].location, 'Makkah');
    assert.equal(jobs[2].source, 'social'); assert.deepEqual(jobs[2].contact, { phones: ['966551234567'], emails: ['hr@makkah.sa'] });
    assert.deepEqual(S.phonesIn('+966 55 765 4321 / 00966557654321 / 0551112222 / 0123'), ['966557654321', '966551112222']);
  });
  await test('v2.2 sources: dedupe across sources (direct company posting wins; same title+company+city once) and 15-day window', () => {
    const now = Date.parse('2026-12-19T12:00:00Z');
    const jobs = S.dedupeJobs([
      { source: 'linkedin', title: 'Data Analyst', company: 'Salla', location: 'Makkah, Saudi Arabia', url: 'https://sa.linkedin.com/jobs/view/1', date: '2026-12-15T00:00:00Z' },
      { source: 'workable', title: 'Data Analyst', company: 'Salla', location: 'Makkah, Makkah Province, Saudi Arabia', url: 'https://apply.workable.com/salla/j/A/', date: '' },
      { source: 'workable', title: 'Data Analyst', company: 'Salla', location: 'Jeddah, Saudi Arabia', url: 'https://apply.workable.com/salla/j/B/' },
      { source: 'web', title: 'x', company: '', location: '', url: 'https://apply.workable.com/salla/j/A' },
    ]);
    assert.equal(jobs.length, 2);
    assert.equal(jobs[0].source, 'workable'); assert.deepEqual(jobs[0].alsoOn, ['linkedin']); assert.ok(jobs[0].date.startsWith('2026-12-15'));
    assert.ok(S.withinDays({ date: '2026-12-05T00:00:00Z' }, 15, { now }) && !S.withinDays({ date: '2026-11-20T00:00:00Z' }, 15, { now }) && S.withinDays({}, 15, { now }));
  });
  await test('v2.2 ranking: rankForCity is strict (city → region → nearby → remote), relevant, recent, level + exclude filters, drop counts', () => {
    const now = Date.parse('2026-12-19T12:00:00Z');
    const D = (n) => new Date(now - n * 864e5).toISOString();
    const jobs = [
      { id: 1, source: 'linkedin', title: 'Data Analyst', company: 'A', location: 'Mecca, Makkah, Saudi Arabia', url: 'u1', date: D(2) },
      { id: 2, source: 'linkedin', title: 'Data Analyst', company: 'Veolia', location: 'Riyadh, RIYADH, Saudi Arabia', url: 'u2', date: D(2) },
      { id: 3, source: 'linkedin', title: 'BI Analyst', company: 'B', location: 'Makkah Region', url: 'u3', date: D(4) },
      { id: 4, source: 'linkedin', title: 'Data Analyst', company: 'C', location: 'Jeddah, Makkah, Saudi Arabia', url: 'u4', date: D(1) },
      { id: 5, source: 'remotive', title: 'Data Analyst', company: 'D', location: 'Remote, Worldwide', remote: true, url: 'u5', date: D(3) },
      { id: 6, source: 'remotive', title: 'Data Analyst', company: 'E', location: 'Remote, USA', remote: true, url: 'u6', date: D(3) },
      { id: 7, source: 'linkedin', title: 'Housekeeping Supervisor', company: 'F', location: 'Mecca, Saudi Arabia', url: 'u7', date: D(1) },
      { id: 8, source: 'linkedin', title: 'Data Analyst', company: 'G', location: 'Mecca, Saudi Arabia', url: 'u8', date: D(40) },
      { id: 9, source: 'linkedin', title: 'Head of Data', company: 'H', location: 'Mecca, Saudi Arabia', url: 'u9', date: D(1) },
      { id: 10, source: 'linkedin', title: 'Data Analyst (Night Shift)', company: 'I', location: 'Mecca, Saudi Arabia', url: 'u10', date: D(1) },
    ];
    const opts = { cityId: 'makkah', keywords: [{ term: 'Data Analyst' }, { term: 'BI Analyst' }, { term: 'Data' }], skills: ['SQL'], exclude: ['night shift'], level: 'mid', now };
    const r = M.rankForCity(jobs, opts);
    assert.deepEqual(r.ranked.map((j) => j.id), [1, 3, 5]);
    assert.deepEqual(r.ranked.map((j) => j.match.where), ['city', 'region', 'remote']);
    assert.ok(r.dropped.location === 3 && r.dropped.date === 1 && r.dropped.relevance === 1 && r.dropped.level === 1 && r.dropped.excluded === 1, JSON.stringify(r.dropped));
    const near = M.rankForCity(jobs, { ...opts, nearby: true });
    assert.deepEqual(near.ranked.map((j) => j.id), [1, 3, 4, 5]);
    assert.ok(!M.rankForCity(jobs, { ...opts, remote: false }).ranked.some((j) => j.match.where === 'remote'));
    assert.ok(M.levelFits('Junior Accountant', 'entry') && !M.levelFits('Senior Accountant', 'entry') && M.levelFits('Accounting Trainee (Tamheer)', 'entry') && !M.levelFits('Intern', 'senior'));
    assert.equal(M.defaultLevel({ graduationYear: '2025' }, new Date('2026-12-19')), 'entry');
  });
  await test('v2.2 search: runSearch merges boards + LinkedIn + remote + web, ranks strictly for Makkah and reports per-source counts', async () => {
    const now = Date.now();
    const D = (n) => new Date(now - n * 864e5).toISOString().slice(0, 10);
    const li = `<li><div data-entity-urn="urn:li:jobPosting:1"><a class="base-card__full-link" href="https://sa.linkedin.com/jobs/view/data-analyst-1?x=1"></a><h3 class="base-search-card__title">Data Analyst</h3><h4 class="base-search-card__subtitle"><a>Umm Al-Qura</a></h4><span class="job-search-card__location">Mecca, Makkah, Saudi Arabia</span><time datetime="${D(2)}"></time></div></li><li><div data-entity-urn="urn:li:jobPosting:2"><a class="base-card__full-link" href="https://sa.linkedin.com/jobs/view/data-analyst-2"></a><h3 class="base-search-card__title">Data Analyst</h3><h4 class="base-search-card__subtitle"><a>Veolia</a></h4><span class="job-search-card__location">Riyadh, RIYADH, Saudi Arabia</span><time datetime="${D(2)}"></time></div></li>`;
    const fetchImpl = async (url) => {
      const json = (o) => ({ ok: true, status: 200, json: async () => o, text: async () => JSON.stringify(o) });
      if (url.includes('linkedin.com')) return { ok: true, status: 200, text: async () => li };
      if (url.includes('workable')) return json({ name: 'Salla', jobs: [{ title: 'BI Analyst', shortcode: 'A1', url: 'https://apply.workable.com/salla/j/A1/', published_on: D(3), locations: [{ city: 'Makkah', region: 'Makkah Province', country: 'Saudi Arabia', countryCode: 'SA' }] }] });
      if (url.includes('remotive')) return json({ jobs: [{ id: 9, url: 'https://remotive.com/j/9', title: 'Data Analyst', company_name: 'Z', candidate_required_location: 'Worldwide', publication_date: `${D(1)}T08:00:00` }] });
      return { ok: true, status: 200, json: async () => ({}), text: async () => '{}' };
    };
    const runner = async (qs) => qs.map((q) => ({ q: q.q, kind: q.kind, results: q.kind === 'social' ? [{ url: 'https://x.com/a/status/1', title: 'نوظف محلل بيانات في مكة', snippet: `${D(1)} · واتساب 0551234567` }] : [] }));
    const r = await SEARCH.runSearch({ boards: [{ provider: 'workable', token: 'salla', name: 'Salla' }], cityId: 'makkah', keywords: [{ term: 'Data Analyst' }, { term: 'BI Analyst' }, { term: 'محلل بيانات' }], skills: [], level: 'any', sources: { boards: true, linkedin: true, remoteApis: true, web: true }, dorkRunner: runner, fetchImpl });
    assert.deepEqual(r.bySource, { linkedin: 1, workable: 1, social: 1, remotive: 1 }, JSON.stringify(r.bySource));
    assert.ok(!r.ranked.some((j) => /Riyadh/.test(j.location)), 'no Riyadh for Makkah');
    assert.ok(r.dropped.location >= 1 && r.linkedin.requests >= 1);
    assert.deepEqual(SEARCH.searchTerms([{ term: 'A' }, { term: 'B' }, { term: 'محلل' }], 10), ['A', 'B', 'محلل']);
  });

  // ---------------- AI key ----------------
  await test('v2.2 AI key: provider detected from the key prefix (Gemini, Anthropic, OpenRouter, Groq, OpenAI, Cerebras, xAI, DeepSeek…)', () => {
    const cases = { 'AIzaSyA1234567890abcdefghijklmnopqrstuv': 'gemini', 'sk-ant-api03-abc': 'anthropic', 'sk-or-v1-abc': 'openrouter', 'gsk_abc123': 'groq', 'sk-proj-abc': 'openai', 'csk-abc': 'cerebras', 'xai-abc': 'xai', 'pplx-abc': 'perplexity', 'nvapi-abc': 'nvidia', 'hf_abc': 'huggingface', 'sk-0123456789abcdef0123456789abcdef': 'deepseek', 'sk-AbCdEfGhIjKlMnOpQrStUvWxYz0123456789AbCdEfGhIj': 'openai', 'abcdefghijklmnopqrstuvwxyz012345': 'mistral' };
    for (const [k, p] of Object.entries(cases)) assert.equal(K.detectProvider(k)[0], p, k);
    assert.deepEqual(K.detectProvider('not a key!'), []);
    assert.equal(K.maskKey('AIzaSyA1234567890abcdef'), 'AIza…cdef');
  });
  await test('v2.2 AI key: a cheap model is picked automatically (flash-lite, haiku, mini, gpt-oss-20b); previews and non-chat models skipped', () => {
    assert.equal(K.pickModel('gemini', ['models/gemini-2.0-flash', 'models/gemini-3.5-flash-lite', 'models/gemini-3.5-flash-lite-preview-09', 'models/text-embedding-004', 'models/gemini-3.8-pro']), 'gemini-3.5-flash-lite');
    assert.equal(K.pickModel('anthropic', ['claude-opus-4-1', 'claude-sonnet-4-5', 'claude-haiku-4-5']), 'claude-haiku-4-5');
    assert.equal(K.pickModel('openai', ['gpt-4.1', 'gpt-4o-mini-tts', 'gpt-4.1-mini', 'text-embedding-3-small', 'gpt-4o-realtime-preview']), 'gpt-4.1-mini');
    assert.equal(K.pickModel('groq', ['llama-3.3-70b-versatile', 'openai/gpt-oss-20b', 'whisper-large-v3']), 'openai/gpt-oss-20b');
    assert.equal(K.pickModel('mistral', []), 'mistral-small-latest');
  });
  await test('v2.2 AI key: validated with a free model-list call (right auth header per provider); rejected keys and offline reported; router uses the key first', async () => {
    const calls = [];
    const fetchImpl = async (url, o) => { calls.push({ url, h: o.headers }); if (url.includes('anthropic')) return { ok: true, status: 200, json: async () => ({ data: [{ id: 'claude-haiku-4-5' }] }) }; if (url.includes('generativelanguage')) return { ok: false, status: 400, json: async () => ({}) }; if (url.includes('deepseek')) return { ok: false, status: 401 }; if (url.includes('openai.com')) return { ok: true, status: 200, json: async () => ({ data: [{ id: 'gpt-4.1-mini' }] }) }; throw new Error('offline'); };
    const a = await K.validateKey('sk-ant-api03-xyz', { fetchImpl });
    assert.ok(a.ok && a.provider === 'anthropic' && a.model === 'claude-haiku-4-5' && calls[0].h['x-api-key'] === 'sk-ant-api03-xyz' && calls[0].h['anthropic-version']);
    assert.deepEqual((await K.validateKey('AIzaSyA1234567890abcdefghijklmnopqrstuv', { fetchImpl })).reason, 'rejected');
    const ds = await K.validateKey('sk-0123456789abcdef0123456789abcdef', { fetchImpl });
    assert.ok(ds.ok && ds.provider === 'openai', JSON.stringify(ds)); // DeepSeek refused → tried OpenAI next
    assert.equal((await K.validateKey('gsk_x', { fetchImpl })).reason, 'network');
    assert.equal((await K.validateKey('hello', { fetchImpl })).reason, 'format');
    const ps = AI.enabledProviders({ aiChrome: true, aiKey: { key: 'sk-ant-x', provider: 'anthropic', model: 'claude-haiku-4-5' } });
    assert.equal(ps[0].id, 'key:anthropic'); assert.equal(ps[0].headers['x-api-key'], 'sk-ant-x'); assert.equal(ps[1].id, 'chrome');
  });

  // ---------------- insights ----------------
  await test('v2.2 insights: keyword gap (skills on the CV vs missing), interview prep by role (gendered Arabic), salary hints, duplicate warning', () => {
    const p = { skills: ['SQL', 'Python', 'Excel'], experience: ['Built Power BI dashboards'] };
    const gap = I.keywordGap('We need SQL, Python, Power BI and Tableau. Airflow is a plus. Strong communication in English.', p, dict);
    assert.ok(['SQL', 'Python', 'Power BI'].every((s) => gap.have.includes(s)), JSON.stringify(gap));
    assert.ok(['Tableau', 'Airflow'].every((s) => gap.missing.includes(s)), JSON.stringify(gap));
    assert.ok(!I.keywordGap('short', p, dict).scanned);
    const qa = I.interviewQuestions({ title: 'Data Analyst', company: 'Tamara' }, p, { lang: 'ar', gap, gender: 'f' });
    assert.ok(qa.length >= 6 && qa.some((q) => q.includes('Tamara')) && qa.some((q) => q.includes('SQL')) && qa.some((q) => q.includes('عرّفينا')), qa.join(' | '));
    const qm = I.interviewQuestions({ title: 'Data Analyst', company: 'Tamara' }, p, { lang: 'ar', gap, gender: 'm' });
    assert.ok(qm.some((q) => q.includes('عرّفنا')));
    assert.equal(I.salaryHint({ salary: 'SAR 8,000 – 10,000' }), 'SAR 8,000 – 10,000');
    assert.ok(/SAR 9,000/.test(I.salaryHint({ snippet: 'Salary: SAR 9,000 per month, housing' })));
    assert.ok(/ريال/.test(I.salaryHint({ description: 'الراتب 7000 - 9000 ريال' })));
    assert.equal(I.salaryHint({ snippet: 'no pay info' }), '');
    const tracker = [{ id: 't', title: 'Senior Data Analyst', company: 'Tamara Inc', url: 'https://a/1', status: 'applied', appliedAt: '2026-12-01' }, { id: 's', title: 'X', company: 'Y', url: 'https://b/2', status: 'saved' }];
    assert.equal(I.findDuplicate(tracker, { title: 'Data Analyst', company: 'Tamara', url: 'https://other' })?.id, 't');
    assert.equal(I.findDuplicate(tracker, { title: 'X', company: 'Y', url: 'https://b/2' }), null);
    assert.equal(I.findDuplicate(tracker, { title: 'X', company: 'Y', url: 'https://b/2' }, { includeSaved: true })?.id, 's');
  });

  // ---------------- sending helpers ----------------
  await test('v2.2 sending: WhatsApp numbers normalised (05…, +966, 00966), send/compose URLs built, confirm-first flow in the UI code', () => {
    assert.equal(SEND.waNumber('055 123 4567'), '966551234567');
    assert.equal(SEND.waNumber('+966 55 123 4567'), '966551234567');
    assert.equal(SEND.waNumber('00966551234567'), '966551234567');
    assert.equal(SEND.waNumber('551234567'), '966551234567');
    assert.equal(SEND.waNumber('+971501234567'), '971501234567');
    assert.equal(SEND.waNumber('12'), '');
    const u = new URL(SEND.waSendUrl('966551234567', 'السلام عليكم'));
    assert.equal(u.searchParams.get('phone'), '966551234567'); assert.equal(u.searchParams.get('text'), 'السلام عليكم');
    const g = new URL(SEND.gmailComposeFullUrl({ to: 'a@b.sa', subject: 'S', body: 'B' }));
    assert.equal(g.searchParams.get('view'), 'cm'); assert.equal(g.searchParams.get('to'), 'a@b.sa');
    const sp = fs.readFileSync(path.join(ext, 'js/sidepanel.js'), 'utf8');
    // every send goes through a confirm sheet before the message is sent
    for (const fn of ['sendGmail', 'sendWhatsApp']) { const body = sp.slice(sp.indexOf(`async function ${fn}`), sp.indexOf(`async function ${fn}`) + 1600); assert.ok(body.indexOf('openSheet') > 0 && body.indexOf('openSheet') < body.indexOf('sendMessage'), fn); }
  });

  // ---------------- copy rules ----------------
  await test('v2.2 copy: no em/en dashes, no slogans, no shortcut lectures, no "One CV, one location" anywhere users read', () => {
    const bad = [];
    for (const l of ['en', 'ar']) for (const [k, v] of Object.entries(I18N.STRINGS[l])) if (/[—–]/.test(v) || /one cv, one location|سيرة واحدة، مدينة واحدة|Alt\s*\+\s*Shift|ضغطة واحدة/i.test(v)) bad.push(`${l}.${k}`);
    for (const f of ['sidepanel.html', 'dashboard.html', 'onboarding.html', 'help.html']) { const t = fs.readFileSync(path.join(ext, f), 'utf8').replace(/<[^>]+>/g, ' '); if (/[—–]|one cv, one location|سيرة واحدة، مدينة واحدة|Alt\s*\+\s*Shift/i.test(t)) bad.push(f); }
    for (const loc of ['en', 'ar']) { const m = JSON.parse(fs.readFileSync(path.join(ext, `_locales/${loc}/messages.json`), 'utf8')); for (const [k, v] of Object.entries(m)) if (/[—–]|one cv, one location/i.test(v.message)) bad.push(`_locales/${loc}.${k}`); }
    assert.deepEqual(bad, []);
    const welcome = fs.readFileSync(path.join(ext, 'onboarding.html'), 'utf8').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    const enWords = welcome.split('العربية')[0].split(/\s+/).length;
    assert.ok(enWords < 40, `welcome page is minimal (${enWords} words)`);
  });
  await test('v2.2 UI code: no alert()/confirm()/prompt(), no window.open pop-ups, no permission prompts during search, fill or send', () => {
    const files = ['js/sidepanel.js', 'js/dashboard.js', 'background.js', 'js/send.js', 'js/static-page.js'];
    for (const f of files) {
      const s = fs.readFileSync(path.join(ext, f), 'utf8').replace(/^\s*\/\/.*$/gm, '');
      assert.ok(!/\b(alert|confirm|prompt)\(/.test(s.replace(/confirmSheet\(|\.prompt\(/g, '')), `${f}: alert/confirm`);
      assert.ok(!/window\.open\(/.test(s), `${f}: window.open`);
    }
    const sp = fs.readFileSync(path.join(ext, 'js/sidepanel.js'), 'utf8');
    assert.equal((sp.match(/chrome\.permissions\.request/g) || []).length, 1); // only the explicit "Enable on this site" button for http:// pages
    assert.ok(!/ensureAiPermission|stAtsBtn/.test(sp));
  });
  await test('v2.2 storage: v2.1 users keep their city (legacy "mecca" → makkah) and get the 15-day strict search defaults', async () => {
    const mem = {};
    globalThis.chrome = { storage: { local: { get: async (keys) => Object.fromEntries((Array.isArray(keys) ? keys : [keys]).filter((k) => k in mem).map((k) => [k, structuredClone(mem[k])])), set: async (o) => { Object.assign(mem, structuredClone(o)); } } } };
    const storage = await import(path.join(ext, 'js/storage.js') + '?v22');
    Object.assign(mem, { schemaVersion: 2, locations: ['mecca', 'saudi', 'remote'], settings: { lang: 'ar', simpleMode: true }, profile: { name: 'عبدالسميع' } });
    await storage.migrateStorage();
    assert.equal(mem.schemaVersion, 3); assert.equal(mem.search.cityId, 'makkah'); assert.equal(mem.search.days, 15); assert.equal(mem.search.nearby, false); assert.equal(mem.search.remote, true);
    assert.ok(!('simpleMode' in mem.settings));
    delete globalThis.chrome;
  });
}
