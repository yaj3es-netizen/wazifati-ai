// Wazifati AI – per-job insights, all local: keyword gap (job description vs CV), interview prep questions, salary hints,
// duplicate-application warnings, and the "save this page" job extractor. Pure helpers (the extractor runs in the page).
import { norm } from './keywords.js';
import { renderGendered } from './gender.js';
import { normalizeUrl } from './tracker.js';

// Skills and tools employers in KSA/GCC list often (plus every family's skills from the dictionary at runtime).
const EXTRA_SKILLS = ['SQL', 'Python', 'R', 'Excel', 'Power BI', 'Tableau', 'Looker', 'Qlik', 'SAS', 'SPSS', 'Statistics', 'Machine Learning', 'Deep Learning', 'NLP', 'Data Visualization', 'ETL', 'Data Warehouse', 'Snowflake', 'BigQuery', 'Databricks', 'Spark', 'Hadoop', 'Airflow', 'dbt', 'Azure', 'AWS', 'GCP', 'Docker', 'Kubernetes', 'Linux', 'Git', 'JavaScript', 'TypeScript', 'React', 'Angular', 'Vue', 'Node.js', 'Java', 'C#', '.NET', 'PHP', 'Laravel', 'Django', 'Flask', 'REST', 'API', 'Microservices', 'Agile', 'Scrum', 'Jira', 'SAP', 'Oracle', 'ERP', 'CRM', 'Salesforce', 'Dynamics 365', 'Networking', 'CCNA', 'Cybersecurity', 'ITIL', 'Active Directory', 'Office 365', 'Project Management', 'PMP', 'Communication', 'Arabic', 'English', 'Customer Service', 'Sales', 'Negotiation', 'Reporting', 'Forecasting', 'Budgeting', 'IFRS', 'SOCPA', 'VAT', 'ZATCA', 'AutoCAD', 'Revit', 'Primavera', 'HSE', 'Six Sigma', 'Figma', 'Photoshop', 'Illustrator', 'SEO', 'Google Analytics', 'Content Marketing', 'Social Media'];

function containsSkill(hay, skill) {
  const t = norm(skill);
  if (!t) return false;
  if (/^[a-z0-9 .+#&]+$/.test(t)) return new RegExp(`(^|[^a-z0-9+#])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9+#])`).test(hay);
  return hay.includes(t);
}

/** Skills named in a job text, split into the ones on the CV and the ones missing. */
export function keywordGap(jobText, profile = {}, dict = null) {
  const hay = norm(jobText);
  if (!hay || hay.length < 40) return { have: [], missing: [], scanned: false };
  const pool = new Map();
  const add = (s) => { const k = norm(s); if (k && k.length > 1 && !pool.has(k)) pool.set(k, s); };
  EXTRA_SKILLS.forEach(add);
  (dict?.families || []).forEach((f) => (f.skills || []).forEach(add));
  const cv = norm([...(profile.skills || []), ...(profile.experience || []), profile.summary || '', profile.degree || '', ...(profile.titles || [])].join(' · '));
  const have = [], missing = [];
  for (const [k, label] of pool) {
    if (!containsSkill(hay, k)) continue;
    // short ambiguous tokens only count when written as a standalone skill ("R", "API")
    if (k.length <= 2 && !new RegExp(`[\\s,(/]${label}[\\s,)/.]`).test(` ${jobText} `)) continue;
    (containsSkill(cv, k) ? have : missing).push(label);
  }
  return { have: have.slice(0, 16), missing: missing.slice(0, 12), scanned: true };
}

const PREP = {
  en: {
    common: ['Tell us about yourself in two minutes.', 'Why do you want to join {company}?', 'Why are you a good fit for the {role} role?', 'Describe a problem you solved and how.', 'Where do you see yourself in three years?'],
    data: ['Walk us through a dashboard or analysis you built. What decision did it change?', 'How do you check that your data is correct before you share it?', 'Write or explain a SQL query that finds the top 5 customers by revenue.'],
    tech: ['Explain a project you built from start to finish. What would you do differently?', 'How do you debug an issue you cannot reproduce?', 'How do you keep code readable for your team?'],
    it: ['A user cannot connect to the network. What are your first five checks?', 'How do you prioritise several urgent tickets at once?'],
    finance: ['How do you reconcile accounts at month end?', 'What do you know about VAT and ZATCA e-invoicing?'],
    sales: ['Sell us a product you know well in one minute.', 'How do you handle a customer who says the price is too high?'],
    hr: ['How would you handle a conflict between two team members?', 'How do you keep candidate data confidential?'],
    engineering: ['Describe a site or design issue you solved. What standards did you follow?', 'How do you make sure safety rules are followed on site?'],
    skill: 'Tell us about your experience with {skill}.',
    gap: 'The role mentions {skill}. How would you get up to speed?',
  },
  ar: {
    common: ['{g:عرّفنا بنفسك|عرّفينا بنفسك|نبذة عنك} في دقيقتين.', '{g:لماذا ترغب|لماذا ترغبين|ما سبب رغبتك} في الانضمام إلى {company}؟', 'ما الذي يجعلك {g:مناسبًا|مناسبةً|الأنسب} لوظيفة {role}؟', '{g:صف مشكلة واجهتها وكيف حللتها|صفي مشكلة واجهتِها وكيف حللتِها|ما مشكلة واجهتها، وكيف كان حلها}؟', '{g:أين ترى نفسك بعد ثلاث سنوات|أين تَرَين نفسك بعد ثلاث سنوات|ما خطتك للسنوات الثلاث القادمة}؟'],
    data: ['{g:اشرح لوحة بيانات أو تحليلًا بنيته|اشرحي لوحة بيانات أو تحليلًا بنيتِه|ما لوحة البيانات أو التحليل الذي بنيته}، وما القرار الذي غيّره؟', '{g:كيف تتأكد|كيف تتأكدين|ما طريقتك في التأكد} من صحة البيانات قبل مشاركتها؟', '{g:اكتب أو اشرح|اكتبي أو اشرحي|كتابة أو شرح} استعلام SQL يعرض أعلى 5 عملاء حسب الإيرادات.'],
    tech: ['{g:اشرح مشروعًا بنيته من البداية للنهاية. ماذا ستغيّر لو أعدته|اشرحي مشروعًا بنيتِه من البداية للنهاية. ماذا ستغيّرين لو أعدتِه|ما مشروع بنيته من البداية للنهاية، وما الذي يمكن تحسينه لو أعدته}؟', '{g:كيف تتعامل|كيف تتعاملين|ما طريقتك في التعامل} مع خطأ لا يمكن تكراره؟', '{g:كيف تحافظ|كيف تحافظين|ما طريقتك في الحفاظ} على وضوح الكود لفريقك؟'],
    it: ['مستخدم لا يستطيع الاتصال بالشبكة. ما أول خمس خطوات {g:ستتحقق|ستتحققين|للتحقق} منها؟', '{g:كيف ترتب|كيف ترتبين|ما طريقتك في ترتيب} عدة طلبات عاجلة في وقت واحد؟'],
    finance: ['{g:كيف تطابق|كيف تطابقين|ما طريقتك في مطابقة} الحسابات في نهاية الشهر؟', 'ما معرفتك بضريبة القيمة المضافة والفوترة الإلكترونية من زاتكا؟'],
    sales: ['{g:بِع لنا منتجًا تعرفه جيدًا في دقيقة|بيعي لنا منتجًا تعرفينه جيدًا في دقيقة|عرض بيع في دقيقة لمنتج مألوف لك}.', '{g:كيف تتعامل|كيف تتعاملين|ما طريقتك في التعامل} مع عميل يرى السعر مرتفعًا؟'],
    hr: ['{g:كيف ستتعامل|كيف ستتعاملين|ما طريقتك في التعامل} مع خلاف بين زميلين؟', '{g:كيف تحافظ|كيف تحافظين|ما طريقتك في الحفاظ} على سرية بيانات المرشحين؟'],
    engineering: ['{g:صف مشكلة في موقع أو تصميم حللتها. ما المعايير التي اتبعتها|صفي مشكلة في موقع أو تصميم حللتِها. ما المعايير التي اتبعتِها|ما مشكلة في موقع أو تصميم حللتها، وما المعايير المتبعة في حلها}؟', '{g:كيف تضمن|كيف تضمنين|ما طريقتك في ضمان} تطبيق قواعد السلامة في الموقع؟'],
    skill: 'ما خبرتك في {skill}؟',
    gap: 'تذكر الوظيفة {skill}. {g:كيف ستتعلمها|كيف ستتعلمينها|ما خطتك لتعلّمها} بسرعة؟',
  },
};
const CATEGORY = [
  [/data|analyst|analytics|bi\b|business intelligence|scientist|بيانات|ذكاء أعمال|تحليل/i, 'data'],
  [/developer|engineer.*software|software|programmer|frontend|backend|full.?stack|mobile|devops|مطور|مبرمج|برمجيات/i, 'tech'],
  [/it support|service desk|help ?desk|technician|network|system admin|دعم فني|شبكات|تقنية معلومات/i, 'it'],
  [/account|finance|audit|payable|receivable|محاسب|مالي|مراجع/i, 'finance'],
  [/sales|business development|account manager|مبيعات|تطوير أعمال/i, 'sales'],
  [/\bhr\b|human resources|recruit|talent|موارد بشرية|توظيف/i, 'hr'],
  [/civil|mechanical|electrical|site|construction|hse|safety|مدني|ميكانيك|كهرباء|سلامة/i, 'engineering'],
];

/** Likely interview questions for one job (role category + company + skills from the gap). */
export function interviewQuestions(job = {}, profile = {}, { lang = 'en', gap = { have: [], missing: [] }, gender = '' } = {}) {
  const P = PREP[lang === 'ar' ? 'ar' : 'en'];
  const role = String(job.title || '').trim();
  const fill = (s) => renderGendered((role ? s : s.replace('لوظيفة {role}', 'لهذه الوظيفة').replace('the {role} role', 'this role')).replace('{company}', job.company || (lang === 'ar' ? 'الشركة' : 'the company')).replace('{role}', role), gender);
  const cat = (CATEGORY.find(([re]) => re.test(job.title || '')) || [])[1];
  const out = [...P.common.slice(0, 3).map(fill)];
  if (cat) out.push(...P[cat].map(fill));
  (gap.have || []).slice(0, 2).forEach((s) => out.push(fill(P.skill.replace('{skill}', s))));
  (gap.missing || []).slice(0, 2).forEach((s) => out.push(fill(P.gap.replace('{skill}', s))));
  out.push(...P.common.slice(3).map(fill));
  return [...new Set(out)].slice(0, 10);
}

/** Salary mentioned in a posting ("SAR 8,000 – 10,000", "8000-10000 ريال", "USD 60k–80k / year"). */
export function salaryHint(job = {}) {
  if (job.salary && String(job.salary).trim()) return String(job.salary).replace(/\s+/g, ' ').trim();
  const text = `${job.snippet || ''} ${job.description || ''}`;
  const m = text.match(/(?:SAR|SR|ر\.?س|ريال|USD|\$|AED|درهم)\s?\d[\d,.]*\s?(?:k|K|ألف)?(?:\s?(?:-|–|to|إلى|الى)\s?\d[\d,.]*\s?(?:k|K|ألف)?)?(?:\s?(?:\/|per|في|شهريًا|شهريا|monthly|month|year|annually|سنويًا))?(?:\s?(?:month|year|الشهر|السنة))?/i)
    || text.match(/\d[\d,.]*\s?(?:-|–|to|إلى)\s?\d[\d,.]*\s?(?:SAR|ريال|AED|USD)(?:\s?(?:\/|per)\s?(?:month|year))?/i);
  return m ? m[0].trim() : '';
}

const normT = (s) => norm(s).replace(/\b(sr|senior|jr|junior|i|ii|iii|iv)\b/g, '').replace(/\s+/g, ' ').trim();
const normC = (s) => norm(s).replace(/\b(inc|llc|ltd|co|company|group|sa|ksa|saudi arabia|limited)\b/g, '').replace(/\s+/g, ' ').trim();
/**
 * An earlier application to the same job (same URL) or the same role at the same company.
 * Returns the tracker entry or null. Entries only saved (not applied) count when `includeSaved`.
 */
export function findDuplicate(tracker = [], job = {}, { includeSaved = false } = {}) {
  const u = normalizeUrl(job.url || '');
  const t = normT(job.title), c = normC(job.company);
  return tracker.find((x) => {
    if (!includeSaved && x.status === 'saved') return false;
    if (u && normalizeUrl(x.url || '') === u) return true;
    return t && c && normT(x.title) === t && normC(x.company) === c;
  }) || null;
}

/**
 * Runs inside a web page (chrome.scripting): reads a job posting from schema.org JobPosting JSON-LD, falling back to
 * Open Graph / title. Self-contained on purpose. Returns {title, company, location, date, salary, description, url} or null.
 */
export function extractJobFromPage() {
  const txt = (s) => String(s || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  const find = (node) => {
    if (!node || typeof node !== 'object') return null;
    if (Array.isArray(node)) { for (const n of node) { const r = find(n); if (r) return r; } return null; }
    const type = [].concat(node['@type'] || []);
    if (type.includes('JobPosting')) return node;
    return find(node['@graph']) || null;
  };
  let jp = null;
  for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
    try { jp = find(JSON.parse(s.textContent)); } catch (_) { jp = null; }
    if (jp) break;
  }
  const meta = (p) => document.querySelector(`meta[property="${p}"],meta[name="${p}"]`)?.content || '';
  if (jp) {
    const loc = [].concat(jp.jobLocation || []).map((l) => { const a = l.address || {}; return [a.addressLocality, a.addressRegion, a.addressCountry?.name || a.addressCountry].filter(Boolean).join(', '); }).filter(Boolean).join('; ');
    const bs = jp.baseSalary?.value || {};
    const salary = jp.baseSalary ? `${jp.baseSalary.currency || ''} ${bs.minValue ?? bs.value ?? ''}${bs.maxValue ? `–${bs.maxValue}` : ''}${bs.unitText ? ` / ${String(bs.unitText).toLowerCase()}` : ''}`.trim() : '';
    return { title: txt(jp.title), company: txt(jp.hiringOrganization?.name || ''), location: loc || (jp.jobLocationType === 'TELECOMMUTE' ? 'Remote' : ''), date: jp.datePosted || '', salary, description: txt(jp.description).slice(0, 4000), url: location.href, remote: jp.jobLocationType === 'TELECOMMUTE', structured: true };
  }
  const title = meta('og:title') || document.title || '';
  const looksLikeJob = /job|career|vacanc|position|opening|وظيف|فرص|توظيف/i.test(`${location.href} ${title}`);
  if (!looksLikeJob) return null;
  const main = document.querySelector('main, article, [role=main]') || document.body;
  return { title: txt(title).split(/\s[|–-]\s/)[0].slice(0, 140), company: meta('og:site_name') || '', location: '', date: '', salary: '', description: txt(main.innerText || '').slice(0, 4000), url: location.href, structured: false };
}
