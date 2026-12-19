// Wazifati AI – Mourjan (mourjan.com) classifieds: job vacancies by city, Arabic and English listings.
// List pages are plain server HTML (no WAF from a normal fetch): one <article class="al" data-uid> per ad,
// title in h3 a, text in p.ad-snippet, date in <time datetime>. Pages: /sa/<city>/jobs/vacancies/[en/][<n>/].
// Makkah's slug on Mourjan is "mecca" (/sa/makkah/ answers 404).
import { htmlText, one, attr, absUrl, parseDate, resolveCity, cityFromSlug, withinDays, cutoffMs, DEFAULT_DAYS } from './common.js';

export const MOURJAN_BASE = 'https://www.mourjan.com';
export const MOURJAN_SLUG = { makkah: 'mecca', jeddah: 'jeddah', taif: 'taif' };
/** Categories under /jobs/vacancies/ that are not jobs (business partnership offers). */
export const MOURJAN_SKIP = new Set(['partnership']);

/** URL of one Mourjan vacancies page. lang 'ar' (default, 40 ads/page) or 'en' (fewer, English-only ads). */
export function mourjanUrl({ city = 'jeddah', lang = 'ar', page = 1 } = {}) {
  const slug = MOURJAN_SLUG[city] || city;
  return `${MOURJAN_BASE}/sa/${slug}/jobs/vacancies/${lang === 'en' ? 'en/' : ''}${page > 1 ? `${page}/` : ''}`;
}

/**
 * Parse a Mourjan list page → jobs. Each job: id mj:<adId>, title, snippet, date, city (strict), category, premium.
 * Premium (pinned) ads are kept – their date is the last bump – but flagged so callers can tell them apart.
 */
export function parseMourjan(html, { now = new Date(), base = MOURJAN_BASE, keepSkipped = false } = {}) {
  const out = [];
  const parts = String(html || '').split(/<article\b(?=[^>]*\bclass="al\b)/i).slice(1);
  for (const raw of parts) {
    const art = raw.split(/<\/article>/i)[0];
    const open = art.slice(0, art.indexOf('>') + 1);
    // English ads: <h3><a>title</a></h3><p class="ad-snippet">text</p>. Arabic ads often have no h3: the link wraps the
    // first words of the snippet, which then doubles as the title.
    const pSnip = (art.match(/<p\b[^>]*class="ad-snippet"[^>]*>([\s\S]*?)<\/p>/i) || [])[1] || '';
    const a = art.match(/<h3[^>]*>\s*<a\b([^>]*)>([\s\S]*?)<\/a>/i) || pSnip.match(/<a\b([^>]*)>([\s\S]*?)<\/a>/i);
    if (!a) continue;
    const href = attr(a[1], 'href');
    const url = absUrl(href, base);
    const path = href.match(/\/([a-z]{2})\/([a-z-]+)\/([a-z0-9-]+)\/vacancies\/(?:(en)\/)?(\d+)\/?/i);
    const adId = (path && path[5]) || (art.match(/class="widget"[^>]*id="(\d+)"/) || [])[1];
    if (!adId) continue;
    const category = path ? path[3] : '';
    if (MOURJAN_SKIP.has(category) && !keepSkipped) continue;
    const title = one(a[2]);
    const snippet = htmlText(pSnip).replace(/\s+/g, ' ');
    const dt = attr((art.match(/<time\b[^>]*>/i) || [''])[0], 'datetime');
    const declared = cityFromSlug(path && path[2]);
    const where = resolveCity({ text: `${title}\n${snippet}`, declared });
    out.push({
      id: `mj:${adId}`, title, company: '', location: declared ? declared[0].toUpperCase() + declared.slice(1) : '', url, date: parseDate(dt, now),
      remote: where.remote, salary: '', snippet: snippet.slice(0, 600), source: 'mourjan', host: 'mourjan.com',
      city: where.city, cities: where.cities, otherCities: where.others.length ? where.others : undefined, category, premium: /data-premuim=["']?1/i.test(open) || /data-premium=["']?1/i.test(open), lang: path && path[4] ? 'en' : 'ar',
    });
  }
  return out;
}

/** URL of the next list page when the page links to it ('' on the last page). */
export function mourjanNextUrl(html, { city = 'jeddah', lang = 'ar', page = 1 } = {}) {
  const next = mourjanUrl({ city, lang, page: page + 1 });
  const rel = next.replace(MOURJAN_BASE, '');
  const h = String(html || '');
  return h.includes(`href="${rel}"`) || h.includes(`href="${next}"`) ? next : '';
}

/**
 * Fetch one city (both languages by default) page by page until the oldest non-premium ad is older than the cutoff.
 * Returns { jobs (deduped by ad id, within `days`), pages, requests, errors, stoppedBy }.
 */
export async function fetchMourjan({ city = 'jeddah', langs = ['ar', 'en'], days = DEFAULT_DAYS, maxPages = 25, gapMs = 700, fetchImpl = globalThis.fetch, now = new Date() } = {}) {
  const byId = new Map(); let pages = 0, requests = 0, errors = 0; const stoppedBy = {};
  const cut = cutoffMs(days, now.getTime());
  for (const lang of langs) {
    for (let page = 1; page <= maxPages; page++) {
      if (requests) await new Promise((r) => setTimeout(r, gapMs));
      requests++;
      let html;
      try { const res = await fetchImpl(mourjanUrl({ city, lang, page }), { credentials: 'omit', headers: { Accept: 'text/html' } }); if (!res.ok) { errors++; stoppedBy[lang] = `HTTP ${res.status}`; break; } html = await res.text(); } catch (e) { errors++; stoppedBy[lang] = e.message; break; }
      pages++;
      const found = parseMourjan(html, { now, keepSkipped: true });
      if (!found.length) { stoppedBy[lang] = 'empty'; break; }
      for (const j of found) if (!MOURJAN_SKIP.has(j.category) && withinDays(j, days, { now: now.getTime() }) && !byId.has(j.id)) byId.set(j.id, j);
      const regular = found.filter((j) => !j.premium && j.date);
      const oldest = regular.length ? Math.min(...regular.map((j) => new Date(j.date).getTime())) : Infinity;
      if (oldest < cut) { stoppedBy[lang] = 'cutoff'; break; }
      if (page === maxPages) stoppedBy[lang] = 'maxPages';
    }
  }
  return { jobs: [...byId.values()], pages, requests, errors, stoppedBy };
}
