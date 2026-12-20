// Wazifati AI – Bayt.com city listings. Cloudflare answers "Just a moment…" to any fetch without the user's own
// cf_clearance cookie, so Bayt only works from the extension with credentials:'include' (the user's cookies, same IP and
// user agent) and, when that still gets the challenge, the inactive-tab warm-up + in-page scrape (INTEGRATION.md).
// URLs (live, Dec 2026): /en/saudi-arabia/jobs/jobs-in-jeddah/ (571), jobs-in-mecca (Makkah; jobs-in-makkah is a 404),
// date filter ?filters[jb_last_modification_date_interval][]=1|2|3 = 30 days | 7 days | 24 h (no 15-day option, so
// fetch the 30-day list and cut locally), pages &page=2, 30 cards a page.
// Card (accessibility tree): h2 > a[href=/en/saudi-arabia/jobs/<slug>-<id>/] title, company a[href=/en/company/…] or
// text, "Summary: …", location links jobs-in-<city>/, optional "SAR 11,250 - SAR 15,000", posted "2 hours ago".
import { htmlText, one, absUrl, parseDate, resolveCity, isChallengePage, parseJsonLdJobs } from './common.js';

export const BAYT_BASE = 'https://www.bayt.com';
const SLUG = { jeddah: 'jeddah', makkah: 'mecca', taif: 'taif' };
export const BAYT_INTERVAL = { 30: 1, 7: 2, 1: 3 };
export function baytUrl({ city = 'jeddah', page = 1, days = 15, lang = 'en' } = {}) {
  const iv = days <= 1 ? 3 : days <= 7 ? 2 : 1;
  return `${BAYT_BASE}/${lang}/saudi-arabia/jobs/jobs-in-${SLUG[city] || city}/?filters%5Bjb_last_modification_date_interval%5D%5B%5D=${iv}${page > 1 ? `&page=${page}` : ''}`;
}

const JOB_A = /<h2\b[^>]*>\s*<a\b[^>]*href="((?:https?:\/\/www\.bayt\.com)?\/(?:en|ar)\/[a-z-]+\/jobs\/[^"]*?-(\d{5,})\/?)"[^>]*>([\s\S]*?)<\/a>/gi;
/** Parse a Bayt results page → { jobs, total, challenge }. */
export function parseBayt(html, { now = new Date(), status = 200 } = {}) {
  const h = String(html || '');
  if (isChallengePage(h, status)) return { jobs: [], total: 0, challenge: true };
  const anchors = [...h.matchAll(JOB_A)];
  const out = []; const seen = new Set();
  for (let i = 0; i < anchors.length; i++) {
    const a = anchors[i];
    if (seen.has(a[2])) continue;
    seen.add(a[2]);
    // card: from the start of the element that holds this h2 (data-job-id when present) to the next card's h2
    const djid = h.lastIndexOf('data-job-id', a.index);
    const startIdx = Math.max(djid > -1 ? h.lastIndexOf('<', djid) : -1, h.lastIndexOf('<li', a.index), a.index - 1500, i ? anchors[i - 1].index + anchors[i - 1][0].length : 0);
    const end = i + 1 < anchors.length ? anchors[i + 1].index : Math.min(h.length, a.index + 6000);
    const card = h.slice(startIdx, end);
    const title = one(a[3]);
    const compA = card.match(/<a\b[^>]*href="[^"]*\/(?:en|ar)\/company\/[^"]+"[^>]*>([\s\S]*?)<\/a>/i);
    const text = htmlText(card).split('\n').map((l) => l.trim()).filter(Boolean);
    const ti = text.findIndex((l) => l === title);
    const company = compA ? one(compA[1]) : (text[ti + 1] && !/^Summary:|ago$|Easy Apply/i.test(text[ti + 1]) ? text[ti + 1] : '');
    const cityLinks = [...card.matchAll(/href="[^"]*\/jobs\/jobs-in-([a-z-]+)\/?"[^>]*>([\s\S]*?)<\/a>/gi)].map((x) => one(x[2])).filter(Boolean);
    const location = cityLinks.length ? `${[...new Set(cityLinks)].join(', ')}${/saudi/i.test(cityLinks.join(' ')) ? '' : ', Saudi Arabia'}` : '';
    const posted = ([...text.join('\n').matchAll(/\d+\+?\s+(?:minutes?|hours?|days?|weeks?|months?)\s+ago|\byesterday\b|\btoday\b|\bjust now\b|منذ\s+[^\n]{2,15}|(?:^|\n)(?:أمس|اليوم)(?=\n|$)/gi)].pop() || [''])[0].trim();
    const snippet = (text.find((l) => /^Summary:/i.test(l)) || '').replace(/^Summary:\s*/i, '');
    const where = resolveCity({ text: title, location });
    out.push({
      id: `bt:${a[2]}`, title, company, location, url: absUrl(a[1], BAYT_BASE), date: parseDate(posted, now), remote: /remote|عن بعد/i.test(`${title} ${location}`),
      salary: (text.join(' ').match(/SAR\s?[\d,]+(?:\s*-\s*SAR\s?[\d,]+)?/) || [])[0] || '', snippet: snippet.slice(0, 400), source: 'bayt', host: 'bayt.com',
      city: where.city, cities: where.cities, otherCities: where.others.length ? where.others : undefined, easyApply: /Easy Apply/i.test(card),
    });
  }
  const total = Number((htmlText(h).match(/(\d[\d,]*)\s+jobs?\s+found/i) || [])[1]?.replace(/,/g, '') || 0);
  return { jobs: out.length ? out : parseJsonLdJobs(h, { source: 'bayt', base: BAYT_BASE, now }), total, challenge: false };
}

/** In-page extractor for the warm-up tab (no markup assumptions beyond the job-link pattern). */
export function scrapeBaytInPage() {
  const items = [];
  document.querySelectorAll('h2 a[href*="/jobs/"]').forEach((a) => {
    if (!/-\d{5,}\/?$/.test(a.getAttribute('href') || '')) return;
    const card = a.closest('li,[data-job-id],article') || a.parentElement.parentElement;
    items.push({ url: a.href, title: a.innerText.trim(), html: card ? card.outerHTML : a.outerHTML });
  });
  return { items, challenge: /Just a moment|cf-chl/i.test(document.title + document.documentElement.innerHTML.slice(0, 3000)) };
}
/** Items from scrapeBaytInPage() → jobs. */
export function baytItemsToJobs(items = [], opts = {}) { return parseBayt(items.map((x) => x.html).join('\n'), opts).jobs; }
