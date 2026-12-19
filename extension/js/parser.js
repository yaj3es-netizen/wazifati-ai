// Wazifati – local CV parser (pure functions, no browser APIs; unit-tested in Node).
// Extracts structured profile data from plain CV text in English and Arabic using regex + heuristics.

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

/** Normalise text: presentation forms -> base letters (NFKC), Arabic-Indic digits -> Latin, tidy whitespace. */
export function normalizeText(text) {
  let t = String(text || '').normalize('NFKC');
  t = t.replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d))).replace(/[۰-۹]/g, (d) => String(FA_DIGITS.indexOf(d)));
  t = t.replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\u0640]/g, ''); // zero-width, bidi marks, tatweel
  t = t.replace(/\r\n?/g, '\n').replace(/[\t\f\v\u00A0]+/g, ' ');
  t = t.replace(/[ ]{2,}/g, ' ');
  t = t.replace(/\n{3,}/g, '\n\n');
  return t.trim();
}

/** Normalise Arabic for matching: unify alef/yaa/taa marbuta, strip diacritics. */
export function normalizeArabic(s) {
  return String(s || '')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي');
}

export function hasArabic(s) { return /[\u0600-\u06FF]/.test(String(s || '')); }

const SECTION_PATTERNS = {
  summary: /^(summary|professional summary|profile|objective|career objective|about me|الملخص|ملخص|نبذة( عني| مختصرة)?|الهدف( الوظيفي)?|الملف الشخصي)$/i,
  education: /^(education|academic background|academic qualifications?|qualifications|education and qualifications|التعليم|المؤهلات( العلمية| الأكاديمية)?|المؤهل( العلمي)?|التحصيل العلمي|الدراسة)$/i,
  experience: /^(experience|work experience|professional experience|employment history|work history|internships?|training|experience & internships|الخبرات?( العملية| المهنية)?|الخبرة( العملية)?|الخبرات العملية|التدريب( التعاوني| الميداني)?|السجل المهني)$/i,
  skills: /^(skills|technical skills|core skills|key skills|competencies|core competencies|skills & tools|tools|المهارات( التقنية| الشخصية)?|المهارات والأدوات|الكفاءات|المهارات الفنية)$/i,
  projects: /^(projects|academic projects|graduation project|المشاريع|المشاريع الأكاديمية|مشروع التخرج)$/i,
  certifications: /^(certifications?|certificates|licenses|courses|courses & certifications|الشهادات( المهنية)?|الدورات( التدريبية)?|الرخص)$/i,
  languages: /^(languages|اللغات)$/i,
  personal: /^(personal (information|details|info)|contact|contact information|البيانات الشخصية|المعلومات الشخصية|معلومات التواصل|بيانات التواصل)$/i,
  references: /^(references|المعرفون|المراجع)$/i,
  activities: /^(activities|volunteering|volunteer experience|extracurricular activities|achievements|awards|الأنشطة|العمل التطوعي|الإنجازات|الجوائز)$/i,
};

function headingOf(line) {
  const clean = line.replace(/[:：\-–—|•*#]+$/g, '').replace(/^[•*#\-–—\s]+/, '').trim();
  if (!clean || clean.length > 45) return null;
  for (const [key, re] of Object.entries(SECTION_PATTERNS)) if (re.test(clean)) return key;
  return null;
}

/** Split CV text into sections keyed by heading type. Lines before the first heading go to "header". */
export function splitSections(text) {
  const out = { header: [] };
  let cur = 'header';
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const h = headingOf(line);
    if (h) { cur = h; out[cur] = out[cur] || []; continue; }
    // "Skills: Python, SQL" style inline heading
    const m = line.match(/^([^:：]{3,30})[:：]\s*(.+)$/);
    if (m) {
      const h2 = headingOf(m[1]);
      if (h2 && h2 !== 'personal') { out[h2] = out[h2] || []; out[h2].push(m[2].trim()); continue; }
    }
    (out[cur] = out[cur] || []).push(line);
  }
  return out;
}

export const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

export function extractEmail(text) {
  const m = text.match(EMAIL_RE);
  return m ? m[0].toLowerCase() : '';
}

/** Phone: prefers Saudi/GCC mobiles (+9665…, 05…), falls back to any international number with 8–15 digits. */
export function extractPhone(text) {
  const candidates = text.match(/(?:\+|00)?\d[\d\s().-]{7,18}\d/g) || [];
  const cleaned = [];
  for (const c of candidates) {
    const digits = c.replace(/[^\d+]/g, '').replace(/^00/, '+');
    const bare = digits.replace(/\D/g, '');
    if (bare.length < 8 || bare.length > 15) continue;
    if (/^(19|20)\d{2}(19|20)\d{2}$/.test(bare)) continue; // year ranges like 2019 2023
    if (/^\d{4}[-–]\d{4}$/.test(c.trim())) continue;
    cleaned.push({ raw: c.trim(), digits });
  }
  const score = (d) => (/^\+?9665\d{8}$/.test(d) || /^05\d{8}$/.test(d) ? 3 : /^\+?(971|974|965|973|968)\d{7,9}$/.test(d) ? 2 : d.startsWith('+') ? 1 : 0);
  cleaned.sort((a, b) => score(b.digits) - score(a.digits));
  if (!cleaned.length) return '';
  const best = cleaned[0].digits;
  if (/^05\d{8}$/.test(best)) return '+966' + best.slice(1);
  if (/^9665\d{8}$/.test(best)) return '+' + best;
  return best;
}

/** LinkedIn / GitHub / portfolio links. */
export function extractLinks(text) {
  const links = { linkedin: '', github: '', portfolio: '' };
  const urls = text.match(/(?:https?:\/\/)?(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[^\s,;)]*)?/gi) || [];
  for (let u of urls) {
    if (u.includes('@')) continue;
    const lower = u.toLowerCase();
    const full = /^https?:\/\//.test(u) ? u : 'https://' + u.replace(/^www\./i, 'www.');
    if (!links.linkedin && /linkedin\.com\/(in|pub)\//.test(lower)) links.linkedin = full.replace(/[.)]+$/, '');
    else if (!links.github && /github\.com\/[a-z0-9-]+/i.test(lower)) links.github = full.replace(/[.)]+$/, '');
    else if (!links.portfolio && /^(https?:\/\/|www\.)/i.test(u) && !/linkedin|github|gmail|hotmail|outlook|yahoo|google\.com/.test(lower)) links.portfolio = full.replace(/[.)]+$/, '');
    else if (!links.portfolio && /\.(dev|me|io|design|portfolio|site|page)(\/|$)/i.test(lower) && !/linkedin|github/.test(lower)) links.portfolio = full.replace(/[.)]+$/, '');
  }
  return links;
}

export const CITIES = [
  ['Riyadh', ['riyadh', 'الرياض']], ['Jeddah', ['jeddah', 'jiddah', 'jedda', 'جدة', 'جده']], ['Dammam', ['dammam', 'الدمام']],
  ['Khobar', ['khobar', 'al khobar', 'al-khobar', 'الخبر']], ['Dhahran', ['dhahran', 'الظهران']], ['Makkah', ['makkah', 'mecca', 'مكة', 'مكه']],
  ['Madinah', ['madinah', 'medina', 'المدينة المنورة', 'المدينه']], ['Taif', ['taif', 'الطائف']], ['Abha', ['abha', 'أبها', 'ابها']],
  ['Tabuk', ['tabuk', 'تبوك']], ['Buraidah', ['buraidah', 'buraydah', 'بريدة']], ['Hail', ['hail', 'حائل']], ['Jubail', ['jubail', 'الجبيل']],
  ['Yanbu', ['yanbu', 'ينبع']], ['Najran', ['najran', 'نجران']], ['Jazan', ['jazan', 'jizan', 'جازان', 'جيزان']], ['Al Ahsa', ['al ahsa', 'al-ahsa', 'hofuf', 'الأحساء', 'الاحساء']],
  ['Qassim', ['qassim', 'القصيم']], ['Khamis Mushait', ['khamis mushait', 'خميس مشيط']], ['Qatif', ['qatif', 'القطيف']],
  ['Dubai', ['dubai', 'دبي']], ['Abu Dhabi', ['abu dhabi', 'أبوظبي', 'أبو ظبي', 'ابوظبي']], ['Sharjah', ['sharjah', 'الشارقة']],
  ['Doha', ['doha', 'الدوحة']], ['Kuwait', ['kuwait city', 'الكويت']], ['Manama', ['manama', 'المنامة']], ['Muscat', ['muscat', 'مسقط']],
  ['Cairo', ['cairo', 'القاهرة']],
];

export function extractCity(text) {
  const head = text.split('\n').slice(0, 20).join('\n');
  for (const zone of [head, text]) {
    const lower = zone.toLowerCase();
    let best = null;
    for (const [name, alts] of CITIES) {
      for (const a of alts) {
        const re = hasArabic(a) ? new RegExp(a) : new RegExp(`\\b${a}\\b`, 'i');
        const m = re.exec(hasArabic(a) ? zone : lower);
        if (m && (!best || m.index < best.idx)) best = { name, idx: m.index };
      }
    }
    if (best) return best.name;
  }
  return '';
}

const NAME_STOP = /(curriculum|vitae|resume|résumé|cv\b|السيرة|سيرة ذاتية|الذاتية|page|engineer|developer|analyst|accountant|specialist|student|graduate|مهندس|محاسب|طالب|خريج|محلل|@|https?:|www\.|\d)/i;

export function extractName(text, sections) {
  const lab = text.match(/(?:^|\n)\s*(?:full name|name|الاسم( الكامل)?)\s*[:：]\s*([^\n]{3,60})/i);
  if (lab) return lab[2].trim();
  const lines = (sections?.header?.length ? sections.header : text.split('\n')).slice(0, 8);
  for (const l of lines) {
    const line = l.replace(/[|•·,]+.*$/, '').trim();
    if (!line || NAME_STOP.test(line)) continue;
    const words = line.split(/\s+/);
    if (words.length < 2 || words.length > 5) continue;
    if (/^[A-Za-z\u00C0-\u024F'.-]+(\s+[A-Za-z\u00C0-\u024F'.-]+){1,4}$/.test(line) || /^[\u0600-\u06FF]+(\s+[\u0600-\u06FF]+){1,4}$/.test(line)) {
      // Title-case latin names look nicer
      return /[a-z]/.test(line) || hasArabic(line) ? line : line.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
    }
  }
  return '';
}

export function splitName(full) {
  const parts = String(full || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return { firstName: '', lastName: '' };
  if (parts.length === 1) return { firstName: parts[0], lastName: '' };
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') };
}

export function extractGpa(text) {
  const t = text.replace(/،/g, ',');
  const pats = [
    /(?:gpa|cgpa|grade point average|المعدل( التراكمي)?|معدل تراكمي)\s*[:：]?\s*(\d(?:\.\d{1,2})?)\s*(?:\/|out of|من)\s*(\d(?:\.\d{1,2})?)/i,
    /(?:gpa|cgpa|المعدل( التراكمي)?)\s*[:：]?\s*(\d(?:\.\d{1,2})?)/i,
  ];
  for (const re of pats) {
    const m = t.match(re);
    if (m) {
      const nums = m.slice(1).filter((x) => x && /^\d/.test(x));
      if (nums.length >= 2) return `${nums[0]}/${nums[1]}`;
      if (nums.length === 1) return nums[0];
    }
  }
  const bare = t.match(/\b([0-4]\.\d{1,2})\s*\/\s*(4(?:\.0{1,2})?|5(?:\.0{1,2})?)\b/);
  return bare ? `${bare[1]}/${bare[2]}` : '';
}

export function extractGraduationYear(eduLines, text) {
  const src = (eduLines && eduLines.length ? eduLines.join(' ') : text);
  const exp = src.match(/(?:expected|متوقع|graduation|التخرج|تخرج)[^\d]{0,20}((?:19|20)\d{2})/i);
  if (exp) return exp[1];
  const years = (src.match(/\b(19[89]\d|20[0-3]\d)\b/g) || []).map(Number).filter((y) => y <= 2035);
  return years.length ? String(Math.max(...years)) : '';
}

const DEGREE_RE = /(bachelor|b\.?\s?sc|b\.?\s?eng|b\.?a\.?\b|bs\b|master|m\.?\s?sc|mba|phd|doctorate|diploma|associate degree|high school|بكالوريوس|ماجستير|دكتوراه|دبلوم|ثانوية|الثانوية العامة)/i;

// Parts of an education line: "Degree, University, City" / "Degree | University" / "Degree – University".
// A hyphen inside a name ("Umm Al-Qura", "Al-Imam") is not a separator; only a spaced dash is.
const EDU_SPLIT = /\s*[,،|]\s*|\s+[–—-]\s+/;
const UNI_RE = /(university|college|institute|academy|polytechnic|جامعة|كلية|معهد|أكاديمية|اكاديمية)/i;

/** The degree itself ("Bachelor of Science in Computer Science"), without the university, city or years. */
export function extractDegree(text) {
  const line = text.split('\n').find((l) => DEGREE_RE.test(l));
  if (!line) return '';
  const part = line.split(EDU_SPLIT).find((x) => DEGREE_RE.test(x)) || line;
  return part.replace(/\(?\b(19|20)\d{2}\b.*$/, '').replace(/[\s(:：-]+$/, '').trim().slice(0, 160);
}

/** The university or college named in the education section ("Umm Al-Qura University", "جامعة أم القرى"). */
export function extractUniversity(eduLines, text = '') {
  const lines = (eduLines && eduLines.length ? eduLines : String(text).split('\n'));
  for (const l of lines) {
    if (!UNI_RE.test(l)) continue;
    const part = l.split(EDU_SPLIT).find((x) => UNI_RE.test(x));
    if (part) return part.replace(/\(?\b(19|20)\d{2}\b.*$/, '').trim().slice(0, 120);
  }
  return '';
}

export function extractNationality(text) {
  const m = text.match(/(?:nationality|الجنسية)\s*[:：]\s*([^\n,|]{2,30})/i);
  return m ? m[1].trim() : '';
}

// Languages are listed under Languages, not as skills; level words are not job titles on their own.
const LANGUAGE_RE = /^(arabic|english|french|german|spanish|urdu|hindi|turkish|chinese|languages?|العربية|الإنجليزية|الانجليزية|الفرنسية|اللغة العربية|اللغة الإنجليزية|اللغة الانجليزية|اللغات)(\s*\(.*\))?$/i;
const LEVEL_ONLY_TITLE = /^(intern|internship|trainee|technician|apprentice|co-?op|fresh graduate|graduate|متدرب|متدربة|فني|فنية|تدريب تعاوني|حديث تخرج|حديثة تخرج|خريج|خريجة)$/i;
export const isLanguageSkill = (s) => LANGUAGE_RE.test(String(s || '').trim());

function splitList(lines) {
  const items = [];
  for (const l of lines) {
    for (const part of l.split(/[,،;|•·▪●◦✓]|\s-\s|\s{2,}/)) {
      const p = part.replace(/^[\-–*\s]+|[\s.]+$/g, '').trim();
      // "الجنسية: سعودي" / "Nationality: Saudi" is a profile line that ran into the list, not a skill
      if (p && p.length <= 40 && p.split(/\s+/).length <= 5 && !/[:：]/.test(p)) items.push(p);
    }
  }
  return items;
}

/** Gather known skill names from the dictionary that appear in text. */
export function dictionarySkills(text, dict) {
  if (!dict) return [];
  const all = new Set();
  for (const f of dict.families || []) for (const s of f.skills) all.add(s);
  const found = [];
  const norm = normalizeArabic(text.toLowerCase());
  for (const s of all) {
    const k = normalizeArabic(s.toLowerCase());
    const esc = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = hasArabic(k) ? new RegExp(esc) : new RegExp(`(^|[^a-z0-9+#])${esc}($|[^a-z0-9+#])`, 'i');
    if (re.test(norm)) found.push(s);
  }
  return found;
}

/** Find job titles from the dictionary mentioned in text (EN + AR). Returns [{title, familyId}]. */
export function dictionaryTitles(text, dict) {
  if (!dict) return [];
  const norm = normalizeArabic(text.toLowerCase());
  const out = [];
  for (const f of dict.families || []) {
    for (const title of [...f.en, ...f.ar]) {
      const k = normalizeArabic(title.toLowerCase());
      if (k.length < 4) continue;
      const esc = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = hasArabic(k) ? new RegExp(`(^|[^\\u0600-\\u06FF])${esc}($|[^\\u0600-\\u06FF])`) : new RegExp(`\\b${esc}\\b`, 'i');
      if (re.test(norm)) out.push({ title, familyId: f.id, k });
    }
  }
  // longest match wins: "IT Support Technician" is not also a generic "Technician"
  return out.filter((x) => !out.some((y) => y !== x && y.k.length > x.k.length && y.k.includes(x.k))).map(({ k, ...rest }) => rest);
}

function uniqCI(arr) {
  const seen = new Set();
  return arr.filter((x) => { const k = normalizeArabic(String(x).toLowerCase()); if (!k || seen.has(k)) return false; seen.add(k); return true; });
}

/**
 * Parse CV text into a profile object.
 * @param {string} rawText
 * @param {object} [dict] keywords dictionary (data/keywords.json) for skill/title detection
 */
export function parseCvText(rawText, dict) {
  const text = normalizeText(rawText);
  const sections = splitSections(text);
  const name = extractName(text, sections);
  const { firstName, lastName } = splitName(name);
  const edu = sections.education || [];
  const exp = sections.experience || [];
  const sectionSkills = splitList(sections.skills || []);
  const dictSk = dictionarySkills(text, dict);
  const skills = uniqCI([...sectionSkills, ...dictSk]).filter((x) => !isLanguageSkill(x)).slice(0, 60);
  const titles = uniqCI(dictionaryTitles([...(sections.header || []).slice(0, 6), ...exp, ...(sections.summary || [])].join('\n'), dict).map((x) => x.title))
    .filter((x) => !LEVEL_ONLY_TITLE.test(String(x).trim()));
  return {
    name, firstName, lastName,
    email: extractEmail(text),
    phone: extractPhone(text),
    city: extractCity(text),
    nationality: extractNationality(text),
    degree: extractDegree(edu.length ? edu.join('\n') : text),
    university: extractUniversity(edu, text),
    education: edu.slice(0, 8),
    graduationYear: extractGraduationYear(edu, text),
    gpa: extractGpa(text),
    skills,
    experience: exp.slice(0, 15),
    titles,
    summary: (sections.summary || []).join(' ').slice(0, 600),
    certifications: (sections.certifications || []).slice(0, 10),
    languages: splitList(sections.languages || []).slice(0, 8),
    links: extractLinks(text),
    lang: hasArabic(text) && (text.match(/[\u0600-\u06FF]/g) || []).length > (text.match(/[A-Za-z]/g) || []).length ? 'ar' : 'en',
  };
}
