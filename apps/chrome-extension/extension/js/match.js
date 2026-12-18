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
    if (loc.id === 'remote') { if (job.remote || /remote|anywhere|عن بعد/.test(hay)) return true; continue; }
    const terms = loc.id === 'saudi' ? SAUDI_TERMS : [loc.en, loc.ar, ...(loc.aliases || [])];
    if (terms.some((x) => containsTerm(hay, x))) return true;
    if (loc.cc && job.country && norm(job.country) === loc.cc) {
      // country-level match only if the chosen location is the country itself
      if (loc.id === 'saudi') return true;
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
