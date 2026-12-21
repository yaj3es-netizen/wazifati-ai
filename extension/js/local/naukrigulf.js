// Wazifati AI – Naukrigulf (naukrigulf.com) city listings, last 15 days: /jobs-in-jeddah?freshness=15, page 2 =
// /jobs-in-jeddah-2?freshness=15 (30 cards a page). Server-rendered; class names are hashed CSS modules, so the parser
// anchors on the job link, which always ends in "-jid-<DDMMYY><6 digits>" (the posting date is in the id).
// A real browser loads it with no sign-in; the sandbox's fetch hangs (bot filtering on the TLS fingerprint), so the
// extension fetch must be verified in Chrome (INTEGRATION.md).
import { htmlText, one, absUrl, parseDate, resolveCity, isChallengePage, parseJsonLdJobs } from './common.js';

export const NAUKRIGULF_BASE = 'https://www.naukrigulf.com';
// Makkah is "makkah-al-mukarramah": "mecca" is read as a keyword search (1 unrelated hit), "makkah" as an empty page.
const SLUG = { jeddah: 'jeddah', makkah: 'makkah-al-mukarramah', taif: 'taif' };
export function naukrigulfUrl({ city = 'jeddah', page = 1, freshness = 15 } = {}) { return `${NAUKRIGULF_BASE}/jobs-in-${SLUG[city] || city}${page > 1 ? `-${page}` : ''}?freshness=${freshness}`; }

/** "jid-191226000042" → 2026-12-19 (the day the posting was created). */
export function jidDate(jid) {
  const m = String(jid || '').match(/(\d{2})(\d{2})(\d{2})\d{6}$/);
  if (!m) return '';
  const d = new Date(Date.UTC(2000 + Number(m[3]), Number(m[2]) - 1, Number(m[1]), 12));
  return Number.isNaN(d.getTime()) || Number(m[2]) > 12 || Number(m[1]) > 31 ? '' : d.toISOString();
}

const JID_A = /<a\b[^>]*href="((?:https?:\/\/www\.naukrigulf\.com)?\/[^"]*?-jid-(\d{12}))[^"]*"[^>]*>([\s\S]*?)<\/a>/gi;
/** Parse a Naukrigulf listing page → { jobs, total, challenge }. */
export function parseNaukrigulf(html, { now = new Date(), status = 200 } = {}) {
  const h = String(html || '');
  if (isChallengePage(h, status)) return { jobs: [], total: 0, challenge: true };
  const anchors = [...h.matchAll(JID_A)];
  const out = []; const seen = new Set();
  for (let i = 0; i < anchors.length; i++) {
    const a = anchors[i];
    if (seen.has(a[2])) continue;
    // live markup (Dec 2026): <a class="info-position"><p class="designation-title">Title</p>[<p class="info-org">Co</p>]</a>
    const dTitle = a[3].match(/class="[^"]*designation-title[^"]*"[^>]*>([\s\S]*?)<\//i);
    const titleTxt = dTitle ? one(dTitle[1]) : one(a[3]);
    if (!titleTxt || /^(?:apply|view|easy apply)$/i.test(titleTxt)) continue;
    seen.add(a[2]);
    // the card = from this title link to the next job's title link
    let end = h.length;
    for (let k = i + 1; k < anchors.length; k++) if (anchors[k][2] !== a[2]) { end = anchors[k].index; break; }
    const card = h.slice(a.index, end);
    const cls = (name) => { const m = card.match(new RegExp(`<([a-z]+)\\b[^>]*class="[^"]*\\b${name}\\b[^"]*"[^>]*>([\\s\\S]*?)</\\1>`, 'i')); return m ? one(m[2]) : ''; };
    const compA = card.match(/<a\b[^>]*href="[^"]*-(?:careers|jobs)-cid-\d+[^"]*"[^>]*>([\s\S]*?)<\/a>/i);
    const company = (cls('info-org') || (compA ? one(compA[1]) : '') || (/confidential/i.test(titleTxt) ? 'Confidential' : '')).trim();
    const title = titleTxt.replace(new RegExp(`\\s*${company.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`), '').replace(/\s*Confidential Company\s*$/i, '').trim();
    const text = htmlText(card).split('\n').map((l) => l.trim()).filter(Boolean);
    const location = cls('info-loc') || (text.find((l) => /-\s*Saudi Arabia$|السعودية$/.test(l)) || '').replace(/^R\s?(?=[A-Z])/, ''); // the location icon renders as a letter
    const exp = (text.find((l) => /^(?:H\s?)?\d+\s*-\s*\d+\s*Years?$/i.test(l)) || '').replace(/^H\s?(?=\d)/, '');
    // the footer line ("Easy Apply · Employer Active · 9 hrs ago"); promo blocks may follow it inside the slice
    const tail = text.find((l) => /(?:\d+\s*(?:hrs?|hours?|mins?|minutes?|days?)\s+ago|\btoday|\byesterday|just now|\b\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec))\s*$/i.test(l)) || '';
    const posted = cls('time') || (tail.match(/(\d+\s*(?:hrs?|hours?|mins?|minutes?|days?)\s+ago|today|yesterday|just now|\d{1,2}\s+[A-Z][a-z]{2})\s*$/i) || [])[1] || '';
    const snippet = cls('description') || text.filter((l) => l.length > 60 && l !== title).sort((x, y) => y.length - x.length)[0] || '';
    const where = resolveCity({ text: title, location });
    out.push({
      id: `ng:${a[2]}`, title, company, location, url: absUrl(a[1], NAUKRIGULF_BASE), date: parseDate(posted, now) || jidDate(a[2]), created: jidDate(a[2]),
      remote: /work from home|remote/i.test(`${title} ${location}`), salary: '', snippet: snippet.slice(0, 400), experience: exp, source: 'naukrigulf', host: 'naukrigulf.com',
      city: where.city, cities: where.cities, otherCities: where.others.length ? where.others : undefined, easyApply: /Easy Apply/i.test(tail),
    });
  }
  const total = Number((htmlText(h).match(/(\d[\d,]*)\s+jobs?\s+in\s+/i) || [])[1]?.replace(/,/g, '') || 0);
  return { jobs: out.length ? out : parseJsonLdJobs(h, { source: 'naukrigulf', base: NAUKRIGULF_BASE, now }), total, challenge: false };
}

/** The server's HTML is a single-page-app shell (empty #root + splash, no job links): the cards are drawn by the page's
 * own script, so a plain fetch never sees them and the list must be read in the warm-up tab. Not an empty list. */
export function isNaukrigulfShell(html) {
  const h = String(html || '');
  return /<div[^>]*\bid="root"/.test(h) && /\bid="splScrn"|naukimg\.com\/s\/\d+\/\d+\/j\/main\./.test(h) && !/-jid-\d{12}/.test(h);
}

/** In-page extractor for the warm-up tab: the outer HTML of each result card (anchored on the "-jid-" job link). */
export function scrapeNaukrigulfInPage() {
  const items = [];
  document.querySelectorAll('a[href*="-jid-"]').forEach((a) => {
    const card = a.closest('.srp-tuple,[class*="tuple"],article,li') || a.parentElement;
    if (!card || items.some((x) => x.url === a.href)) return;
    items.push({ url: a.href, html: card.outerHTML });
  });
  // done: the list finished loading (cards drawn, or the page's own "no jobs" / "0 jobs" line)
  const done = items.length > 0 || /\b0 jobs\b|no (?:matching )?jobs found|لا توجد وظائف/i.test((document.body && document.body.innerText) || '');
  return { items, done, challenge: /Access Denied|px-captcha|Just a moment/i.test(document.title) };
}
/** Items from scrapeNaukrigulfInPage() → jobs (same shape as parseNaukrigulf). */
export function naukrigulfItemsToJobs(items = [], opts = {}) { return parseNaukrigulf(items.map((x) => x.html).join('\n'), opts).jobs; }
