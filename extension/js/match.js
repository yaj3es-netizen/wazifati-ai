// Wazifati AI – job filtering and match scoring (pure; unit-tested in Node).
import { norm } from './keywords.js';
import { CITIES } from './parser.js';

const SAUDI_TERMS = ['saudi', 'ksa', 'السعودية', 'المملكة العربية السعودية', ...CITIES.slice(0, 20).flatMap(([, alts]) => alts)];
const COUNTRY_TERMS = {
  sa: SAUDI_TERMS,
  ae: ['united arab emirates', 'uae', 'dubai', 'abu dhabi', 'sharjah', 'الإمارات', 'دبي', 'أبوظبي'],
  qa: ['qatar', 'doha', 'قطر', 'الدوحة'],
  kw: ['kuwait', 'الكويت'],
  bh: ['bahrain', 'manama', 'البحرين', 'المنامة'],
  om: ['oman', 'muscat', 'عمان', 'مسقط'],
};

function containsTerm(hay, term) {
  const t = norm(term);
  if (!t) return false;
  if (/^[a-z0-9 .+#&]+$/.test(t)) return new RegExp(`(^|[^a-z0-9])${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z0-9])`).test(hay);
  return hay.includes(t);
}

/** Does a job location match one of the chosen locations? Empty selection = everything matches. */
export function locationMatches(job, locations) {
  if (!locations || !locations.length) return true;
  const hay = norm(`${job.location || ''} ${job.country || ''} ${job.remote ? 'remote' : ''}`);
  for (const loc of locations) {
    if (loc.id === 'remote') { if ((job.remote || /remote|anywhere|عن بعد/.test(hay)) && remoteFitsGcc(job)) return true; continue; }
    const isCountry = loc.id === 'saudi' || loc.kind === 'country';
    const terms = isCountry ? (COUNTRY_TERMS[loc.cc] || [loc.en, loc.ar]) : [loc.en, loc.ar, ...(loc.aliases || [])];
    if (terms.some((x) => containsTerm(hay, x))) return true;
    if (loc.cc && job.country && norm(job.country) === loc.cc) {
      // country-level match only if the chosen location is the country itself
      if (isCountry) return true;
      if (containsTerm(hay, loc.en)) return true;
    }
  }
  return false;
}

export function countryTermsMatch(job, cc) {
  const hay = norm(`${job.location || ''} ${job.country || ''}`);
  return (COUNTRY_TERMS[cc] || []).some((t) => containsTerm(hay, t));
}

const SHORT_ROLE = new Set(['it', 'bi', 'ai', 'hr', 'qa', 'ui', 'ux', 'ml', 'pr']);

/** Which of the keywords match the job title (and optionally description snippet)? */
export function keywordHits(job, keywords) {
  const title = norm(job.title);
  const body = norm(job.snippet || '');
  const hits = [];
  for (const k of keywords) {
    const term = typeof k === 'string' ? k : k.term;
    if (containsTerm(title, term)) hits.push({ term, where: 'title' });
    else {
      // multi-word keyword: all significant words appear in the title
      // short role words count ("IT Support Specialist" must not match "Customer Support Specialist")
      const words = norm(term).split(' ').filter((w) => (w.length > 2 || SHORT_ROLE.has(w)) && !['and', 'the', 'junior', 'senior'].includes(w));
      if (words.length > 1 && words.every((w) => (w.length > 2 ? title.includes(w) : containsTerm(title, w)))) hits.push({ term, where: 'title' });
      else if (body && containsTerm(body, term)) hits.push({ term, where: 'body' });
    }
  }
  return hits;
}

/**
 * Match score 0–100 vs the user's keywords & CV skills.
 * 55 pts title/keyword relevance, 30 pts skills overlap, 15 pts location fit.
 */
export function matchScore(job, { keywords = [], skills = [], locations = [] } = {}) {
  const hits = keywordHits(job, keywords);
  const titleHits = hits.filter((h) => h.where === 'title').length;
  const bodyHits = hits.length - titleHits;
  let kwPts = titleHits ? Math.min(55, 40 + titleHits * 5) : bodyHits ? Math.min(25, 10 + bodyHits * 5) : 0;
  const hay = norm(`${job.title} ${job.snippet || ''} ${job.department || ''}`);
  const matchedSkills = skills.filter((s) => s && s.length > 1 && containsTerm(hay, s));
  const skillPts = Math.min(30, matchedSkills.length * 8);
  const nonRemote = locations.filter((l) => l.id !== 'remote');
  const locPts = !locations.length ? 8 : nonRemote.length && locationMatches(job, nonRemote) ? 15 : locationMatches(job, locations) ? 7 : 0;
  const seniorPenalty = /\b(senior|sr\.?|lead|principal|staff|head of|director|manager|vp)\b|مدير|رئيس/i.test(job.title || '') ? 10 : 0;
  const score = Math.max(0, Math.min(100, Math.round(kwPts + skillPts + locPts - seniorPenalty)));
  return { score, keywordHits: hits.map((h) => h.term), skills: matchedSkills, senior: seniorPenalty > 0 };
}

/** Filter + score + sort a job list. A job must hit at least one keyword unless keywords are empty. */
export function filterAndRank(jobs, opts = {}) {
  const { keywords = [], locations = [], minScore = 0 } = opts;
  const out = [];
  const seen = new Set();
  for (const job of jobs) {
    if (!job || !job.url || seen.has(job.url)) continue;
    seen.add(job.url);
    if (!locationMatches(job, locations)) continue;
    const m = matchScore(job, opts);
    if (keywords.length && !m.keywordHits.length) continue;
    if (m.score < minScore) continue;
    out.push({ ...job, match: m });
  }
  return out.sort((a, b) => b.match.score - a.match.score || String(b.date || '').localeCompare(String(a.date || '')));
}

// Regions/countries a GCC-based candidate cannot work from. "Remote - US: Select locations", "Remote (Canada)", "EU only"…
const FOREIGN_ONLY = /\b(us|usa|u\.s\.a?\.?|us only|us-based|united states|canada|uk|u\.k\.|united kingdom|ireland|eu|europe|european union|germany|france|spain|portugal|italy|netherlands|poland|romania|india|pakistan|brazil|mexico|argentina|colombia|latam|americas|north america|south america|apac|asia pacific|australia|new zealand|japan|korea|singapore|philippines|indonesia|china|africa|nigeria|kenya|south africa|egypt|turkey|israel)\b/i;
const GCC_FRIENDLY = /\b(emea|middle east|mena|gcc|gulf|global|globally|worldwide|international|saudi|ksa|uae|emirates|dubai|abu dhabi|riyadh|jeddah|dammam|khobar|qatar|doha|kuwait|bahrain|manama|oman|muscat)\b|الخليج|السعودية|الإمارات|الشرق الأوسط/i;
// Words that say "remote" without naming a place; anything left after removing them names a region.
const REMOTE_WORDS = /\b(remote|remotely|fully|work from home|wfh|anywhere|hybrid|full[- ]time|part[- ]time|contract|select|selected|location|locations|flexible|first|only|based|team|office)\b|عن بعد/gi;
const GCC_CC = new Set(['sa', 'ae', 'qa', 'kw', 'bh', 'om']);

/**
 * A remote role someone in the GCC can realistically take: global, EMEA/Middle East or GCC-compatible. Remote roles limited
 * to another country or region ("Remote - US: Select locations", "Remote (Canada)", "Remote – Europe") are excluded.
 */
export function remoteFitsGcc(job) {
  const loc = String(job.location || '');
  const cc = String(job.country || '').trim().toLowerCase();
  const where = `${loc} ${cc.length > 2 ? cc : ''}`;
  if (GCC_FRIENDLY.test(where)) return true;
  if (cc.length === 2 && !GCC_CC.has(cc)) return false;
  if (FOREIGN_ONLY.test(where)) return false;
  return !where.replace(REMOTE_WORDS, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/** The country-level location for a city (Riyadh → Saudi Arabia); the location itself when it is already a country. */
export function countryOf(loc, all = []) {
  if (!loc || !loc.cc) return null;
  if (loc.id === 'saudi' || loc.kind === 'country') return loc;
  return all.find((l) => l.cc === loc.cc && (l.kind === 'country' || l.id === 'saudi')) || null;
}

/**
 * "One location": search the chosen place first; when that gives fewer than `min` matches, widen to the whole country and
 * remote roles. Returns { ranked, locations, widened }.
 */
export function rankForLocation(jobs, loc, opts = {}, all = [], min = 5) {
  const first = loc ? [loc] : [];
  let ranked = filterAndRank(jobs, { ...opts, locations: first }).filter((j) => !j.match.senior && (loc?.id !== 'remote' || remoteFitsGcc(j)));
  if (!loc || ranked.length >= min || loc.id === 'remote') return { ranked, locations: first, widened: false };
  const country = countryOf(loc, all);
  const remote = all.find((l) => l.id === 'remote');
  const wide = [loc, ...(country && country !== loc ? [country] : []), ...(remote ? [remote] : [])];
  const inCountry = country && country !== loc ? [country] : [];
  const more = filterAndRank(jobs, { ...opts, locations: wide })
    .filter((j) => !j.match.senior && (locationMatches(j, [loc, ...inCountry]) || remoteFitsGcc(j)));
  // jobs in the chosen place stay on top, then the rest of the country / remote, each by score
  const inPlace = new Set(ranked.map((j) => j.url));
  ranked = [...ranked, ...more.filter((j) => !inPlace.has(j.url))];
  return { ranked, locations: wide, widened: ranked.length > inPlace.size };
}

// ---------------- v2.2: strict city ranking across all sources ----------------
import { cityMatch, remoteOpenToGcc, cleanLocation, cityIdOf, citiesIn, cityById as placeCity, COUNTRY_NAMES } from './places.js';
const COUNTRY_LABEL = Object.fromEntries(Object.entries(COUNTRY_NAMES).map(([k, v]) => [k, k === 'ae' ? 'United Arab Emirates' : v.en]));
const cityCc = (loc) => placeCity(citiesIn(loc)[0])?.cc || 'sa';
import { dedupeJobs, withinDays } from './sources.js';

export const LEVELS = ['entry', 'mid', 'senior', 'any'];

/** Sources whose jobs carry a strict, text-based `city` (js/local/common.js resolveCity). */
export const LOCAL_SOURCES = new Set(['mourjan', 'telegram', 'tanqeeb', 'naukrigulf', 'bayt']);
const LOCAL_NEAR = { makkah: ['jeddah', 'taif'], jeddah: ['makkah'], taif: ['makkah'] };
/**
 * Where a local-source job sits for the chosen city: 'city' when its text names the city (alone, or with other cities of
 * ours), 'nearby' for a neighbour (only with nearby on), 'unclear' for a city-channel post that names no city (only with
 * nearby on), 'remote' for a remote post on a Saudi site, '' otherwise. The section or channel a post came from never
 * places it: "Makkah" must not show Jeddah or Riyadh jobs.
 */
export function localCityMatch(j, cityId, { nearby = false, remote = true } = {}) {
  const named = Array.isArray(j.cities) ? j.cities : [];
  if (j.city === cityId || (!j.city && named.includes(cityId))) return 'city';
  if (nearby && (LOCAL_NEAR[cityId] || []).includes(j.city)) return 'nearby';
  if (!j.city && j.remote && remote) return 'remote';
  if (nearby && !j.city && !named.length && j.cityHint === cityId && !(j.otherCities || []).length) return 'unclear';
  return '';
}

// Words that name a level or a generic role rather than a field: "Technician", "Specialist", "محلل" alone say nothing
// about the field, so they never make a title relevant on their own.
const GENERIC_WORDS = new Set(['junior', 'senior', 'sr', 'jr', 'lead', 'head', 'chief', 'principal', 'staff', 'graduate', 'trainee', 'fresh', 'intern', 'internship', 'entry', 'level',
  'specialist', 'analyst', 'technician', 'engineer', 'officer', 'manager', 'assistant', 'associate', 'coordinator', 'executive', 'representative', 'consultant', 'administrator', 'admin',
  'support', 'business', 'services', 'service', 'customer', 'general', 'program', 'programme', 'development', 'operations', 'team', 'member', 'expert', 'agent', 'clerk', 'supervisor',
  'and', 'the', 'of', 'for', 'with', 'in', 'help', 'desk', 'front', 'desktop', 'system', 'systems', 'maintenance', 'field', 'technical', 'tech', 'professional',
  'محلل', 'فني', 'اخصائي', 'أخصائي', 'مهندس', 'مدير', 'مساعد', 'موظف', 'مسؤول', 'منسق', 'مشرف', 'دعم', 'حديث', 'تخرج', 'متدرب', 'برنامج', 'تطوير', 'الخريجين', 'خدمات', 'خدمة', 'عملاء']);
/**
 * Field words from the user's keywords ("data", "IT", "BI", "software", "developer", "بيانات"…). A title that names one
 * of them is relevant even when it does not repeat a full keyword ("IT Service Desk Technician", "ROBLOX Developer").
 */
export function fieldWords(keywords = []) {
  const out = new Set();
  for (const k of keywords) {
    const n = norm(typeof k === 'string' ? k : k.term);
    for (const w of n.split(' ')) if (w && !GENERIC_WORDS.has(w) && (w.length > 2 || SHORT_ROLE.has(w))) out.add(w);
    if (/\b(help|service) desk\b/.test(n)) { out.add('help desk'); out.add('service desk'); }
    if (/\bit\b/.test(n)) { out.add('information technology'); out.add('technical support'); out.add('تقنية المعلومات'); }
    if (/\b(data|bi|business intelligence)\b/.test(n)) { out.add('analytics'); out.add('تحليل البيانات'); }
    if (/\b(software|developer|programmer)\b/.test(n)) { out.add('software'); out.add('برمجيات'); }
  }
  return [...out];
}
function fieldHit(title, words) {
  const raw = String(title || '');
  const t = norm(raw);
  return words.find((w) => {
    if (w === 'it') return /(^|[^A-Za-z])IT([^A-Za-z]|$)/.test(raw); // "IT", not the pronoun "it"
    if (w === 'developer' && /business developer|business development/i.test(raw)) return false;
    return containsTerm(t, w);
  }) || '';
}
const SENIOR_RE = /\b(senior|sr\.?|lead|principal|staff|head of|head|director|manager|vp|vice president|chief|cto|cfo|ceo|coo|partner|architect)\b|مدير|رئيس|قائد|أول\b/i;
const EXEC_RE = /\b(director|head of|vp|vice president|chief|cto|cfo|ceo|coo|partner|principal)\b|مدير عام|رئيس تنفيذي|نائب الرئيس/i;
const JUNIOR_RE = /\b(intern|internship|trainee|junior|jr\.?|graduate|entry level|fresh|tamheer|coop|co-op)\b|متدرب|تمهير|حديثي التخرج|تدريب/i;

/** Does the job title fit the chosen career level? */
export function levelFits(title, level = 'any') {
  const t = String(title || '');
  if (level === 'entry') return !SENIOR_RE.test(t) || JUNIOR_RE.test(t);
  if (level === 'mid') return !EXEC_RE.test(t) && !/\b(intern|internship|trainee)\b|متدرب/i.test(t);
  if (level === 'senior') return !JUNIOR_RE.test(t);
  return true;
}

/** Sensible default level from the CV: recent graduates → entry, otherwise mid. */
export function defaultLevel(profile = {}, now = new Date()) {
  const gy = Number(String(profile.graduationYear || '').match(/\d{4}/)?.[0]);
  const yearsLine = (profile.experience || []).join(' ').match(/(\d{1,2})\+?\s*(years|yrs|سنوات|سنة|عام)/i);
  const years = yearsLine ? Number(yearsLine[1]) : 0;
  if (years >= 8) return 'senior';
  if (gy && now.getFullYear() - gy <= 2 && years < 2) return 'entry';
  return 'mid';
}

export function excludedBy(job, exclude = []) {
  const hay = norm(`${job.title} ${job.company}`);
  return exclude.map((x) => norm(x)).filter(Boolean).find((x) => containsTerm(hay, x)) || '';
}

/**
 * Rank jobs for ONE city, strictly: the city itself (or a posting that names only its province), nearby cities only when
 * `nearby` is on, and remote roles only when they are genuinely open to Saudi Arabia / the GCC. Also: posted within
 * `days`, relevant to the CV (a keyword or skill in the title), not excluded, and at the chosen career level.
 * Returns { ranked, dropped: {location, date, relevance, level, excluded, duplicate} }.
 */
export function rankForCity(jobs, { cityId = '', nearby = false, remote = true, remoteScope = 'any', days = 15, keywords = [], skills = [], exclude = [], level = 'any', now = Date.now() } = {}) {
  const dropped = { location: 0, date: 0, relevance: 0, level: 0, excluded: 0, duplicate: 0 };
  const unique = dedupeJobs(jobs);
  dropped.duplicate = jobs.length - unique.length;
  const city = cityIdOf(cityId);
  const fields = fieldWords(keywords);
  const out = [];
  for (const j of unique) {
    if (!withinDays(j, days, { now })) { dropped.date++; continue; }
    const strict = LOCAL_SOURCES.has(j.source) && Array.isArray(j.cities);
    let where = city ? (strict ? localCityMatch(j, city, { nearby, remote }) : cityMatch(j, city, { nearby })) : '';
    if (!where && !strict && remote && remoteOpenToGcc(j, remoteScope)) where = 'remote';
    if (!where && strict && !city && remote && j.remote) where = 'remote';
    if (!where && !city && !remote) where = 'any';
    if (!where && j.source === 'social' && city && j.locMention === city) where = 'city';
    if (!where) { dropped.location++; continue; }
    if (excludedBy(j, exclude)) { dropped.excluded++; continue; }
    if (!levelFits(j.title, level)) { dropped.level++; continue; }
    const hits = keywordHits(j, keywords);
    const titleHits = hits.filter((h) => h.where === 'title').length;
    const titleN = norm(j.title);
    const skillTitle = skills.filter((s) => s && s.length > 2 && containsTerm(titleN, s));
    const field = !titleHits && !skillTitle.length ? fieldHit(j.title, fields) : '';
    if (keywords.length && !titleHits && !skillTitle.length && !field) { dropped.relevance++; continue; }
    const hay = norm(`${j.title} ${j.snippet || ''} ${j.department || ''}`);
    const matchedSkills = skills.filter((s) => s && s.length > 1 && containsTerm(hay, s));
    const kwPts = titleHits ? Math.min(55, 40 + titleHits * 5) : skillTitle.length ? 35 : field ? 30 : 0;
    const skillPts = Math.min(30, matchedSkills.length * 8);
    const locPts = { city: 15, region: 11, nearby: 8, unclear: 4, remote: 7, any: 8 }[where] || 0;
    const age = j.date ? (now - new Date(j.date).getTime()) / 864e5 : 99;
    const freshPts = age <= 3 ? 5 : age <= 7 ? 3 : 0;
    const score = Math.max(0, Math.min(100, Math.round(kwPts + skillPts + locPts + freshPts)));
    // a remote role run from another city is shown as remote, never as that city ("Makkah must not show Riyadh")
    let shownLoc = cleanLocation(j.location) || j.location;
    // local jobs show the city their text names (never the site's section)
    if (strict && j.city) shownLoc = placeCity(j.city)?.en || shownLoc;
    else if (strict && !j.city) shownLoc = where === 'remote' ? 'Remote, Saudi Arabia' : where === 'city' ? (placeCity(city)?.en || '') : '';
    if (where === 'remote' && city && citiesIn(j.location).some((c) => c !== city)) shownLoc = `Remote, ${COUNTRY_LABEL[cityCc(j.location)] || 'Saudi Arabia'}`;
    out.push({ ...j, location: shownLoc, postedFrom: !strict && shownLoc !== (cleanLocation(j.location) || j.location) ? j.location : undefined, match: { score, keywordHits: hits.map((h) => h.term), skills: matchedSkills, senior: SENIOR_RE.test(j.title || ''), where } });
  }
  const order = { city: 0, region: 1, nearby: 2, unclear: 3, remote: 3, any: 1 };
  out.sort((a, b) => (order[a.match.where] - order[b.match.where]) || (b.match.score - a.match.score) || String(b.date || '').localeCompare(String(a.date || '')));
  return { ranked: out, dropped };
}

/** Count jobs per source (after ranking). */
export function sourceBreakdown(ranked = []) {
  const m = {};
  for (const j of ranked) m[j.source] = (m[j.source] || 0) + 1;
  return m;
}
