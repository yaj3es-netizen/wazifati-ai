// Wazifati AI – search-link builders. These only build URLs that open in a new tab; Wazifati AI never reads or automates these sites.
import { hasArabic } from './parser.js';

const COUNTRY = {
  sa: { name: 'Saudi Arabia', slug: 'saudi-arabia', indeed: 'sa', gt: 'saudi-arabia' },
  ae: { name: 'United Arab Emirates', slug: 'uae', indeed: 'ae', gt: 'uae' },
  qa: { name: 'Qatar', slug: 'qatar', indeed: 'qa', gt: 'qatar' },
  kw: { name: 'Kuwait', slug: 'kuwait', indeed: 'kw', gt: 'kuwait' },
  bh: { name: 'Bahrain', slug: 'bahrain', indeed: 'bh', gt: 'bahrain' },
  om: { name: 'Oman', slug: 'oman', indeed: 'om', gt: 'oman' },
};

export const slugify = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .replace(/&/g, ' and ').replace(/[^a-z0-9\u0600-\u06FF]+/g, '-').replace(/^-+|-+$/g, '');

/**
 * Resolve a location (from dictionary locations or free text) into parts.
 * @param {{en:string, cc?:string, id?:string}|string|null} loc
 */
export function resolveLocation(loc) {
  if (!loc) return { city: '', cc: 'sa', remote: false, label: 'Saudi Arabia' };
  if (typeof loc === 'string') loc = { en: loc, id: slugify(loc) };
  const remote = loc.id === 'remote' || /remote|عن بعد/i.test(loc.en || '');
  const cc = loc.cc || 'sa';
  const country = COUNTRY[cc] || COUNTRY.sa;
  const isCountry = !remote && (loc.en === country.name || loc.id === 'saudi');
  const city = remote || isCountry ? '' : loc.en;
  return { city, cc: COUNTRY[cc] ? cc : 'sa', remote, label: remote ? 'Remote' : city ? `${city}, ${country.name}` : country.name };
}

const enc = encodeURIComponent;

/** Build search URLs for every supported board. `englishTerm` is used where boards only understand English slugs. */
export function buildSearchUrls(keyword, location, englishTerm) {
  const kw = String(keyword || '').trim();
  const en = String(englishTerm || kw).trim();
  const { city, cc, remote, label } = resolveLocation(location);
  const c = COUNTRY[cc];
  const latinKw = hasArabic(kw) ? en : kw;
  const where = remote ? c.name : label;
  const urls = {
    linkedin: `https://www.linkedin.com/jobs/search/?keywords=${enc(kw)}&location=${enc(where)}${remote ? '&f_WT=2' : ''}`,
    indeed: `https://${c.indeed}.indeed.com/jobs?q=${enc(kw)}&l=${enc(remote ? 'Remote' : city || c.name)}`,
    bayt: hasArabic(kw)
      ? `https://www.bayt.com/ar/${c.slug}/jobs/?q=${enc(kw)}`
      : `https://www.bayt.com/en/${c.slug}/jobs/${slugify(kw)}-jobs${city ? `-in-${slugify(city)}` : ''}/`,
    gulftalent: `https://www.gulftalent.com/${c.gt}/jobs/${city ? `${slugify(city)}/` : ''}title/${slugify(latinKw)}`,
    naukrigulf: `https://www.naukrigulf.com/${slugify(latinKw)}-jobs-in-${slugify(city || c.name)}`,
    google: `https://www.google.com/search?q=${enc(`${kw} ${remote ? 'remote ' : ''}jobs ${remote ? '' : city || c.name}`.replace(/\s+/g, ' ').trim())}&ibp=htl;jobs`,
    jadarat: 'https://jadarat.sa/ExploreJobs?JobTab=1',
  };
  return urls;
}

export const BOARD_LABELS = {
  linkedin: 'LinkedIn Jobs', indeed: 'Indeed', bayt: 'Bayt', gulftalent: 'GulfTalent', naukrigulf: 'Naukrigulf', google: 'Google Jobs', jadarat: 'Jadarat جدارات',
};

/** Domains Wazifati AI must never automate (autofill refuses to run here). */
export const BLOCKED_HOSTS = [/(^|\.)linkedin\.com$/i, /(^|\.)indeed\.[a-z.]+$/i, /(^|\.)bayt\.com$/i, /(^|\.)gulftalent\.com$/i, /(^|\.)naukrigulf\.com$/i, /(^|\.)jadarat\.sa$/i, /(^|\.)hrsd\.gov\.sa$/i];

export function isBlockedUrl(url) {
  try {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol)) return true;
    return BLOCKED_HOSTS.some((re) => re.test(u.hostname));
  } catch (_) { return true; }
}

/** Mail / WhatsApp helpers – these only OPEN a compose screen; the user presses Send. */
export function gmailComposeUrl({ to = '', subject = '', body = '' }) {
  return `https://mail.google.com/mail/?view=cm&fs=1&to=${enc(to)}&su=${enc(subject)}&body=${enc(body)}`;
}
export function mailtoUrl({ to = '', subject = '', body = '' }) {
  return `mailto:${enc(to).replace(/%40/g, '@')}?subject=${enc(subject)}&body=${enc(body)}`;
}
export function whatsappUrl(text, phone = '') {
  const p = String(phone || '').replace(/\D/g, '');
  return `https://wa.me/${p}?text=${enc(text)}`;
}
