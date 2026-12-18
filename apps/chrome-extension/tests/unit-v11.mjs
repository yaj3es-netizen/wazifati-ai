// v1.1 unit tests: Arabic normalisation + fuzzy matching, answer bank, free-AI provider rotation (mocked fetch + mocked
// Chrome Prompt API), apply kit, daily nudge, and a scan proving no API keys ship in the extension.
import fs from 'node:fs';
import path from 'node:path';
import '../extension/content/textmatch.js';
import { upsertAnswer, removeAnswer, editAnswer, findAnswer, markUsed, mergeAnswers, isSensitive, COMMON_QUESTIONS } from '../extension/js/answers.js';
import { createRouter, enabledProviders, migrateAiSettings, chromeAiStatus, chat, PROVIDER_PRESETS, presetFor, TASKS, COOLDOWN, AIError } from '../extension/js/ai.js';
import { buildKit, kitTrackerEntry, kitText, templateAnswer, KIT_FOLLOWUP_DAYS } from '../extension/js/kit.js';
import { newMatches, updateSeen, minutesUntil, computeNudge } from '../extension/js/nudge.js';

export async function runV11(test, assert, { ext }) {
  const T = globalThis.__wazifatiText;

  // ---------------- Arabic normalisation + fuzzy matching ----------------
  await test('textmatch: Arabic normalisation (alef/ya/ta marbuta/hamza seats, diacritics, tatweel, digits)', () => {
    assert.equal(T.normalize('إِسْمُكَ  الكـــامل'), 'اسمك الكامل');
    assert.equal(T.normalize('أحمد آل إبراهيم'), 'احمد ال ابراهيم');
    assert.equal(T.normalize('مدرسة مستشفى'), 'مدرسه مستشفي');
    assert.equal(T.normalize('مسؤول شئون'), 'مسوول شيون');
    assert.equal(T.normalize('٠٥٥١٢٣ ۰۹'), '055123 09');
    assert.equal(T.normalize('What is YOUR salary?!'), 'what is your salary');
    assert.equal(T.normalize(null), '');
  });
  await test('textmatch: fuzzy question similarity (EN, AR with diacritics, AR↔EN, unrelated)', () => {
    const hi = (a, b) => assert.ok(T.similarity(a, b) >= 0.62, `${a} ~ ${b}: ${T.similarity(a, b)}`);
    const lo = (a, b) => assert.ok(T.similarity(a, b) < 0.45, `${a} !~ ${b}: ${T.similarity(a, b)}`);
    hi('What is your expected salary?', 'Expected salary (SAR)');
    hi('الرّاتِب المُتوقَّع', 'ما هو الراتب المتوقع؟');
    hi('ما هو راتبك المتوقع؟', 'Expected salary');
    hi('لماذا ترغب في الانضمام إلى شركتنا؟', 'Why do you want to join our company?');
    hi('هل لديك رخصة قيادة سارية؟', 'Do you have a valid driving licence?');
    hi('Years of experience', 'How many years of experience do you have?');
    hi('Why are you interested in this role?', 'Why do you want this job?');
    lo('Favourite colour', 'Expected salary');
    lo('Do you have a driving license?', 'Why do you want to join our company?');
    assert.ok(T.similarity('ما هي نقاط ضعفك؟', 'ما هي نقاط قوتك؟') < 0.6, `strengths vs weaknesses: ${T.similarity('ما هي نقاط ضعفك؟', 'ما هي نقاط قوتك؟')}`);
    assert.ok(T.similarity('What are your weaknesses?', 'What are your strengths?') < 0.6);
    hi('ما هي نقاط قوتك؟', 'What are your strengths?');
    assert.equal(T.similarity('', 'x'), 0);
    assert.equal(T.similarity('Same', 'same'), 1);
  });
  await test('textmatch: bestMatch threshold + pickOption (yes/no, AR/EN cities, degrees, nationality)', () => {
    const items = [{ q: 'Expected salary', a: '9000' }, { q: 'Do you have a driving licence?', a: 'Yes' }, { q: 'Empty', a: '' }];
    assert.equal(T.bestMatch('What salary do you expect?', items).item.a, '9000');
    assert.equal(T.bestMatch('Favourite food', items), null);
    assert.equal(T.bestMatch('Empty', items), null, 'empty answers are ignored');
    assert.equal(T.pickOption('yes', ['No', 'Yes']), 1);
    assert.equal(T.pickOption('نعم', ['لا', 'نعم']), 1);
    assert.equal(T.pickOption('yes', ['لا', 'نعم']), 1);
    assert.equal(T.pickOption('Riyadh', ['جدة', 'الرياض']), 1);
    assert.equal(T.pickOption('Saudi', ['Other', 'سعودي']), 1);
    assert.equal(T.pickOption('Immediately', ['خلال شهر', 'فورًا']), 1);
    assert.equal(T.pickOption('BSc Computer Science', ['Diploma', 'Bachelor', 'Master']), 1);
    assert.equal(T.pickOption('male', ['أنثى', 'ذكر']), 1);
    assert.equal(T.pickOption('Excel', ['Word', 'Excel']), 1);
    assert.equal(T.pickOption('Pilot', ['Accountant', 'Nurse']), -1);
  });

  // ---------------- Answer bank ----------------
  await test('answers: add, dedupe near-identical questions, edit, remove, mark used, merge', () => {
    let r = upsertAnswer([], { q: 'Why do you want to work for us?', a: 'Growth' });
    assert.ok(r.item && !r.updated); let list = r.list;
    r = upsertAnswer(list, { q: 'why do you want to work for us', a: 'Learning and growth' });
    assert.ok(r.updated); list = r.list;
    assert.equal(list.length, 1); assert.equal(list[0].a, 'Learning and growth');
    r = upsertAnswer(list, { q: 'هل لديك رخصة قيادة؟', a: 'نعم' }); list = r.list;
    assert.equal(list.length, 2); assert.equal(list[0].lang, 'ar');
    list = editAnswer(list, list[0].id, { a: 'نعم، سارية' });
    assert.equal(list[0].a, 'نعم، سارية');
    list = markUsed(list, [list[0].id]);
    assert.equal(list[0].uses, 1);
    const m = mergeAnswers(list, [{ q: 'Expected salary', a: '9000' }, { q: 'Why do you want to work for us?', a: 'x' }]);
    assert.equal(m.added, 1); assert.equal(m.list.length, 3);
    assert.equal(removeAnswer(m.list, m.list[0].id).length, 2);
    assert.equal(upsertAnswer(list, { q: '', a: 'x' }).item, null);
    assert.equal(upsertAnswer(list, { q: 'Q', a: '   ' }).item, null);
  });
  await test('answers: refuses private data (passwords, card numbers, ID/Iqama numbers)', () => {
    assert.ok(isSensitive('Password', 'hunter2'));
    assert.ok(isSensitive('Anything', '4111 1111 1111 1111'));
    assert.ok(isSensitive('National ID number', '1012345678'));
    assert.ok(isSensitive('رقم الهوية', 'x'));
    assert.ok(isSensitive('Your ID', '2123456789'));
    assert.ok(!isSensitive('Years of experience', '2'));
    assert.equal(upsertAnswer([], { q: 'Credit card number', a: '4111111111111111' }).rejected, true);
  });
  await test('answers: reuse across languages via fuzzy matching; common questions in both languages', () => {
    const list = upsertAnswer([], { q: 'What is your expected salary?', a: '9000 SAR' }).list;
    assert.equal(findAnswer(list, 'ما هو الراتب المتوقع؟').item.a, '9000 SAR');
    assert.equal(findAnswer(list, 'Favourite colour'), null);
    assert.equal(COMMON_QUESTIONS.en.length, COMMON_QUESTIONS.ar.length);
  });

  // ---------------- Free AI: provider rotation ----------------
  const ok = (text) => new Response(JSON.stringify({ choices: [{ message: { content: text } }] }), { status: 200 });
  const memStore = () => { let v = null; return { get: async () => v, set: async (x) => { v = JSON.parse(JSON.stringify(x)); }, peek: () => v }; };
  const settings = { aiChrome: false, aiProviders: [{ id: 'gemini', enabled: true, apiKey: 'g-key' }, { id: 'groq', enabled: true, apiKey: 'q-key' }, { id: 'openrouter', enabled: false, apiKey: 'o-key' }, { id: 'mistral', enabled: true, apiKey: '' }] };

  await test('ai: enabledProviders uses presets (base URL/model), skips disabled or key-less, Chrome AI first', () => {
    const ps = enabledProviders(settings);
    assert.deepEqual(ps.map((p) => p.id), ['gemini', 'groq']);
    assert.equal(ps[0].baseUrl, 'https://generativelanguage.googleapis.com/v1beta/openai');
    assert.equal(ps[0].model, 'gemini-3.5-flash-lite');
    assert.equal(ps[1].model, 'openai/gpt-oss-20b');
    assert.deepEqual(enabledProviders({ ...settings, aiChrome: true }).map((p) => p.id), ['chrome', 'gemini', 'groq']);
    assert.ok(PROVIDER_PRESETS.every((p) => p.id === 'custom' || /^https:\/\//.test(p.baseUrl)));
    assert.equal(presetFor('nope').id, 'custom');
  });
  await test('ai: 429 → automatic fallback to the next provider, cooldown from Retry-After, daily counters', async () => {
    const calls = [];
    let now = Date.parse('2026-12-17T09:00:00Z');
    const fetchImpl = async (url, init) => {
      calls.push(url);
      if (url.includes('generativelanguage')) return new Response('quota', { status: 429, headers: { 'retry-after': '30' } });
      const body = JSON.parse(init.body);
      assert.equal(body.reasoning_effort, 'low', 'groq preset sends low reasoning effort');
      assert.equal(init.headers.Authorization, 'Bearer q-key');
      return ok('مرحبا');
    };
    const store = memStore();
    const r = createRouter({ providers: enabledProviders(settings), store, fetchImpl, LM: null, now: () => now });
    const out = await r.run({ user: 'hi', lang: 'ar' });
    assert.equal(out.provider, 'groq'); assert.equal(out.text, 'مرحبا');
    assert.deepEqual(out.tried, [{ id: 'gemini', error: 'rate' }]);
    const u = store.peek();
    assert.equal(u.cooldownUntil.gemini, now + 30000);
    assert.equal(u.counts.groq, 1); assert.equal(u.counts.gemini, 1, 'a rate-limited call also counts toward the day');
    // inside the cooldown: gemini is not called at all
    calls.length = 0; now += 10000;
    const out2 = await r.run({ user: 'hi' });
    assert.equal(out2.provider, 'groq');
    assert.ok(!calls.some((c) => c.includes('generativelanguage')), 'cooling provider skipped');
    assert.deepEqual(out2.tried, [{ id: 'gemini', skipped: 'cooldown' }]);
    // after the cooldown gemini is tried again
    calls.length = 0; now += 30000;
    await r.run({ user: 'hi' });
    assert.ok(calls[0].includes('generativelanguage'));
  });
  await test('ai: daily cap per provider, reset on a new day', async () => {
    let now = Date.parse('2026-12-17T08:00:00');
    const hits = { a: 0, b: 0 };
    const providers = [{ id: 'a', baseUrl: 'https://a.test/v1', model: 'm', apiKey: 'k', dailyCap: 2 }, { id: 'b', baseUrl: 'https://b.test/v1', model: 'm', apiKey: 'k', dailyCap: 100 }];
    const fetchImpl = async (url) => { hits[url.includes('a.test') ? 'a' : 'b']++; return ok('x'); };
    const r = createRouter({ providers, store: memStore(), fetchImpl, LM: null, now: () => now });
    for (let i = 0; i < 4; i++) await r.run({ user: 'q' });
    assert.deepEqual(hits, { a: 2, b: 2 });
    now += 24 * 3600e3; // next day
    await r.run({ user: 'q' });
    assert.equal(hits.a, 3, 'counter reset at midnight');
  });
  await test('ai: 5xx, timeouts, empty answers and auth errors fall back; auth gets a long cooldown', async () => {
    const now = Date.parse('2026-12-17T10:00:00Z');
    const providers = ['p1', 'p2', 'p3', 'p4', 'p5'].map((id) => ({ id, baseUrl: `https://${id}.test/v1`, model: 'm', apiKey: 'k', dailyCap: 50 }));
    const fetchImpl = async (url, init) => {
      if (url.includes('p1')) return new Response('down', { status: 503 });
      if (url.includes('p2')) return new Promise((_, rej) => init.signal.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' }))));
      if (url.includes('p3')) return ok('   ');
      if (url.includes('p4')) return new Response('bad key', { status: 401 });
      return ok('done');
    };
    const store = memStore();
    const out = await createRouter({ providers, store, fetchImpl, LM: null, now: () => now, timeoutMs: 50 }).run({ user: 'q' });
    assert.equal(out.provider, 'p5');
    assert.deepEqual(out.tried.map((x) => x.error), ['server', 'timeout', 'empty', 'auth']);
    const u = store.peek();
    assert.equal(u.cooldownUntil.p1, now + COOLDOWN.server);
    assert.equal(u.cooldownUntil.p4, now + COOLDOWN.auth);
    assert.ok(COOLDOWN.auth >= 3600e3);
    assert.match(u.lastError.p4, /auth: HTTP 401/);
  });
  await test('ai: all providers busy → clear error listing what was tried; none set up → "none"', async () => {
    const providers = [{ id: 'x', baseUrl: 'https://x.test/v1', model: 'm', apiKey: 'k' }];
    await assert.rejects(createRouter({ providers, store: memStore(), fetchImpl: async () => new Response('', { status: 429 }), LM: null }).run({ user: 'q' }), (e) => e instanceof AIError && e.kind === 'exhausted' && e.tried[0].error === 'rate');
    await assert.rejects(createRouter({ providers: [], store: memStore(), LM: null }).run({ user: 'q' }), (e) => e.kind === 'none');
  });
  await test('ai: Chrome built-in AI — used on-device when available, skipped when unavailable/missing or for Arabic', async () => {
    const mkLM = (avail, out = 'nano says hi') => ({
      calls: 0,
      availability: async (o) => { assert.deepEqual(o.expectedOutputs[0].languages, ['en']); return avail; },
      create: async function (o) { this.calls++; assert.equal(o.initialPrompts[0].role, 'system'); return { prompt: async () => out, destroy() {} }; },
    });
    assert.equal(await chromeAiStatus('en', null), 'missing');
    assert.equal(await chromeAiStatus('ar', mkLM('available')), 'unsupported-language');
    assert.equal(await chromeAiStatus('en', mkLM('unavailable')), 'unavailable');
    const providers = enabledProviders({ ...settings, aiChrome: true });
    const net = async () => ok('from-network');
    // available → on-device, no network
    let LM = mkLM('available');
    let out = await createRouter({ providers, store: memStore(), fetchImpl: async () => { throw new Error('network must not be used'); }, LM }).run({ system: 'sys', user: 'hello', lang: 'en' });
    assert.equal(out.provider, 'chrome'); assert.equal(out.text, 'nano says hi'); assert.equal(LM.calls, 1);
    // unavailable → next provider
    LM = mkLM('unavailable');
    out = await createRouter({ providers, store: memStore(), fetchImpl: net, LM }).run({ system: 's', user: 'hello', lang: 'en' });
    assert.equal(out.provider, 'gemini'); assert.equal(out.tried[0].skipped, 'unavailable'); assert.equal(LM.calls, 0);
    // missing API → next provider
    out = await createRouter({ providers, store: memStore(), fetchImpl: net, LM: null }).run({ system: 's', user: 'hello', lang: 'en' });
    assert.equal(out.tried[0].skipped, 'missing');
    // Arabic output → Gemini Nano is skipped (Prompt API languages: en/ja/es/de/fr)
    LM = mkLM('available');
    out = await createRouter({ providers, store: memStore(), fetchImpl: net, LM }).run({ system: 's', user: 'اكتب', lang: 'ar' });
    assert.equal(out.provider, 'gemini'); assert.equal(out.tried[0].skipped, 'language'); assert.equal(LM.calls, 0);
    // create() throws (e.g. download needs a user gesture) → cooldown + fallback
    LM = { availability: async () => 'downloadable', create: async () => { throw Object.assign(new Error('needs gesture'), { name: 'NotAllowedError' }); } };
    out = await createRouter({ providers, store: memStore(), fetchImpl: net, LM }).run({ system: 's', user: 'hello', lang: 'en' });
    assert.equal(out.provider, 'gemini');
  });
  await test('ai: tasks keep prompts short and outputs small; v1.0 settings migrate to the provider list', () => {
    const p = { name: 'Sara', degree: 'BSc CS', skills: Array.from({ length: 60 }, (_, i) => `skill${i}`), experience: ['Intern at X'] };
    for (const t of [TASKS.answer(p, 'Why us?', 'ar'), TASKS.coverLetter(p, { title: 'Analyst' }, 'en'), TASKS.summary(p), TASKS.keywords(p, []), TASKS.translate('مرحبا', 'en')]) {
      assert.ok(t.user.length < 3200, `prompt length ${t.user.length}`);
      assert.ok(t.maxTokens <= 700);
    }
    assert.match(TASKS.answer(p, 'Why us?', 'ar').user, /Modern Standard Arabic/);
    assert.match(TASKS.coverLetter(p, {}, 'en').system, /Never invent/);
    const m = migrateAiSettings({ ai: { enabled: true, baseUrl: 'https://api.groq.com/openai/v1', apiKey: 'k', model: 'x' } });
    assert.deepEqual(m.aiProviders, [{ id: 'groq', enabled: true, apiKey: 'k', model: 'x', baseUrl: '' }]);
    const c = migrateAiSettings({ ai: { enabled: false, baseUrl: 'https://my.llm.example/v1', apiKey: 'k', model: 'y' } });
    assert.equal(c.aiProviders[0].id, 'custom'); assert.equal(c.aiProviders[0].baseUrl, 'https://my.llm.example/v1');
    assert.deepEqual(migrateAiSettings({ ai: {} }).aiProviders, []);
    assert.equal(migrateAiSettings({ aiProviders: [] }).aiChrome, undefined, 'already migrated settings are untouched');
  });
  await test('ai: OpenRouter preset sends an app title header; chat() rejects non-https and maps errors', async () => {
    let hdr;
    const pre = enabledProviders({ aiChrome: false, aiProviders: [{ id: 'openrouter', enabled: true, apiKey: 'or' }] })[0];
    assert.equal(pre.model, 'openrouter/free');
    await chat(pre, [{ role: 'user', content: 'x' }], { fetchImpl: async (u, i) => { hdr = i.headers; return ok('y'); } });
    assert.equal(hdr['X-Title'], 'Wazifati AI');
    await assert.rejects(chat({ baseUrl: 'http://x', apiKey: 'k', model: 'm' }, []), /https/);
    await assert.rejects(chat({ baseUrl: 'https://x', apiKey: 'k', model: 'm' }, [], { fetchImpl: async () => { throw new TypeError('Failed to fetch'); } }), (e) => e.kind === 'network');
  });

  // ---------------- Apply kit ----------------
  const profile = { name: 'Sara Al-Qahtani', degree: 'BSc Computer Science', university: 'King Saud University', graduationYear: '2023', skills: ['SQL', 'Power BI', 'Python'], experience: ['Data intern at STC'], expectedSalary: 9000, noticePeriod: 'Immediately', relocate: 'yes', phone: '+966551234567', email: 's@x.com' };
  const job = { title: 'Junior Data Analyst', company: 'Tamara', url: 'https://jobs.lever.co/tamara/1', location: 'Riyadh' };
  await test('kit: cover letter + 6 screening answers + follow-up email, in English and Arabic, honest (profile only)', () => {
    const en = buildKit(job, profile, { lang: 'en' });
    assert.ok(en.coverLetter.includes('Tamara') && en.coverLetter.includes('Sara Al-Qahtani'));
    assert.equal(en.questions.length, 6);
    assert.ok(en.questions.find((q) => q.key === 'why').a.includes('Tamara'));
    assert.equal(en.questions.find((q) => q.key === 'salary').a, '9000 SAR per month (negotiable)');
    assert.match(en.email.subject, /Junior Data Analyst/);
    const ar = buildKit(job, profile, { lang: 'ar' });
    assert.ok(/[\u0600-\u06FF]/.test(ar.coverLetter) && /[\u0600-\u06FF]/.test(ar.email.body));
    assert.equal(ar.questions.find((q) => q.key === 'notice').a, 'فورًا');
    assert.ok(!kitText(en).includes('{'), 'no unfilled placeholders');
    assert.equal(templateAnswer('salary', {}, {}, 'en'), 'Negotiable, in line with your salary scale');
  });
  await test('kit: the user’s saved answers win over templates (cross-language)', () => {
    const answers = upsertAnswer([], { q: 'What is your expected salary?', a: '10,000 SAR' }).list;
    const ar = buildKit(job, profile, { lang: 'ar', answers });
    const s = ar.questions.find((q) => q.key === 'salary');
    assert.equal(s.a, '10,000 SAR'); assert.equal(s.source, 'saved');
  });
  await test('kit: tracker entry with a 5-day follow-up reminder; re-running reuses the entry', () => {
    const now = new Date('2026-12-17T09:00:00Z');
    const r = kitTrackerEntry([], job, now);
    assert.ok(r.added); assert.equal(r.entry.status, 'saved');
    assert.equal(Math.round((new Date(r.entry.followUpAt) - now) / 864e5), KIT_FOLLOWUP_DAYS);
    assert.equal(KIT_FOLLOWUP_DAYS, 5);
    const r2 = kitTrackerEntry(r.list, { ...job, url: job.url + '?utm_source=x' }, now);
    assert.ok(!r2.added); assert.equal(r2.list.length, 1);
  });

  // ---------------- Daily nudge ----------------
  await test('nudge: only NEW, relevant, non-senior matches are counted; seen list capped; 10:00 schedule', async () => {
    const ranked = [{ id: 'a', match: { score: 80 } }, { id: 'b', match: { score: 30 } }, { id: 'c', match: { score: 90, senior: true } }, { id: 'd', match: { score: 70 } }];
    assert.deepEqual(newMatches(ranked, ['d']).map((j) => j.id), ['a']);
    const seen = updateSeen(['x'], ranked);
    assert.ok(seen.includes('a') && seen.includes('x'));
    assert.equal(minutesUntil(10, new Date('2026-12-17T09:30:00')), 30);
    assert.equal(minutesUntil(10, new Date('2026-12-17T10:30:00')), 23.5 * 60);
    const gh = { jobs: [{ id: 1, title: 'Junior Data Analyst', location: { name: 'Riyadh, Saudi Arabia' }, absolute_url: 'https://boards.greenhouse.io/x/jobs/1', company_name: 'X' }, { id: 2, title: 'Chef', location: { name: 'Riyadh' }, absolute_url: 'https://boards.greenhouse.io/x/jobs/2' }] };
    const fetchImpl = async () => new Response(JSON.stringify(gh), { status: 200 });
    const loc = [{ id: 'riyadh', en: 'Riyadh', ar: 'الرياض', country: 'Saudi Arabia', cc: 'sa' }];
    const r1 = await computeNudge({ boards: [{ provider: 'greenhouse', token: 'x' }], keywords: [{ term: 'Data Analyst', on: true }], skills: ['SQL'], locations: loc, seen: [], fetchImpl });
    assert.equal(r1.count, 1); assert.equal(r1.top[0].title, 'Junior Data Analyst');
    const r2 = await computeNudge({ boards: [{ provider: 'greenhouse', token: 'x' }], keywords: [{ term: 'Data Analyst', on: true }], skills: [], locations: loc, seen: r1.seen, fetchImpl });
    assert.equal(r2.count, 0, 'already-seen jobs do not nudge again');
    const r3 = await computeNudge({ boards: [], keywords: [{ term: 'x', on: false }], locations: [], seen: [] });
    assert.equal(r3.skipped, 'no-keywords');
  });

  // ---------------- Security: no shared keys, nothing remote ----------------
  await test('security: no API keys embedded anywhere in the extension', () => {
    const files = [];
    const walk = (d) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) { if (f !== 'lib') walk(p); } else if (/\.(js|json|html)$/.test(f)) files.push(p); } };
    walk(ext);
    const KEYISH = /AIza[0-9A-Za-z_-]{30,}|gsk_[0-9A-Za-z]{20,}|sk-or-v1-[0-9a-f]{20,}|sk-[A-Za-z0-9]{32,}|csk-[0-9a-z]{20,}|Bearer [A-Za-z0-9_-]{24,}/;
    for (const f of files) assert.ok(!KEYISH.test(fs.readFileSync(f, 'utf8')), `key-like string in ${f}`);
  });
}
