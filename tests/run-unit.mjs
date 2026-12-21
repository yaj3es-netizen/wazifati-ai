// Unit + static tests (Node, no browser): parser, keywords, URL builders, match scoring, tracker/CSV, outreach,
// AI client (mocked), job normalisers (mocked), manifest validation, syntax check of every JS file.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import mammoth from 'mammoth';

import { parseCvText, normalizeText, extractPhone, extractGpa, extractLinks, extractCity, normalizeArabic } from '../extension/js/parser.js';
import { textFromPdfData, textFromDocx, docxTextFallback } from '../extension/js/extract.js';
import { expandKeywords, synonymsFor, toEnglish, parseAiKeywords, findFamilyForTerm, isFreshGraduate } from '../extension/js/keywords.js';
import { buildSearchUrls, isBlockedUrl, gmailComposeUrl, mailtoUrl, whatsappUrl, slugify, resolveLocation } from '../extension/js/urls.js';
import { matchScore, filterAndRank, locationMatches } from '../extension/js/match.js';
import { addJob, setStatus, toCSV, fromCSV, parseCSV, mergeImport, normalizeUrl, dueFollowUps, appliedOn, countsByStatus } from '../extension/js/tracker.js';
import { renderTemplate, fillTemplate, TEMPLATES, TEMPLATE_IDS, dailySummaryText, jobShareText } from '../extension/js/outreach.js';
import { chat, chatUrl, originPattern, aiCoverLetter } from '../extension/js/ai.js';
import { PROVIDERS, fetchBoard, fetchBoards, parseBoardInput, planFetches } from '../extension/js/jobs.js';
import { STRINGS, t } from '../extension/js/i18n.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const ext = path.join(root, 'extension');
const dict = JSON.parse(fs.readFileSync(path.join(ext, 'data/keywords.json'), 'utf8'));
const fx = (f) => path.join(here, 'fixtures', f);
const ab = (buf) => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length);

const results = [];
async function test(name, fn) {
  try { await fn(); results.push({ name, ok: true }); console.log(`PASS  ${name}`); }
  catch (e) { results.push({ name, ok: false, detail: e.message }); console.log(`FAIL  ${name}\n      ${e.message.split('\n').slice(0, 6).join('\n      ')}`); }
}

// ---------------- Parser ----------------
const EXPECT = {
  en: { name: 'Sara Al-Qahtani', email: 'sara.qahtani@example.com', phone: '+966551234567', city: 'Riyadh', gpa: '4.6/5.0', graduationYear: '2023', nationality: 'Saudi' },
  ar: { name: 'محمد عبدالله العتيبي', email: 'm.otaibi@example.com', phone: '+966501234567', city: 'Jeddah', gpa: '3.7/4', graduationYear: '2024', nationality: 'سعودي' },
};
async function textOf(lang, kind) {
  if (kind === 'txt') return fs.readFileSync(fx(`cv-${lang}.txt`), 'utf8');
  if (kind === 'pdf') return textFromPdfData(pdfjs, new Uint8Array(fs.readFileSync(fx(`cv-${lang}.pdf`))));
  if (kind === 'docx') return textFromDocx(ab(fs.readFileSync(fx(`cv-${lang}.docx`))), { extractRawText: ({ arrayBuffer }) => mammoth.extractRawText({ buffer: Buffer.from(arrayBuffer) }) }); // Node mammoth takes a Buffer; the browser build takes the ArrayBuffer directly
  if (kind === 'docx-fallback') return docxTextFallback(ab(fs.readFileSync(fx(`cv-${lang}.docx`))));
}
for (const lang of ['en', 'ar']) {
  for (const kind of ['txt', 'pdf', 'docx', 'docx-fallback']) {
    await test(`parser: ${lang.toUpperCase()} ${kind} CV → core fields`, async () => {
      const p = parseCvText(await textOf(lang, kind), dict);
      for (const [k, v] of Object.entries(EXPECT[lang])) assert.equal(p[k], v, `${k}`);
      assert.ok(p.skills.length >= 4, 'skills');
      assert.ok(p.education.length >= 1, 'education');
      assert.ok(p.experience.length >= 1, 'experience');
      assert.ok(p.titles.length >= 1, 'titles');
      if (lang === 'en') {
        assert.equal(p.links.linkedin, 'https://linkedin.com/in/sara-qahtani');
        assert.equal(p.links.github, 'https://github.com/saraq');
        assert.equal(p.links.portfolio, 'https://saraq.dev');
        assert.ok(p.skills.includes('Power BI') && p.skills.includes('SQL'));
        assert.match(p.degree, /Bachelor of Science in Computer Science/);
      } else {
        assert.ok(p.skills.includes('IFRS') && p.skills.includes('SAP'));
        assert.match(p.degree, /بكالوريوس محاسبة/);
        assert.equal(p.lang, 'ar');
      }
    });
  }
}
await test('parser: phone formats (Saudi local/intl, UAE, Arabic-Indic digits)', () => {
  assert.equal(extractPhone('Mobile: 055 123 4567'), '+966551234567');
  assert.equal(extractPhone('+966 50 765 4321'), '+966507654321');
  assert.equal(extractPhone('00966 54 111 2222'), '+966541112222');
  assert.equal(extractPhone('Tel: +971 50 123 4567'), '+971501234567');
  assert.equal(extractPhone(normalizeText('جوال ٠٥٥٩٨٧٦٥٤٣')), '+966559876543');
  assert.equal(extractPhone('2019 - 2023'), '');
});
await test('parser: GPA variants', () => {
  assert.equal(extractGpa('GPA: 3.85/4.00'), '3.85/4.00');
  assert.equal(extractGpa('CGPA 4.2 out of 5'), '4.2/5');
  assert.equal(extractGpa('المعدل التراكمي 4.5 من 5'), '4.5/5');
  assert.equal(extractGpa('Graduated with 3.2 / 4 overall'), '3.2/4');
});
await test('parser: links, city, Arabic normalisation', () => {
  const l = extractLinks('www.linkedin.com/in/ali-x | github.com/alix | portfolio: ali.design');
  assert.equal(l.linkedin, 'https://www.linkedin.com/in/ali-x');
  assert.equal(l.github, 'https://github.com/alix');
  assert.equal(l.portfolio, 'https://ali.design');
  assert.equal(extractCity('Address: Al Khobar, Eastern Province'), 'Khobar');
  assert.equal(extractCity('الدمام - حي الفيصلية'), 'Dammam');
  assert.equal(normalizeArabic('إدارة الأعمال'), 'اداره الاعمال');
  assert.equal(normalizeText('ﻣﺤﺎﺳﺐ'), 'محاسب'); // presentation forms → base letters
});
await test('parser: empty / garbage input does not throw', () => {
  const p = parseCvText('', dict);
  assert.equal(p.name, '');
  assert.deepEqual(p.skills, []);
  parseCvText('%%%% ### 12345 @@@', dict);
});

// ---------------- Keywords ----------------
await test('dictionary: ≥60 families, each with EN + AR titles and skills, unique ids', () => {
  assert.ok(dict.families.length >= 60, `${dict.families.length}`);
  const ids = new Set();
  for (const f of dict.families) {
    assert.ok(f.en.length >= 2 && f.ar.length >= 2 && f.skills.length >= 4, f.id);
    assert.ok(f.ar.every((x) => /[\u0600-\u06FF]/.test(x)), `${f.id} ar`);
    assert.ok(!ids.has(f.id), `dup ${f.id}`); ids.add(f.id);
  }
  for (const need of ['accountant', 'software_engineer', 'data_analyst', 'hr', 'marketing', 'sales', 'nurse', 'civil_engineer', 'mechanical_engineer', 'electrical_engineer', 'customer_service', 'admin_assistant', 'graphic_design', 'cybersecurity', 'supply_chain']) assert.ok(ids.has(need), need);
});
await test('keywords: EN CV expands to data/software titles in EN + AR', () => {
  const p = parseCvText(fs.readFileSync(fx('cv-en.txt'), 'utf8'), dict);
  const { keywords, families } = expandKeywords(p, dict, { now: new Date('2024-06-01') });
  assert.equal(families[0], 'data_analyst');
  const terms = keywords.map((k) => k.term);
  assert.ok(terms.includes('Data Analyst') && terms.includes('محلل بيانات') && terms.includes('Software Engineer'), terms.join('|'));
  assert.ok(keywords.some((k) => k.lang === 'ar') && keywords.some((k) => k.lang === 'en'));
  assert.ok(terms.includes('Fresh Graduate'), 'fresh-grad terms (graduated 2023, now 2024)');
});
await test('keywords: Arabic accounting CV → accountant family, English synonyms', () => {
  const p = parseCvText(fs.readFileSync(fx('cv-ar.txt'), 'utf8'), dict);
  const { keywords, families } = expandKeywords(p, dict);
  assert.equal(families[0], 'accountant');
  assert.ok(keywords.map((k) => k.term).includes('Accountant'));
});
await test('keywords: synonyms / toEnglish / family lookup / fresh graduate', () => {
  assert.ok(synonymsFor('محاسب', dict).includes('Accountant'));
  assert.ok(synonymsFor('Nurse', dict).some((s) => /ممرض/.test(s)));
  assert.equal(toEnglish('مهندس مدني', dict), 'Civil Engineer');
  assert.equal(toEnglish('Data Analyst', dict), 'Data Analyst');
  assert.equal(findFamilyForTerm('موارد بشرية', dict)?.id, 'hr');
  assert.equal(isFreshGraduate({ graduationYear: '2025' }, new Date('2026-12-16')), true);
  assert.equal(isFreshGraduate({ graduationYear: '2015' }, new Date('2026-12-16')), false);
});
await test('keywords: AI response parser (JSON array, list, junk)', () => {
  assert.deepEqual(parseAiKeywords('Here you go: ["Data Analyst", "محلل بيانات", "BI Developer"]'), ['Data Analyst', 'محلل بيانات', 'BI Developer']);
  assert.deepEqual(parseAiKeywords('1. Accountant\n2. "Auditor"\n- محاسب'), ['Accountant', 'Auditor', 'محاسب']);
  assert.deepEqual(parseAiKeywords(''), []);
});

// ---------------- URLs ----------------
await test('urls: every board link for EN keyword + Riyadh', () => {
  const u = buildSearchUrls('Data Analyst', dict.locations.find((l) => l.id === 'riyadh'));
  assert.equal(u.linkedin, 'https://www.linkedin.com/jobs/search/?keywords=Data%20Analyst&location=Riyadh%2C%20Saudi%20Arabia');
  assert.equal(u.indeed, 'https://sa.indeed.com/jobs?q=Data%20Analyst&l=Riyadh');
  assert.equal(u.bayt, 'https://www.bayt.com/en/saudi-arabia/jobs/data-analyst-jobs-in-riyadh/');
  assert.equal(u.gulftalent, 'https://www.gulftalent.com/saudi-arabia/jobs/riyadh/title/data-analyst');
  assert.equal(u.naukrigulf, 'https://www.naukrigulf.com/data-analyst-jobs-in-riyadh');
  assert.equal(u.google, 'https://www.google.com/search?q=Data%20Analyst%20jobs%20Riyadh&ibp=htl;jobs');
  assert.equal(u.jadarat, 'https://jadarat.sa/ExploreJobs?JobTab=1');
});
await test('urls: Arabic keyword, remote, Dubai, country-level', () => {
  const ar = buildSearchUrls('محاسب', dict.locations.find((l) => l.id === 'jeddah'), 'Accountant');
  assert.equal(ar.bayt, 'https://www.bayt.com/ar/saudi-arabia/jobs/?q=%D9%85%D8%AD%D8%A7%D8%B3%D8%A8');
  assert.equal(ar.gulftalent, 'https://www.gulftalent.com/saudi-arabia/jobs/jeddah/title/accountant');
  assert.equal(ar.naukrigulf, 'https://www.naukrigulf.com/accountant-jobs-in-jeddah');
  assert.ok(ar.linkedin.includes('keywords=%D9%85%D8%AD%D8%A7%D8%B3%D8%A8'));
  const rem = buildSearchUrls('UX Designer', dict.locations.find((l) => l.id === 'remote'));
  assert.ok(rem.linkedin.endsWith('&f_WT=2') && rem.indeed.endsWith('l=Remote'));
  const dxb = buildSearchUrls('Nurse', dict.locations.find((l) => l.id === 'dubai'));
  assert.ok(dxb.indeed.startsWith('https://ae.indeed.com/') && dxb.bayt.includes('/en/uae/jobs/nurse-jobs-in-dubai/') && dxb.gulftalent.includes('/uae/jobs/dubai/'));
  const ksa = buildSearchUrls('Accountant', dict.locations.find((l) => l.id === 'saudi'));
  assert.equal(ksa.naukrigulf, 'https://www.naukrigulf.com/accountant-jobs-in-saudi-arabia');
  assert.equal(slugify('QA/QC Engineer & Inspector'), 'qa-qc-engineer-and-inspector');
  assert.equal(resolveLocation(null).label, 'Saudi Arabia');
});
await test('urls: blocked hosts and compose/share links', () => {
  for (const u of ['https://www.linkedin.com/jobs/view/1', 'https://sa.indeed.com/viewjob?jk=1', 'https://www.bayt.com/en/x', 'https://www.gulftalent.com/x', 'https://www.naukrigulf.com/x', 'https://jadarat.sa/x', 'chrome://extensions']) assert.equal(isBlockedUrl(u), true, u);
  for (const u of ['https://job-boards.greenhouse.io/tamara/jobs/1', 'https://jobs.lever.co/x/1/apply', 'https://aramco.wd3.myworkdayjobs.com/x', 'https://docs.google.com/forms/d/x']) assert.equal(isBlockedUrl(u), false, u);
  assert.equal(gmailComposeUrl({ to: 'hr@x.com', subject: 'Hi & bye', body: 'L1\nL2' }), 'https://mail.google.com/mail/?view=cm&fs=1&to=hr%40x.com&su=Hi%20%26%20bye&body=L1%0AL2');
  assert.equal(mailtoUrl({ to: 'hr@x.com', subject: 'مرحبا', body: 'x' }), 'mailto:hr@x.com?subject=%D9%85%D8%B1%D8%AD%D8%A8%D8%A7&body=x');
  assert.equal(whatsappUrl('Hi there', '+966 55 123 4567'), 'https://wa.me/966551234567?text=Hi%20there');
  assert.equal(whatsappUrl('x'), 'https://wa.me/?text=x');
});

// ---------------- Match scoring ----------------
const riyadh = dict.locations.find((l) => l.id === 'riyadh');
const saudi = dict.locations.find((l) => l.id === 'saudi');
const remote = dict.locations.find((l) => l.id === 'remote');
const kws = [{ term: 'Data Analyst' }, { term: 'محلل بيانات' }, { term: 'Business Intelligence Analyst' }];
await test('match: title + skills + location scoring and ordering', () => {
  const a = matchScore({ title: 'Data Analyst', location: 'Riyadh, Saudi Arabia', snippet: 'SQL, Power BI and Python' }, { keywords: kws, skills: ['SQL', 'Power BI', 'Python'], locations: [riyadh] });
  const b = matchScore({ title: 'Senior Data Analyst', location: 'Riyadh', snippet: '' }, { keywords: kws, skills: ['SQL'], locations: [riyadh] });
  const c = matchScore({ title: 'Office Manager', location: 'Berlin', snippet: 'SQL' }, { keywords: kws, skills: ['SQL'], locations: [riyadh] });
  assert.ok(a.score >= 80 && a.score <= 100, `a=${a.score}`);
  assert.ok(b.score < a.score && b.senior, `b=${b.score}`);
  assert.ok(c.score < 30 && !c.keywordHits.length, `c=${c.score}`);
  const ar = matchScore({ title: 'محلل بيانات', location: 'الرياض' }, { keywords: kws, locations: [riyadh] });
  assert.ok(ar.keywordHits.includes('محلل بيانات') && ar.score >= 50, JSON.stringify(ar));
});
await test('match: location filter (city, Saudi-wide, remote) and dedupe in filterAndRank', () => {
  assert.equal(locationMatches({ location: 'Jeddah, Saudi Arabia' }, [saudi]), true);
  assert.equal(locationMatches({ location: 'Dubai, UAE' }, [saudi]), false);
  assert.equal(locationMatches({ location: 'Remote - EMEA', remote: true }, [remote]), true);
  assert.equal(locationMatches({ location: 'Riyadh' }, []), true);
  const jobs = [
    { title: 'Data Analyst', location: 'Riyadh', url: 'u1' },
    { title: 'Data Analyst', location: 'Riyadh', url: 'u1' },
    { title: 'BI Analyst (Business Intelligence Analyst)', location: 'Remote', remote: true, url: 'u2' },
    { title: 'Chef', location: 'Riyadh', url: 'u3' },
    { title: 'Data Analyst', location: 'London', url: 'u4' },
  ];
  const r = filterAndRank(jobs, { keywords: kws, skills: [], locations: [riyadh, remote] });
  assert.deepEqual(r.map((j) => j.url), ['u1', 'u2']);
  assert.ok(r[0].match.score > r[1].match.score);
});

// ---------------- Tracker & CSV ----------------
await test('tracker: duplicate protection by normalised URL', () => {
  let list = [];
  let r = addJob(list, { title: 'Accountant', company: 'Tamara', url: 'https://job-boards.eu.greenhouse.io/tamara/jobs/1?gh_src=abc&utm_source=li#apply' });
  assert.ok(r.added); list = r.list;
  r = addJob(list, { title: 'Accountant (copy)', url: 'https://job-boards.eu.greenhouse.io/tamara/jobs/1/' });
  assert.equal(r.added, false);
  r = addJob(list, { title: 'Accountant', url: 'https://job-boards.eu.greenhouse.io/tamara/jobs/2' });
  assert.ok(r.added);
  assert.equal(normalizeUrl('https://WWW.Example.com/a/?utm_medium=x&id=5'), 'https://example.com/a?id=5');
});
await test('tracker: status flow, follow-up scheduling, counts, due list', () => {
  const now = new Date('2026-12-01T10:00:00Z');
  let list = addJob([], { title: 'HR Specialist', company: 'X', url: 'https://x.com/1' }, now).list;
  const id = list[0].id;
  list = setStatus(list, id, 'applied', { now, reminderDays: 7 });
  assert.equal(list[0].appliedAt, now.toISOString());
  assert.equal(list[0].followUpAt, new Date('2026-12-08T10:00:00Z').toISOString());
  assert.equal(appliedOn(list, now), 1);
  assert.equal(dueFollowUps(list, new Date('2026-12-07T10:00:00Z')).length, 0);
  assert.equal(dueFollowUps(list, new Date('2026-12-09T10:00:00Z')).length, 1);
  list = setStatus(list, id, 'offer', { now });
  assert.equal(list[0].followUpAt, '');
  assert.equal(countsByStatus(list).offer, 1);
});
await test('CSV: export with BOM, quoting, Arabic, formula-injection guard; round-trip import', () => {
  const list = [
    { title: 'Accountant, GL', company: 'شركة "النخبة"', location: 'الرياض', url: 'https://x.com/1', status: 'applied', notes: 'Line1\nLine2', source: 'manual' },
    { title: '=HYPERLINK("evil")', company: '+cmd', location: '', url: 'https://x.com/2', status: 'saved', notes: '@sum', source: 'manual' },
  ];
  const csv = toCSV(list);
  assert.ok(csv.startsWith('\uFEFFtitle,company,location,url,status'));
  assert.ok(csv.includes('"Accountant, GL"') && csv.includes('"شركة ""النخبة"""') && csv.includes('"Line1\nLine2"'));
  assert.ok(csv.includes(`"'=HYPERLINK(""evil"")"`) && csv.includes("'+cmd") && csv.includes("'@sum"));
  const back = fromCSV(csv);
  assert.equal(back.length, 2);
  assert.equal(back[0].company, 'شركة "النخبة"');
  assert.equal(back[0].notes, 'Line1\nLine2');
  assert.equal(back[1].title, '=HYPERLINK("evil")');
  assert.deepEqual(parseCSV('a,b\r\n1,"x,y"\r\n'), [['a', 'b'], ['1', 'x,y']]);
  const merged = mergeImport(addJob([], list[0]).list, back);
  assert.equal(merged.added, 1); assert.equal(merged.skipped, 1);
});

// ---------------- Outreach ----------------
await test('outreach: 4 templates × EN/AR, all variables replaced', () => {
  const profile = { name: 'Sara Al-Qahtani', phone: '+966551234567', email: 's@x.com', degree: 'BSc Computer Science, KSU', skills: ['SQL', 'Python'], city: 'Riyadh', links: { linkedin: 'https://linkedin.com/in/s' } };
  for (const id of TEMPLATE_IDS) {
    for (const lang of ['en', 'ar']) {
      const r = renderTemplate(id, lang, profile, { title: 'Data Analyst', company: 'Tamara' }, 'Noura');
      assert.ok(!/\{\w+\}/.test(r.subject + r.body), `${id}/${lang} unreplaced`);
      assert.ok(r.body.includes('Tamara') && r.body.includes('Sara Al-Qahtani') && r.subject.includes('Data Analyst'), `${id}/${lang}`);
      if (lang === 'ar') assert.ok(/[\u0600-\u06FF]/.test(r.body));
      assert.ok(TEMPLATES[id][lang].body.includes('{company}') && TEMPLATES[id][lang].body.includes('{myName}'));
    }
  }
  assert.equal(fillTemplate('Hi {name}, {unknown}!', { name: 'A' }), 'Hi A, !');
  const s = dailySummaryText([{ status: 'applied', appliedAt: '2026-12-16T08:00:00Z', followUpAt: '2026-12-10T00:00:00Z', title: 'X', company: 'Y' }], { lang: 'en', goal: 5, now: new Date('2026-12-16T12:00:00Z') });
  assert.ok(s.includes('Applied today: 1 of 5') && s.includes('Follow-ups due'));
  assert.ok(jobShareText({ title: 'Nurse', company: 'KFSH', location: 'Riyadh', url: 'https://x' }, 'ar').includes('Nurse في KFSH'));
});

// ---------------- AI client (mock fetch) ----------------
await test('ai: OpenAI-compatible request shape, URL handling, errors', async () => {
  let captured;
  const fetchImpl = async (url, init) => { captured = { url, init }; return new Response(JSON.stringify({ choices: [{ message: { content: ' Dear team… ' } }] }), { status: 200 }); };
  const cfg = { baseUrl: 'https://api.example.ai/v1/', apiKey: 'sk-test', model: 'm1' };
  const out = await aiCoverLetter(cfg, { name: 'Sara', skills: ['SQL'] }, { title: 'Data Analyst', company: 'Tamara' }, 'ar', { fetchImpl });
  assert.equal(out, 'Dear team…');
  assert.equal(captured.url, 'https://api.example.ai/v1/chat/completions');
  assert.equal(captured.init.headers.Authorization, 'Bearer sk-test');
  const body = JSON.parse(captured.init.body);
  assert.equal(body.model, 'm1'); assert.ok(body.messages[1].content.includes('Arabic'));
  assert.equal(chatUrl('https://x.ai/v1/chat/completions'), 'https://x.ai/v1/chat/completions');
  assert.equal(originPattern('https://api.groq.com/openai/v1'), 'https://api.groq.com/*');
  assert.throws(() => chatUrl('http://insecure'));
  await assert.rejects(chat({ baseUrl: 'https://x', apiKey: 'k', model: 'm' }, [], { fetchImpl: async () => new Response('nope', { status: 401 }) }), /HTTP 401/);
  await assert.rejects(chat({}, []), /not configured/);
});

// ---------------- Job providers (mock fetch) ----------------
await test('jobs: normalisers for Greenhouse, Lever, SmartRecruiters + board input parser + plan', async () => {
  const mk = (data) => async () => new Response(JSON.stringify(data), { status: 200 });
  const gh = await fetchBoard({ provider: 'greenhouse', token: 'tamara', name: 'Tamara' }, { fetchImpl: mk({ jobs: [{ id: 1, title: 'Accountant', absolute_url: 'https://job-boards.eu.greenhouse.io/tamara/jobs/1', location: { name: 'Riyadh, Saudi Arabia' }, company_name: 'Tamara', first_published: '2026-12-01' }] }) });
  assert.equal(gh.jobs[0].title, 'Accountant'); assert.equal(gh.jobs[0].location, 'Riyadh, Saudi Arabia'); assert.equal(gh.jobs[0].source, 'greenhouse');
  const lv = await fetchBoard({ provider: 'lever', token: 'x' }, { fetchImpl: mk([{ id: 'a', text: 'Data Analyst', hostedUrl: 'https://jobs.lever.co/x/a', categories: { location: 'Remote', team: 'Data' }, workplaceType: 'remote', createdAt: 1765000000000, descriptionPlain: 'SQL' }]) });
  assert.equal(lv.jobs[0].remote, true); assert.equal(lv.jobs[0].snippet, 'SQL');
  const sr = await fetchBoard({ provider: 'smartrecruiters', token: 'DeliveryHero' }, { fetchImpl: mk({ content: [{ id: '7', name: 'Ops Associate', company: { identifier: 'DeliveryHero', name: 'Delivery Hero' }, location: { city: 'Riyadh', country: 'sa', fullLocation: 'Riyadh, Saudi Arabia' }, releasedDate: '2026-12-14' }] }) });
  assert.equal(sr.jobs[0].url, 'https://jobs.smartrecruiters.com/DeliveryHero/7'); assert.equal(sr.jobs[0].country, 'sa');
  const bad = await fetchBoard({ provider: 'lever', token: 'nope' }, { fetchImpl: async () => new Response('', { status: 404 }) });
  assert.equal(bad.error, 'HTTP 404');
  assert.deepEqual(parseBoardInput('https://boards.greenhouse.io/stripe'), { provider: 'greenhouse', token: 'stripe', name: 'stripe' });
  assert.deepEqual(parseBoardInput('https://jobs.lever.co/palantir/abc'), { provider: 'lever', token: 'palantir', name: 'palantir' });
  assert.deepEqual(parseBoardInput('smartrecruiters:BoschGroup'), { provider: 'smartrecruiters', token: 'BoschGroup', name: 'BoschGroup' });
  assert.equal(parseBoardInput('not a board!'), null);
  const plan = planFetches([{ provider: 'smartrecruiters', token: 'A' }, { provider: 'greenhouse', token: 'b' }], [{ id: 'riyadh', cc: 'sa' }, { id: 'dubai', cc: 'ae' }]);
  assert.deepEqual(plan.map((p) => `${p.token}:${p.opts?.country || '-'}`), ['A:sa', 'A:ae', 'b:-']);
  const all = await fetchBoards([{ provider: 'greenhouse', token: 'a' }, { provider: 'greenhouse', token: 'b' }], { fetchImpl: mk({ jobs: [] }) });
  assert.equal(all.length, 2);
});
await test('jobs: starter board list is well-formed (≥30, unique, known providers)', () => {
  const { boards } = JSON.parse(fs.readFileSync(path.join(ext, 'data/boards.json'), 'utf8'));
  assert.ok(boards.length >= 30, `${boards.length}`);
  const keys = new Set(boards.map((b) => `${b.provider}:${b.token}`));
  assert.equal(keys.size, boards.length);
  assert.ok(boards.every((b) => PROVIDERS[b.provider] && b.name));
});

// ---------------- i18n ----------------
await test('i18n: EN and AR have identical key sets; placeholders preserved', () => {
  const en = Object.keys(STRINGS.en).sort(), ar = Object.keys(STRINGS.ar).sort();
  assert.deepEqual(ar, en);
  for (const k of en) {
    // a plural token {#n|…} counts as the {n} placeholder it renders; duplicates collapse (EN may use a count twice)
    const ph = (s) => [...new Set((s.replace(/\{#(\w+)\|(?:[^{}]|\{\w+\})*\}/g, '{$1}').match(/\{\w+\}/g) || []))].sort().join();
    assert.equal(ph(STRINGS.ar[k]), ph(STRINGS.en[k]), k);
  }
  // Arabic counts agree with the number (3 حقول, 11 حقلًا) and the unknown-gender form is neutral, not masculine
  assert.equal(t('fillDone', { n: 3 }, 'ar'), 'عُبّئت 3 حقول. يُرجى مراجعة الحقول قبل إرسال الطلب.');
  assert.equal(t('fillDone', { n: 11 }, 'ar'), 'عُبّئ 11 حقلًا. يُرجى مراجعة الحقول قبل إرسال الطلب.');
  assert.equal(t('fillDone', { n: 1 }, 'en'), '1 field filled. Check it, then submit.');
  const html = fs.readFileSync(path.join(ext, 'sidepanel.html'), 'utf8');
  const used = [...html.matchAll(/data-i18n(?:-placeholder|-title|-aria)?="(\w+)"/g)].map((m) => m[1]);
  const missing = used.filter((k) => !STRINGS.en[k]);
  assert.deepEqual(missing, [], 'keys used in sidepanel.html');
  const js = fs.readFileSync(path.join(ext, 'js/sidepanel.js'), 'utf8') + fs.readFileSync(path.join(ext, 'background.js'), 'utf8');
  const usedJs = [...js.matchAll(/\bt\('(\w+)'/g)].map((m) => m[1]);
  assert.deepEqual(usedJs.filter((k) => !STRINGS.en[k]), [], 'keys used in JS');
});
await test('_locales: en + ar messages complete, store limits respected', () => {
  const en = JSON.parse(fs.readFileSync(path.join(ext, '_locales/en/messages.json'), 'utf8'));
  const ar = JSON.parse(fs.readFileSync(path.join(ext, '_locales/ar/messages.json'), 'utf8'));
  assert.deepEqual(Object.keys(ar).sort(), Object.keys(en).sort());
  for (const loc of [en, ar]) { assert.ok(loc.extName.message.length <= 75); assert.ok(loc.extDescription.message.length <= 132, `${loc.extDescription.message.length}`); assert.ok(loc.extShortName.message.length <= 12); }
});

// ---------------- Manifest & static checks ----------------
await test('manifest: valid MV3, required fields, minimal permissions, all referenced files exist', () => {
  const m = JSON.parse(fs.readFileSync(path.join(ext, 'manifest.json'), 'utf8'));
  assert.equal(m.manifest_version, 3);
  for (const k of ['name', 'version', 'description', 'default_locale', 'icons', 'action', 'background', 'side_panel', 'permissions']) assert.ok(m[k], k);
  assert.match(m.version, /^\d+\.\d+\.\d+$/);
  assert.deepEqual([...m.permissions].sort(), ['activeTab', 'alarms', 'contextMenus', 'notifications', 'scripting', 'sidePanel', 'storage']);
  // v2.2: all https sites at install, so no permission prompt ever interrupts searching, filling or sending
  assert.deepEqual(m.host_permissions, ['https://*/*']);
  assert.ok(!m.host_permissions.includes('<all_urls>') && !m.permissions.includes('tabs') && !m.content_scripts, 'no tabs permission, no static content scripts');
  assert.equal(m.content_security_policy.extension_pages, "script-src 'self'; object-src 'self'");
  const files = [m.background.service_worker, m.side_panel.default_path, ...Object.values(m.icons), ...Object.values(m.action.default_icon)];
  for (const f of files) assert.ok(fs.existsSync(path.join(ext, f)), f);
  for (const n of [16, 32, 48, 128]) {
    const b = fs.readFileSync(path.join(ext, `icons/icon${n}.png`));
    assert.equal(b.readUInt32BE(16), n, `icon${n} width`); assert.equal(b.readUInt32BE(20), n, `icon${n} height`);
  }
});
await test('permissions are all actually used in code', () => {
  const jsFiles = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? jsFiles(path.join(d, e.name)) : e.name.endsWith('.js') ? [path.join(d, e.name)] : []));
  const code = jsFiles(path.join(ext, 'js')).map((f) => fs.readFileSync(f, 'utf8')).join('\n') + fs.readFileSync(path.join(ext, 'background.js'), 'utf8');
  const uses = { storage: /chrome\.storage\./, sidePanel: /chrome\.sidePanel\./, scripting: /chrome\.scripting\.executeScript/, alarms: /chrome\.alarms\./, notifications: /chrome\.notifications\./, activeTab: /chrome\.commands\.onCommand|executeScript/, contextMenus: /chrome\.contextMenus\.create/ };
  for (const [perm, re] of Object.entries(uses)) assert.match(code, re, perm);
  for (const host of ['boards-api.greenhouse.io', 'api.lever.co', 'api.smartrecruiters.com']) assert.ok(code.includes(host), host);
});
await test('no remote code: no eval/new Function/remote scripts in Wazifati sources; HTML loads only local scripts', () => {
  const own = [];
  const walk = (d) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) { if (f !== 'lib') walk(p); } else own.push(p); } };
  walk(ext);
  for (const p of own.filter((x) => /\.(js|html)$/.test(x))) {
    const s = fs.readFileSync(p, 'utf8');
    assert.ok(!/\beval\(|new Function\(|setTimeout\(\s*['"`]/.test(s), `eval-like in ${p}`);
    if (p.endsWith('.html')) {
      assert.ok(![...s.matchAll(/<script[^>]*src="([^"]+)"/g)].some((m) => /^https?:/.test(m[1])), `remote script in ${p}`);
      assert.ok(!/<script(?![^>]*src=)[^>]*>\s*\S/.test(s), `inline script in ${p}`);
      assert.ok(!/\son[a-z]+="/.test(s), `inline handler in ${p}`);
    }
  }
});
await test('node --check passes for every JS/MJS file', () => {
  const files = [];
  const walk = (d) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (['node_modules', '.git', 'dist', 'test-output'].includes(f)) continue; if (fs.statSync(p).isDirectory()) walk(p); else if (/\.(m?js)$/.test(f)) files.push(p); } };
  walk(root);
  for (const f of files) execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' });
  assert.ok(files.length >= 20, `${files.length} files`);
});
await test('vendored libraries pinned with licenses', () => {
  const v = JSON.parse(fs.readFileSync(path.join(ext, 'lib/VERSIONS.json'), 'utf8'));
  assert.equal(v['pdfjs-dist'], '6.5.438'); assert.equal(v.mammoth, '1.13.1');
  for (const f of [`pdfjs-dist-${v['pdfjs-dist']}-LICENSE.txt`, `mammoth-${v.mammoth}-LICENSE.txt`]) { assert.ok(fs.existsSync(path.join(root, 'licenses', f))); assert.ok(fs.existsSync(path.join(ext, 'licenses', f))); }
});

// ---------------- v1.1: text matching, answer bank, AI rotation, kit, nudge ----------------
{
  const { runV11 } = await import('./unit-v11.mjs');
  await runV11(test, assert, { ext });
}

// ---------------- v2.0: dashboard stats, one-location ranking, migration, rebrand ----------------
{
  const { runV2 } = await import('./unit-v2.mjs');
  await runV2(test, assert, { ext, root });
}

// ---------------- v2.2: gender, strict city, sources, AI key, insights, sending, copy rules ----------------
{
  const { runV22 } = await import('./unit-v22.mjs');
  await runV22(test, assert, { ext, root });
}

// ---------------- copy + Arabic gender fixes: neutral form, plurals, templates, kit, AI style, parser, extract, store copy ----------------
{
  const { runCopy } = await import('./unit-copy.mjs');
  await runCopy(test, assert, { ext, root });
}

// ---------------- v2.2.1: local sources (lab parser tests, ported) + their integration ----------------
{
  const { runLocal } = await import('./unit-local.mjs');
  await runLocal(test, assert);
  const { runV221 } = await import('./unit-v221.mjs');
  await runV221(test, assert, { ext, root });
  const { runOss } = await import('./unit-oss.mjs');
  await runOss(test, assert, { ext, root });
}

// ---------------- v2.2.2: real-page parsers, source states, service-worker rejections, data in step, 3 → 4 upgrade ----------------
{
  const { runV222 } = await import('./unit-v222.mjs');
  await runV222(test, assert, { ext, root });
}

// ---------------- Autofill (browser-backed, but runs standalone without the extension) ----------------
try {
  const { runAutofillTests } = await import('./autofill.test.mjs');
  for (const r of await runAutofillTests()) { results.push(r); console.log(`${r.ok ? 'PASS' : 'FAIL'}  autofill · ${r.name}${r.ok ? '' : '  -> ' + r.detail}`); }
} catch (e) { results.push({ name: 'autofill suite', ok: false, detail: e.message }); console.log('FAIL  autofill suite: ' + e.message); }

const failed = results.filter((r) => !r.ok);
console.log(`\nUNIT: ${results.length - failed.length}/${results.length} passed`);
fs.mkdirSync(path.join(root, 'test-output'), { recursive: true });
fs.writeFileSync(path.join(root, 'test-output', 'unit.json'), JSON.stringify(results, null, 2));
process.exit(failed.length ? 1 : 0);
