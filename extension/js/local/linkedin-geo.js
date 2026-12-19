// Wazifati AI – LinkedIn public (logged-out) job search by geoId instead of a free-text location. geoIds pin the city
// (the "location=Mecca" text search drifts to all of Saudi Arabia). Same jobs-guest endpoint and card markup as
// parseLinkedin() in sources.js; this module adds strict city detection on the card's location line.
import { one, htmlText, parseDate, resolveCity } from './common.js';

export const LINKEDIN_GEO = { makkahProvince: 100955028, jeddah: 102141819, makkah: 102270457, taif: 104028027 };

/** One page (10 cards) of the guest search. days → f_TPR=r<seconds> (15 days = r1296000). */
export function linkedinGeoUrl({ geoId, keyword = '', days = 15, start = 0 } = {}) {
  const p = new URLSearchParams({ keywords: keyword, geoId: String(geoId), f_TPR: `r${Math.max(1, Math.round(days)) * 86400}`, start: String(start) });
  return `https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?${p}`;
}

/** Parse guest-search cards → jobs with city (strict, from "Jeddah, Makkah, Saudi Arabia"). */
export function parseLinkedinGeo(html, { now = new Date() } = {}) {
  const out = [];
  for (const c of String(html || '').split(/<li[\s>]/).slice(1)) {
    const id = (c.match(/jobPosting:(\d+)/) || [])[1];
    let url = (c.match(/class="base-card__full-link[^"]*"[^>]*href="([^"]+)"/) || c.match(/href="(https:\/\/[a-z.]*linkedin\.com\/jobs\/view\/[^"]+)"/) || [])[1];
    const title = one((c.match(/base-search-card__title[^>]*>([\s\S]*?)<\/h3>/) || [])[1]);
    const company = one((c.match(/base-search-card__subtitle[^>]*>([\s\S]*?)<\/h4>/) || [])[1]);
    const location = one((c.match(/job-search-card__location[^>]*>([\s\S]*?)<\/span>/) || [])[1]);
    const date = (c.match(/<time[^>]*datetime="([^"]+)"/) || [])[1] || '';
    const salary = one((c.match(/job-search-card__salary-info[^>]*>([\s\S]*?)<\/span>/) || [])[1]);
    if (!title || !(url || id)) continue;
    url = url ? htmlText(url).split('?')[0] : `https://www.linkedin.com/jobs/view/${id}/`;
    const where = resolveCity({ text: title, location });
    out.push({ id: `li:${id || url}`, title, company, location, url, date: parseDate(date, now), remote: /remote|عن بعد/i.test(`${title} ${location}`), salary, snippet: '', source: 'linkedin', host: 'linkedin.com', city: where.city, cities: where.cities, otherCities: where.others.length ? where.others : undefined });
  }
  return out;
}
