// Wazifati AI – keyword broadening from the bilingual dictionary (pure; unit-tested in Node).
import { normalizeArabic, hasArabic } from './parser.js';

export const norm = (s) => normalizeArabic(String(s || '').toLowerCase()).replace(/[^\p{L}\p{N}+#.& ]+/gu, ' ').replace(/\s+/g, ' ').trim();

// Degree / major hints -> families
const MAJOR_HINTS = [
  [/computer science|software|information technology|\bit\b|علوم الحاسب|حاسب آلي|حاسب الي|هندسة البرمجيات|تقنية المعلومات|نظم المعلومات|information systems/i, ['software_engineer', 'data_analyst', 'it_support']],
  [/data science|statistics|إحصاء|علم البيانات|الذكاء الاصطناعي|artificial intelligence/i, ['data_analyst', 'data_scientist']],
  [/cyber|أمن سيبراني|الأمن السيبراني|أمن المعلومات/i, ['cybersecurity']],
  [/accounting|محاسبة/i, ['accountant', 'auditor']],
  [/finance|مالية|تمويل|economics|اقتصاد/i, ['financial_analyst', 'banking', 'accountant']],
  [/business administration|إدارة الأعمال|management|إدارة/i, ['business_analyst', 'operations', 'admin_assistant']],
  [/marketing|تسويق/i, ['marketing', 'digital_marketing']],
  [/human resources|موارد بشرية|الموارد البشرية/i, ['hr', 'recruiter']],
  [/civil engineering|هندسة مدنية|الهندسة المدنية/i, ['civil_engineer']],
  [/mechanical engineering|هندسة ميكانيكية|الهندسة الميكانيكية/i, ['mechanical_engineer']],
  [/electrical engineering|هندسة كهربائية|الهندسة الكهربائية/i, ['electrical_engineer']],
  [/chemical engineering|هندسة كيميائية/i, ['chemical_engineer']],
  [/industrial engineering|هندسة صناعية/i, ['industrial_engineer']],
  [/petroleum|هندسة البترول/i, ['petroleum_engineer']],
  [/architecture|عمارة|معماري/i, ['architect']],
  [/nursing|تمريض/i, ['nurse']],
  [/pharmacy|صيدلة/i, ['pharmacist']],
  [/medicine|mbbs|طب بشري|الطب/i, ['doctor']],
  [/law|قانون|الشريعة والقانون|الأنظمة/i, ['legal']],
  [/supply chain|logistics|سلاسل الإمداد|لوجستي/i, ['supply_chain', 'logistics']],
  [/graphic design|تصميم جرافيك|التصميم الجرافيكي|design|تصميم/i, ['graphic_design', 'ui_ux']],
  [/english|translation|لغة إنجليزية|ترجمة|اللغات/i, ['translation', 'teacher']],
  [/education|تربية|تعليم/i, ['teacher', 'training']],
];

export function findFamilyForTerm(term, dict) {
  const n = norm(term);
  if (!n) return null;
  for (const f of dict.families) if ([...f.en, ...f.ar].some((t) => norm(t) === n)) return f;
  for (const f of dict.families) if ([...f.en, ...f.ar].some((t) => { const k = norm(t); return k.length > 4 && (n.includes(k) || k.includes(n)); })) return f;
  return null;
}

/** Score families against a parsed profile. Returns [{family, score}] sorted desc. */
export function scoreFamilies(profile, dict) {
  const titles = (profile.titles || []).map(norm);
  const skills = new Set((profile.skills || []).map(norm));
  const majorText = [profile.degree, ...(profile.education || []), profile.summary].filter(Boolean).join(' ');
  const scores = new Map();
  const add = (id, v) => scores.set(id, (scores.get(id) || 0) + v);
  for (const f of dict.families) {
    const ft = [...f.en, ...f.ar].map(norm);
    for (const t of titles) if (ft.includes(t)) add(f.id, /intern|assistant|متدرب|مساعد|معيد/.test(t) ? 2 : 6);
    for (const s of f.skills) if (skills.has(norm(s))) add(f.id, 1);
  }
  for (const [re, ids] of MAJOR_HINTS) if (re.test(majorText)) ids.forEach((id, i) => add(id, 4 - i));
  // graduate family is generic; never let it dominate
  if (scores.has('management_trainee')) scores.set('management_trainee', Math.min(scores.get('management_trainee'), 2));
  return [...scores.entries()].map(([id, score]) => ({ family: dict.families.find((f) => f.id === id), score }))
    .filter((x) => x.family && x.score > 0).sort((a, b) => b.score - a.score);
}

export function isFreshGraduate(profile, now = new Date()) {
  const y = parseInt(profile.graduationYear, 10);
  return !!y && y >= now.getFullYear() - 2;
}

/**
 * Suggest broadened search keywords for a profile.
 * @returns {{keywords: Array<{term:string, lang:'en'|'ar', source:string, familyId?:string}>, families: string[]}}
 */
export function expandKeywords(profile, dict, { maxFamilies = 3, perFamilyEn = 4, perFamilyAr = 3, now = new Date() } = {}) {
  const out = [];
  const seen = new Set();
  const push = (term, source, familyId) => {
    const k = norm(term);
    if (!k || seen.has(k)) return;
    seen.add(k);
    out.push({ term, lang: hasArabic(term) ? 'ar' : 'en', source, familyId });
  };
  (profile.titles || []).filter((t) => !/intern|متدرب|تدريب|حديث تخرج|teaching assistant/i.test(t)).slice(0, 3).forEach((t) => push(t, 'cv', findFamilyForTerm(t, dict)?.id));
  const fams = scoreFamilies(profile, dict).filter((x) => x.family.id !== 'management_trainee').slice(0, maxFamilies);
  for (const { family } of fams) {
    family.en.slice(0, perFamilyEn).forEach((t) => push(t, 'dictionary', family.id));
    family.ar.slice(0, perFamilyAr).forEach((t) => push(t, 'dictionary', family.id));
  }
  if (isFreshGraduate(profile, now)) {
    ['Graduate Trainee', 'Fresh Graduate', 'حديث تخرج', 'برنامج تطوير الخريجين'].forEach((t) => push(t, 'graduate', 'management_trainee'));
  }
  return { keywords: out, families: fams.map((x) => x.family.id) };
}

/** Synonyms for a single term the user typed (EN<->AR). */
export function synonymsFor(term, dict, limit = 8) {
  const f = findFamilyForTerm(term, dict);
  if (!f) return [];
  const n = norm(term);
  return [...f.en, ...f.ar].filter((t) => norm(t) !== n).slice(0, limit);
}

/** English equivalent of an Arabic keyword (first English title of its family), or the term itself. */
export function toEnglish(term, dict) {
  if (!hasArabic(term)) return term;
  const f = findFamilyForTerm(term, dict);
  return f ? f.en[0] : term;
}

/** Related skills for a set of family ids (for match scoring hints). */
export function familySkills(ids, dict) {
  const s = new Set();
  for (const id of ids) dict.families.find((f) => f.id === id)?.skills.forEach((x) => s.add(x));
  return [...s];
}

/** Parse a JSON array/CSV-ish AI response into clean keyword strings. */
export function parseAiKeywords(text) {
  if (!text) return [];
  let arr = [];
  const m = String(text).match(/\[[\s\S]*\]/);
  if (m) { try { arr = JSON.parse(m[0]); } catch (_) { arr = []; } }
  if (!arr.length) arr = String(text).split(/[\n,،;]+/);
  return [...new Set(arr.map((x) => String(x).replace(/^[\s\-*\d.)"']+|["'\s]+$/g, '').trim()).filter((x) => x && x.length <= 60))].slice(0, 20);
}
