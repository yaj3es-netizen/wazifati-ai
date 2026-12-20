// Wazifati AI – job sources beyond the company-board APIs in jobs.js:
//   • LinkedIn public job search (the logged-out "jobs-guest" listing, the same cards anyone sees without an account)
//   • remote-job APIs (Remotive, Himalayas, Jobicy, Remote OK, Working Nomads), kept only when open to Saudi Arabia/GCC
//   • web search "dorks" (site:boards.greenhouse.io …) and hiring posts on LinkedIn / X, parsed from a results page
// Everything is parsed with plain string code (no DOMParser), so it runs in the side panel, the service worker and Node.
// Requests never carry the user's cookies (credentials: 'omit').

export const SOURCE_LABELS = {
  greenhouse: 'Greenhouse', lever: 'Lever', smartrecruiters: 'SmartRecruiters', ashby: 'Ashby', workable: 'Workable', recruitee: 'Recruitee', workday: 'Workday',
  mourjan: 'Mourjan', telegram: 'Telegram', tanqeeb: 'Tanqeeb', naukrigulf: 'Naukrigulf', bayt: 'Bayt',
  linkedin: 'LinkedIn', remotive: 'Remotive', himalayas: 'Himalayas', jobicy: 'Jobicy', remoteok: 'Remote OK', workingnomads: 'Working Nomads',
  // web, social, manual and page are labelled in the UI language by the side panel (t('srcLabelWeb') …)
  web: 'Web', social: 'Social', manual: 'Manual', page: 'Saved page',
};

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'", '#x27': "'", '#x2F': '/', hellip: '…', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“' };
/** Decode HTML entities and strip tags from a fragment of markup (text only, never rendered as HTML). */
export function htmlText(s) {
  return String(s || '').replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<br\s*\/?>|<\/p>|<\/li>|<\/div>/gi, '\n').replace(/<[^>]+>/g, ' ')
    .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
      if (e[0] === '#') { const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) ? String.fromCodePoint(n) : m; }
      return ENT[e] ?? ENT[e.toLowerCase()] ?? m;
    }).replace(/[ \t\u00A0]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();
}
const one = (s) => htmlText(s).replace(/\s+/g, ' ').trim();

async function getText(url, { timeoutMs = 15000, fetchImpl = globalThis.fetch, accept = 'text/html,application/json' } = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, { signal: ctl.signal, credentials: 'omit', headers: { Accept: accept } });
    if (!res.ok) { const e = new Error(`HTTP ${res.status}`); e.status = res.status; throw e; }
    return await res.text();
  } finally { clearTimeout(timer); }
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const iso = (v) => { if (v === undefined || v === null || v === '') return ''; const n = Number(v); const d = Number.isFinite(n) && String(v).length <= 13 ? new Date(n < 1e12 ? n * 1000 : n) : new Date(String(v).replace(' UTC', 'Z').replace(/^(\d{4}-\d\d-\d\d) (\d)/, '$1T$2')); return Number.isNaN(d.getTime()) ? '' : d.toISOString(); };

// ---------------- LinkedIn (public, logged-out job search) ----------------
/** URL of one page (25 cards) of LinkedIn's public job search. days → f_TPR (posted in the last N days). */
export function linkedinUrl({ keyword, location, days = 15, start = 0, remote = false, geoId = 0 }) {
  const p = new URLSearchParams({ keywords: keyword, location, f_TPR: `r${Math.max(1, Math.round(days)) * 86400}`, start: String(start) });
  if (geoId) { p.delete('location'); p.set('geoId', String(geoId)); } // pins the city (Makkah, Jeddah, Taif): "location=Mecca" drifts to all of KSA
  if (remote) p.set('f_WT', '2');
  return `https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?${p}`;
}

/** Parse LinkedIn's job-card markup into jobs. */
export function parseLinkedin(html) {
  const out = [];
  const cards = String(html || '').split(/<li[\s>]/).slice(1);
  for (const c of cards) {
    const id = (c.match(/jobPosting:(\d+)/) || [])[1];
    let url = (c.match(/class="base-card__full-link[^"]*"[^>]*href="([^"]+)"/) || c.match(/href="(https:\/\/[a-z.]*linkedin\.com\/jobs\/view\/[^"]+)"/) || [])[1];
    const title = one((c.match(/base-search-card__title[^>]*>([\s\S]*?)<\/h3>/) || [])[1]);
    const company = one((c.match(/base-search-card__subtitle[^>]*>([\s\S]*?)<\/h4>/) || [])[1]);
    const location = one((c.match(/job-search-card__location[^>]*>([\s\S]*?)<\/span>/) || [])[1]);
    const date = (c.match(/<time[^>]*datetime="([^"]+)"/) || [])[1] || '';
    const salary = one((c.match(/job-search-card__salary-info[^>]*>([\s\S]*?)<\/span>/) || [])[1]);
    if (!title || !(url || id)) continue;
    url = url ? htmlText(url).split('?')[0] : `https://www.linkedin.com/jobs/view/${id}/`;
    out.push({ id: `li:${id || url}`, title, company, location, url, date: iso(date), remote: /remote|عن بعد/i.test(`${title} ${location}`), salary, source: 'linkedin' });
  }
  return out;
}

/**
 * Run a LinkedIn search plan politely: [{ keyword, location, pages, remote }]. Each item pages through the results
 * (LinkedIn's public listing serves 10 cards per page) until a short page or `pages`. Requests are paced (at least
 * gapMs between starts, `lanes` at a time); HTTP 429/999 waits and retries twice, and the run stops after repeated
 * throttling. Returns { jobs, requests, errors, throttled, items: [{ keyword, location, found, capped }] }.
 */
export async function runLinkedinPlan(plan = [], { days = 15, gapMs = 900, lanes = 2, fetchImpl, onProgress, maxRequests = 80 } = {}) {
  const jobs = []; const items = [];
  let requests = 0, errors = 0, throttled = 0, strikes = 0, nextSlot = 0, ok = 0;
  const total = Math.min(maxRequests, plan.reduce((n, p) => n + Math.max(1, Math.min(p.pages || 1, 3)), 0));
  const slot = async () => { const now = Date.now(); const at = Math.max(now, nextSlot); nextSlot = at + gapMs; if (at > now) await wait(at - now); };
  const queue = plan.map((p, i) => ({ ...p, i }));
  const worker = async () => {
    while (queue.length) {
      const p = queue.shift();
      const rec = { keyword: p.keyword || '', location: p.location, geoId: p.geoId || undefined, found: 0, capped: false };
      items[p.i] = rec;
      let start = 0;
      for (let page = 0; page < (p.pages || 1); page++) {
        if (requests >= maxRequests || strikes >= 4) { rec.capped = true; break; }
        let html = null;
        for (let attempt = 0; attempt < 3 && html === null; attempt++) {
          await slot();
          requests++;
          try { html = await getText(linkedinUrl({ keyword: p.keyword || '', location: p.location, days, start, remote: !!p.remote, geoId: p.geoId }), { fetchImpl }); strikes = 0; ok++; } catch (e) {
            if (e.status === 429 || e.status === 999) { throttled++; strikes++; if (strikes >= 4) break; await wait(gapMs * 4 * (attempt + 1)); } else { errors++; break; }
          }
        }
        onProgress && onProgress(Math.min(requests, total), Math.max(total, requests));
        if (html === null) break;
        const found = parseLinkedin(html);
        jobs.push(...found.map((j) => ({ ...j, remote: j.remote || !!p.remote, query: p.keyword || '' })));
        rec.found += found.length;
        if (found.length < 10) break; // last page
        start += found.length;
        if (page === (p.pages || 1) - 1) rec.capped = true;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, lanes) }, worker));
  return { jobs, requests, errors, throttled, ok, items: items.filter(Boolean) };
}

/** Keywords × locations (the simple form): every keyword in every location, `pages` pages each. */
export async function searchLinkedin({ keywords = [], locations = [], days = 15, pages = 2, gapMs = 900, fetchImpl, onProgress, maxRequests = 40, lanes = 1 } = {}) {
  const plan = [];
  for (const location of locations) for (const keyword of keywords) plan.push({ keyword, location, pages });
  return runLinkedinPlan(plan, { days, gapMs, lanes, fetchImpl, onProgress, maxRequests });
}

/** Public posting page → description text (for keyword-gap and interview prep). */
export async function linkedinDescription(jobIdOrUrl, { fetchImpl } = {}) {
  const id = String(jobIdOrUrl).match(/(\d{6,})/)?.[1];
  if (!id) return '';
  const html = await getText(`https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/${id}`, { fetchImpl });
  return htmlText((html.match(/show-more-less-html__markup[^>]*>([\s\S]*?)<\/div>/) || [])[1] || '');
}

// ---------------- Remote-job APIs ----------------
export const REMOTE_APIS = {
  remotive: {
    url: (q) => `https://remotive.com/api/remote-jobs?limit=100${q ? `&search=${encodeURIComponent(q)}` : ''}`,
    parse: (d) => (d.jobs || []).map((j) => ({ id: `rm:${j.id}`, title: j.title, company: j.company_name, location: `Remote, ${j.candidate_required_location || ''}`.replace(/, $/, ''), remoteScope: j.candidate_required_location || '', url: j.url, date: iso(j.publication_date), remote: true, salary: j.salary || '', snippet: htmlText(j.description || '').slice(0, 700), source: 'remotive' })),
  },
  himalayas: {
    url: (q) => (q ? `https://himalayas.app/jobs/api/search?q=${encodeURIComponent(q)}&worldwide=true` : 'https://himalayas.app/jobs/api?limit=100'),
    parse: (d) => (d.jobs || []).map((j) => {
      const where = (j.locationRestrictions || []).join(', ') || 'Worldwide';
      return { id: `hm:${j.guid || j.applicationLink}`, title: j.title, company: j.companyName, location: `Remote, ${where}`, remoteScope: where, url: j.applicationLink || j.guid, date: iso(j.pubDate), remote: true, salary: j.minSalary ? `${j.currency || ''} ${Math.round(j.minSalary)}–${Math.round(j.maxSalary || j.minSalary)} / ${j.salaryPeriod || 'year'}`.trim() : '', snippet: String(j.excerpt || '').slice(0, 700), source: 'himalayas' };
    }),
  },
  jobicy: {
    url: (q) => `https://jobicy.com/api/v2/remote-jobs?count=100${q ? `&tag=${encodeURIComponent(q)}` : '&geo=emea'}`,
    parse: (d) => (d.jobs || []).map((j) => ({ id: `jc:${j.id}`, title: htmlText(j.jobTitle), company: j.companyName, location: `Remote, ${j.jobGeo || ''}`.replace(/, $/, ''), remoteScope: j.jobGeo || '', url: j.url, date: iso(j.pubDate), remote: true, salary: j.annualSalaryMin ? `${j.salaryCurrency || ''} ${j.annualSalaryMin}–${j.annualSalaryMax || j.annualSalaryMin} / year`.trim() : '', snippet: htmlText(j.jobExcerpt || '').slice(0, 700), source: 'jobicy' })),
  },
  remoteok: {
    url: (q) => `https://remoteok.com/api${q ? `?tag=${encodeURIComponent(q.split(' ')[0].toLowerCase())}` : ''}`,
    parse: (d) => (Array.isArray(d) ? d : []).filter((j) => j && j.position).map((j) => ({ id: `ro:${j.id}`, title: j.position, company: j.company, location: `Remote, ${j.location || 'Worldwide'}`, remoteScope: j.location || 'Worldwide', url: j.url || j.apply_url, date: iso(j.epoch || j.date), remote: true, salary: Number(j.salary_min) ? `USD ${j.salary_min}–${j.salary_max} / year` : '', snippet: (j.tags || []).join(', '), source: 'remoteok' })),
  },
  workingnomads: {
    url: () => 'https://www.workingnomads.com/api/exposed_jobs/',
    parse: (d) => (Array.isArray(d) ? d : []).map((j) => ({ id: `wn:${j.url}`, title: j.title, company: j.company_name, location: `Remote, ${j.location || ''}`.replace(/, $/, ''), remoteScope: j.location || '', url: j.url, date: iso(j.pub_date), remote: true, snippet: `${j.category_name || ''} · ${j.tags || ''}`, source: 'workingnomads' })),
  },
};

const SEARCHABLE = new Set(['remotive', 'himalayas', 'jobicy', 'remoteok']);
/** Fetch the remote APIs: a search per English keyword (top 3) where the API supports it, one full list otherwise. */
export async function fetchRemoteApis({ keywords = [], fetchImpl, only } = {}) {
  const ids = only || Object.keys(REMOTE_APIS);
  const qs = [...new Set(keywords.filter((k) => /^[a-z0-9 .+#/-]+$/i.test(k)).map((k) => k.trim()))].slice(0, 3);
  const calls = [];
  for (const id of ids) {
    if (SEARCHABLE.has(id) && qs.length) qs.forEach((q) => calls.push({ id, q }));
    else calls.push({ id, q: '' });
  }
  const results = await Promise.all(calls.map(async ({ id, q }) => {
    try {
      const d = JSON.parse(await getText(REMOTE_APIS[id].url(q), { fetchImpl, accept: 'application/json' }));
      return { id, q, jobs: REMOTE_APIS[id].parse(d).filter((j) => j.title && j.url) };
    } catch (e) { return { id, q, jobs: [], error: e.message }; }
  }));
  return results;
}

// ---------------- Web search dorks ----------------
export const DORK_SITES = [
  'boards.greenhouse.io', 'job-boards.greenhouse.io', 'jobs.lever.co', 'jobs.ashbyhq.com', 'apply.workable.com', '*.myworkdayjobs.com', 'jobs.smartrecruiters.com',
  'linkedin.com/jobs/view', 'bayt.com', 'sa.indeed.com', 'gulftalent.com', 'naukrigulf.com', 'tanqeeb.com', 'jadarat.sa',
];
const HIRING_AR = ['نوظف', 'مطلوب', 'وظيفة شاغرة', 'فرصة وظيفية', 'وظائف'];

const ymd = (d) => d.toISOString().slice(0, 10);
/**
 * Smart search queries: ATS sites + job boards (site: OR-groups) and social hiring posts, each with the role, the city
 * (all spellings that matter) and after:<date>. Returns [{ q, kind: 'ats'|'board'|'social' }].
 */
export function buildDorks({ roles = [], city = {}, days = 15, now = new Date() } = {}) {
  const after = ymd(new Date(now.getTime() - days * 864e5));
  const names = [...new Set([city.en, ...(city.searchNames || []), city.ar].filter(Boolean))];
  const where = names.length ? `(${names.map((n) => `"${n}"`).join(' OR ')})` : '';
  const role = (r) => (/\s/.test(r) ? `"${r}"` : r);
  const enRoles = roles.filter((r) => !/[\u0600-\u06FF]/.test(r)).slice(0, 3);
  const arRoles = roles.filter((r) => /[\u0600-\u06FF]/.test(r)).slice(0, 2);
  const roleGroup = (rs) => (rs.length > 1 ? `(${rs.map(role).join(' OR ')})` : rs.map(role).join(''));
  const out = [];
  if (enRoles.length) {
    out.push({ q: `(${DORK_SITES.slice(0, 7).map((s) => `site:${s}`).join(' OR ')}) ${roleGroup(enRoles)} ${where} after:${after}`, kind: 'ats' });
    out.push({ q: `(${DORK_SITES.slice(7).map((s) => `site:${s}`).join(' OR ')}) ${roleGroup(enRoles)} ${where} after:${after}`, kind: 'board' });
    out.push({ q: `(site:linkedin.com/posts OR site:x.com OR site:twitter.com) (hiring OR "we are hiring" OR vacancy) ${roleGroup(enRoles)} ${where} after:${after}`, kind: 'social' });
  }
  const cityAr = city.ar ? `"${city.ar.split(' ')[0]}"` : '';
  const tag = city.ar ? `#وظائف_${city.ar.split(' ')[0]}` : '#وظائف';
  if (arRoles.length || cityAr) {
    out.push({ q: `(site:x.com OR site:twitter.com OR site:linkedin.com/posts) (${HIRING_AR.map((w) => `"${w}"`).join(' OR ')} OR "${tag}") ${arRoles.length ? roleGroup(arRoles) : ''} ${cityAr} after:${after}`.replace(/\s+/g, ' ').trim(), kind: 'social' });
  }
  return out;
}

export function googleUrl(q) { return `https://www.google.com/search?q=${encodeURIComponent(q)}&num=50&hl=en&filter=0`; }

const PHONE_RE = /(?:\+?966|00966|0)\s?5\d(?:[\s-]?\d){7}/g;
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
/** Saudi mobile numbers in text, normalised to 9665XXXXXXXX. */
export function phonesIn(text) {
  return [...new Set((String(text || '').match(PHONE_RE) || []).map((p) => p.replace(/\D/g, '').replace(/^00966|^966|^0/, '')).filter((p) => /^5\d{8}$/.test(p)).map((p) => `966${p}`))];
}
export function emailsIn(text) { return [...new Set((String(text || '').match(EMAIL_RE) || []).filter((e) => !/\.(png|jpg|gif|webp)$/i.test(e) && !/example\.|sentry|noreply|no-reply/i.test(e)).map((e) => e.toLowerCase()))]; }

/**
 * Turn search results ({ url, title, snippet, date? }) into jobs. Board/ATS links become postings; social posts become
 * "hiring posts" with any phone numbers / emails found, so they can be contacted by WhatsApp or email.
 */
export function resultsToJobs(results = [], { kind = 'ats', now = new Date() } = {}) {
  const out = [];
  for (const r of results) {
    if (!r || !/^https:\/\//.test(r.url || '')) continue;
    const host = (() => { try { return new URL(r.url).host.replace(/^www\./, ''); } catch (_) { return ''; } })();
    const social = /(^|\.)x\.com$|twitter\.com$/.test(host) || /linkedin\.com\/posts|linkedin\.com\/feed/.test(r.url);
    let title = one(r.title).replace(/\s*[|–-]\s*(LinkedIn|Indeed|Bayt\.com|GulfTalent|Naukrigulf|X|Twitter|Greenhouse|Lever|Workable|Ashby)$/i, '').replace(/^Job Application for\s+/i, '');
    let company = '';
    const at = title.match(/^(.*?)\s+(?:at|@|-)\s+([^|–-]{2,60})$/i);
    if (!social && at) { title = at[1].trim(); company = at[2].trim(); }
    const ats = host.match(/^(?:job-boards\.|boards\.)?greenhouse\.io$|^jobs\.lever\.co$|^jobs\.ashbyhq\.com$|^apply\.workable\.com$|myworkdayjobs\.com$|^jobs\.smartrecruiters\.com$/);
    const snippet = one(r.snippet || '');
    let location = snippet.match(/(?:Location|الموقع)\s*[:：]\s*([^.|·]{3,60})/i)?.[1]?.trim() || '';
    // "BI Analyst - Makkah - Bayt.com": the part after the dash is a city, not a company
    if (company && isCityName(company)) { location = location || company; company = ''; }
    if (!company && ats) company = (r.url.match(/^https:\/\/[^/]+\/([^/?#]+)/) || [])[1] || '';
    const dateM = snippet.match(/^(\d{4}-\d\d-\d\d|\d{1,2} \w{3} \d{4}|\w{3} \d{1,2}, \d{4}|(\d+) (day|days|hour|hours) ago)/i);
    let date = r.date ? iso(r.date) : '';
    if (!date && dateM) date = dateM[2] ? new Date(now.getTime() - Number(dateM[2]) * (/hour/i.test(dateM[3]) ? 3600e3 : 864e5)).toISOString() : iso(dateM[1]);
    const text = `${title} ${snippet}`;
    out.push({
      id: `web:${r.url}`, title: social ? (title.slice(0, 110) || host) : title, company: company.replace(/[-_]/g, ' '), location,
      url: r.url, date, remote: /remote|عن بعد/i.test(text), snippet: snippet.slice(0, 500), source: social ? 'social' : 'web', host,
      contact: social || phonesIn(text).length || emailsIn(text).length ? { phones: phonesIn(text), emails: emailsIn(text) } : undefined, dork: kind,
    });
  }
  return out;
}

/** In-page extractor for a Google results page (run with chrome.scripting in a background tab). Returns [{url,title,snippet}]. */
export function scrapeGoogleResults() {
  const out = [];
  const seen = new Set();
  document.querySelectorAll('a[href^="http"] h3').forEach((h3) => {
    const a = h3.closest('a');
    let url = a && a.href;
    if (!url || /google\.[a-z.]+\//.test(new URL(url).host + '/')) return;
    if (seen.has(url)) return; seen.add(url);
    const block = a.closest('div[data-hveid], div.g, div.MjjYud') || a.parentElement;
    const snip = block ? (block.querySelector('[data-sncf], .VwiC3b, [style*="-webkit-line-clamp"]') || {}).innerText || '' : '';
    out.push({ url, title: h3.innerText || '', snippet: snip });
  });
  const blocked = !!document.querySelector('form#captcha-form, #recaptcha, iframe[src*="recaptcha"]') || /\/sorry\//.test(location.pathname);
  return { results: out, blocked };
}

// ---------------- Dedupe across sources ----------------
// Boards beat classifieds, and classifieds beat Telegram.
const SOURCE_RANK = { workday: 1, greenhouse: 1, lever: 1, ashby: 1, workable: 1, smartrecruiters: 1, recruitee: 1, page: 1, linkedin: 2, naukrigulf: 2, bayt: 2, web: 3, tanqeeb: 3, mourjan: 3, remotive: 4, himalayas: 4, jobicy: 4, remoteok: 5, workingnomads: 5, social: 6, telegram: 6 };
const normKey = (s) => String(s || '').toLowerCase().replace(/[\u064B-\u065F]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
import { parseLocation, normPlace, isCityName } from './places.js';
const placeKey = (loc) => { const g = parseLocation(loc); const c = [...new Set(g.map((x) => x.city || x.region || (x.remote ? 'remote' : '') || x.cc).filter(Boolean))].sort().join(','); return c || normPlace(loc).slice(0, 30); };
/** One record per job: same title + company (any source) or the same URL. The direct company posting wins. */
export function dedupeJobs(jobs = []) {
  const byKey = new Map();
  const byUrl = new Set();
  const sorted = [...jobs].filter(Boolean).sort((a, b) => (SOURCE_RANK[a.source] || 9) - (SOURCE_RANK[b.source] || 9));
  const out = [];
  for (const j of sorted) {
    // the items of a Telegram digest share the post's URL, so they are told apart by their own id
    const u = j.kind === 'digest' ? String(j.id || '') : String(j.url || '').split(/[?#]/)[0].replace(/\/$/, '').toLowerCase();
    if (!u || byUrl.has(u)) continue;
    const key = `${normKey(j.title)}|${normKey(j.company).replace(/\b(inc|llc|ltd|co|company|group|sa|ksa|saudi|arabia)\b/g, '').trim()}|${placeKey(j.location)}`;
    const prev = byKey.get(key);
    if (prev && j.company && !/^(confidential|سري)/i.test(j.company)) { // keep the best one, remember the extra source
      prev.alsoOn = [...new Set([...(prev.alsoOn || []), j.source])];
      if (!prev.date && j.date) prev.date = j.date;
      if (!prev.salary && j.salary) prev.salary = j.salary;
      if (!prev.contact && j.contact) prev.contact = j.contact;
      byUrl.add(u);
      continue;
    }
    const copy = { ...j };
    byKey.set(key, copy); byUrl.add(u); out.push(copy);
  }
  return out;
}

/** Keep jobs posted within the last `days` days (jobs without a date are kept only when keepUndated). */
export function withinDays(job, days = 15, { now = Date.now(), keepUndated = true } = {}) {
  if (!job.date) return keepUndated;
  const t = new Date(job.date).getTime();
  if (Number.isNaN(t)) return keepUndated;
  return t >= now - days * 864e5 - 12 * 3600e3 && t <= now + 2 * 864e5;
}

// Local sources for Makkah, Jeddah and Taif (Mourjan, Telegram, Tanqeeb, Naukrigulf, Bayt): parsers in ./local/.
export { fetchLocalSources, dedupeReposts, detectCities, LOCAL_CITIES } from './local/local.js';
