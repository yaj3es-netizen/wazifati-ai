// Wazifati AI – Tanqeeb (saudi.tanqeeb.com): a Saudi aggregator (its own ads + copies of Mourjan, foundit, LinkedIn).
// Behind an AWS WAF JavaScript challenge: a cookieless fetch gets an empty HTTP 202 or a "gokuProps" challenge page.
// In the extension: fetch with credentials:'include' (the browser's aws-waf-token cookie rides along); when the answer
// is a challenge, warm the cookie once in an inactive tab (see INTEGRATION.md), then fetch again.
//
// Markup (live DOM, Dec 2026 – read from the accessibility tree; no verbatim HTML could be captured from the sandbox):
//   div#jobs_list > div[class|id ~ "TOP_JOB-<32hex>" (promoted, old dates) | "JOB-<32hex>"]
//     "Full Time5 to 10 years1-Click ApplyTanqeeb.com" (type, experience, via)
//     h2 > a[href=/jobs-in-<area>/all/jobs/<9 digits>.html] title
//     "On-site - Saudi - Jeddah" + "3 hours ago" | "18 November 2026"
//     category, a[href=/c/<id>-<slug>] company (or "Confidential"), "Saudi - Jeddah"
//   a Telegram promo (t.me/TanqeebJeddah) sits between cards; pagination /s/jobs/jobs-in-jeddah/page/2?order_by=most_recent
// The parser anchors on the job-detail href, so it does not depend on Tanqeeb's class names.
import { htmlText, one, attr, absUrl, parseDate, resolveCity, isChallengePage, parseJsonLdJobs } from './common.js';

export const TANQEEB_BASE = 'https://saudi.tanqeeb.com';
const PATHS = { jeddah: '/s/jobs/jobs-in-jeddah', makkah: '/s/jobs/jobs-in-Saudi-Arabia/jobs-in-makkah', taif: '/s/jobs/jobs-in-Saudi-Arabia/jobs-in-taif' };
export function tanqeebUrl({ city = 'jeddah', page = 1 } = {}) { return `${TANQEEB_BASE}${PATHS[city] || PATHS.jeddah}${page > 1 ? `/page/${page}` : ''}?order_by=most_recent`; }

const JOB_HREF = /href="((?:https?:\/\/[a-z.]*tanqeeb\.com)?\/jobs-in-[a-z-]+\/all\/jobs\/(\d{6,})\.html)[^"]*"/i;
const VIA = /(founditgulf|foundit|mourjan|linkedin|tanqeeb\.com|bayt|naukri\s?gulf|indeed|gulftalent|jadarat)/i;
const LOC = /(?:(on-?site|remote|hybrid|في الموقع|عن بعد|هجين)\s*-\s*)?(?:saudi(?: arabia)?|السعودية|المملكة العربية السعودية)\s*-\s*([A-Za-z\u0600-\u06FF' ]+?)(?=\s*(?:\d|yesterday|today|just|منذ|أمس|اليوم|$|\n))/i;

/** Parse a Tanqeeb results page → { jobs, challenge, next }. `challenge` is true for a WAF page (retry after warm-up). */
export function parseTanqeeb(html, { now = new Date(), base = TANQEEB_BASE, status = 200 } = {}) {
  const h = String(html || '');
  if (isChallengePage(h, status)) return { jobs: [], challenge: true, next: '' };
  // cards: split before each element whose id/class carries (TOP_)JOB-<hash>; fall back to the job links themselves
  let cards = h.split(/(?=<[a-z]+\b[^>]*\b(?:id|class)="[^"]*\b(?:TOP_)?JOB-[0-9a-f]{32}\b)/i).slice(1);
  if (!cards.length) cards = h.split(/(?=<a\b[^>]*href="(?:https?:\/\/[a-z.]*tanqeeb\.com)?\/jobs-in-[a-z-]+\/all\/jobs\/\d{6,}\.html)/i).slice(1);
  const out = []; const seen = new Set();
  for (const c of cards) {
    const m = c.match(JOB_HREF);
    if (!m || seen.has(m[2])) continue;
    seen.add(m[2]);
    // live markup (Dec 2026): <article id="JOB-…" data-job-id data-job-name data-job-company data-job-state data-job-date …>
    const tag = (c.match(/^<[a-z]+\b[^>]*>/i) || [''])[0];
    const d = (n) => (/data-job-/.test(tag) ? attr(tag, `data-job-${n}`).trim() : '');
    if (d('closed') === '1') continue;
    const titleA = c.match(new RegExp(`<a\\b[^>]*href="[^"]*/all/jobs/${m[2]}\\.html[^"]*"[^>]*>([\\s\\S]*?)</a>`, 'gi')) || [];
    const title = d('name') || titleA.map((a) => one(a)).find((x) => x.length > 1) || '';
    const titleAlt = d('name-alt') && d('name-alt') !== title ? d('name-alt') : '';
    if (!title) continue;
    const compA = [...c.matchAll(/<a\b[^>]*href="(?:https?:\/\/[a-z.]*tanqeeb\.com)?\/c\/\d+[^"]*"[^>]*>([\s\S]*?)<\/a>/gi)].map((x) => one(x[1]) || attr(x[0], 'title') || attr(x[1], 'alt')).find(Boolean) || '';
    const text = htmlText(c.replace(/<a\b[^>]*t\.me\/[\s\S]*?<\/a>/gi, ' '));
    const flat = text.replace(/\n+/g, '\n');
    const loc = flat.match(LOC);
    const afterLoc = loc ? flat.slice(flat.indexOf(loc[0]) + loc[0].length, flat.indexOf(loc[0]) + loc[0].length + 40) : flat;
    const dateTxt = (afterLoc.match(/^\s*([^\n]+)/) || [])[1] || '';
    const date = parseDate(d('date'), now) || parseDate(dateTxt, now) || parseDate((flat.match(/\d+\s+(?:minute|hour|day|week|month)s?\s+ago|\d{1,2}\s+[A-Za-z]+\s+\d{4}|منذ\s+[^\n]{2,15}/i) || [])[0], now);
    const state = d('state') || (loc ? loc[2].trim() : '');
    const location = state ? `${state}, Saudi Arabia` : '';
    const where = resolveCity({ text: `${title}\n${titleAlt}`, location });
    out.push({
      id: `tq:${m[2]}`, title, company: d('company') || compA || (/\bConfidential\b|سري/.test(flat) ? 'Confidential' : ''), location, url: absUrl(m[1], base).split('?')[0], date,
      remote: /remote|عن بعد/i.test(d('workplace') || (loc ? loc[1] || '' : '')) || where.remote, salary: d('salary') || (flat.match(/(?:SAR|ريال)\s?[\d,]+(?:\s*-\s*(?:SAR\s?)?[\d,]+)?/i) || [])[0] || '',
      snippet: [d('type'), d('experience'), d('categories'), d('industry')].filter(Boolean).join(' · ').slice(0, 300) || flat.split('\n').filter((l) => l && l !== title).slice(0, 4).join(' · ').slice(0, 300), source: 'tanqeeb', host: 'tanqeeb.com',
      city: where.city, cities: where.cities, otherCities: where.others.length ? where.others : undefined, via: (d('source') ? ((d('source').match(VIA) || [])[1] || d('source')).replace(/\s+/g, '').toLowerCase().replace(/^naukrigulf$/, 'naukrigulf') : ((flat.split('\n')[0] || '').match(VIA) || [])[1] || ''), ...(titleAlt ? { titleAlt } : {}), promoted: /\bTOP_JOB-/.test(c.slice(0, 300)),
    });
  }
  const jobs = out.length ? out : parseJsonLdJobs(h, { source: 'tanqeeb', base, now });
  const nextM = h.match(/href="([^"]*\/page\/(\d+)[^"]*)"[^>]*>\s*(?:Next|التالي|&raquo;|»|›)/i) || h.match(/<a\b[^>]*href="([^"]*\/page\/(\d+)[^"]*)"[^>]*aria-label="(?:Next|التالي)"/i) || h.match(/<a\b[^>]*aria-label="(?:Next|التالي)"[^>]*href="([^"]*\/page\/(\d+)[^"]*)"/i);
  return { jobs, challenge: false, next: nextM ? absUrl(nextM[1], base) : '' };
}

/**
 * In-page extractor (chrome.scripting.executeScript in the warm-up tab) – the DOM route when a fetch keeps getting the
 * challenge. Returns raw items for tanqeebItemsToJobs().
 */
export function scrapeTanqeebInPage() {
  const out = [];
  document.querySelectorAll('a[href*="/all/jobs/"][href$=".html"], a[href*="/all/jobs/"][href*=".html?"]').forEach((a) => {
    const card = a.closest('[id*="JOB-"],[class*="JOB-"]') || a.closest('div');
    if (!card || out.some((o) => o.url === a.href)) return;
    const comp = card.querySelector('a[href*="/c/"]');
    out.push({ url: a.href, title: a.innerText.trim(), company: comp ? (comp.innerText || comp.title || '').trim() : '', text: card.innerText, promoted: /TOP_JOB-/.test(`${card.id} ${card.className}`) });
  });
  return { items: out, challenge: !!document.querySelector('#challenge-container') || /gokuProps/.test(document.documentElement.innerHTML.slice(0, 5000)) };
}
/** Items from scrapeTanqeebInPage() → jobs (same shape as parseTanqeeb). */
export function tanqeebItemsToJobs(items = [], { now = new Date() } = {}) {
  const esc = (s) => String(s || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const html = items.map((it) => `<div class="${it.promoted ? 'TOP_JOB' : 'JOB'}-${'0'.repeat(32)}"><a href="${esc(it.url)}">${esc(it.title)}</a>${it.company ? `<a href="/c/1-x">${esc(it.company)}</a>` : ''}<p>${esc(it.text).replace(/\n/g, '<br>')}</p></div>`).join('');
  return parseTanqeeb(html, { now }).jobs;
}
