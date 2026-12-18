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
      const words = norm(term).split(' ').filter((w) => w.length > 2 && !['and', 'the', 'junior', 'senior'].includes(w));
      if (words.length > 1 && words.every((w) => title.includes(w))) hits.push({ term, where: 'title' });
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
