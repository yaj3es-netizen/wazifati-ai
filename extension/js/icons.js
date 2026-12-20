// Wazifati AI – Lucide icons (ISC, https://lucide.dev) from the local sprite icons/lucide.svg, which js/sprite.js (generated
// from it) puts into each page; references are same-document ("#i-" + name), never to the external file. The sprite holds only the
// icons in use (tools/make-icons.mjs finds icon() and ic() calls with a literal name, and sprite references), so any name used in JS is written
// through icon() or ic(). Icons are decorative (aria-hidden); the control around them carries the label.
const NS = 'http://www.w3.org/2000/svg';
export const SPRITE = '';
/** Marks a string as an icon name for the sprite builder. */
export const ic = (name) => name;
/** Directional icons: mirrored in right-to-left layouts (css: [dir=rtl] .flip). */
export const FLIP = new Set([ic('chevron-left'), ic('chevron-right'), ic('external-link'), ic('send')]);

export function icon(name, size = 16, cls = '') {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', ['ic', FLIP.has(name) ? 'flip' : '', cls].filter(Boolean).join(' '));
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const use = document.createElementNS(NS, 'use');
  use.setAttribute('href', `${SPRITE}#i-${name}`);
  svg.append(use);
  return svg;
}

/** Application status → icon. */
export const STATUS_ICON = { saved: ic('bookmark'), applied: ic('send'), interview: ic('calendar-clock'), offer: ic('award'), rejected: ic('circle-x') };

/**
 * Source marks: a small favicon-style badge with the site's initial and a colour (no copied logos). Sources without a
 * brand (web search, hiring posts, saved pages) get an icon instead.
 */
export const SOURCE_MARK = {
  linkedin: ['in', '#0a66c2'], greenhouse: ['G', '#24a47f'], lever: ['L', '#3d4451'], smartrecruiters: ['S', '#7a43b6'], ashby: ['A', '#4f46e5'],
  workable: ['W', '#0f9d9a'], recruitee: ['R', '#2563eb'], workday: ['W', '#e7790f'],
  mourjan: ['M', '#d9480f'], telegram: ['T', '#229ed9'], tanqeeb: ['T', '#0e7c66'], naukrigulf: ['N', '#334a9c'], bayt: ['B', '#d6262f'],
  indeed: ['i', '#2557a7'], gulftalent: ['G', '#00818a'], google: ['G', '#4285f4'], jadarat: ['J', '#0b8a4a'],
  remotive: ['R', '#2d6cdf'], himalayas: ['H', '#5a49e3'], jobicy: ['J', '#0d9488'], remoteok: ['R', '#db2777'], workingnomads: ['W', '#ca8a04'],
};
export const SOURCE_ICON = { web: ic('search'), social: ic('megaphone'), manual: ic('pencil'), page: ic('file-text') };

/** A source badge element: <span class="smark" style="--c:…">in</span> or an icon badge. */
export function sourceMark(source, label = '') {
  const m = SOURCE_MARK[source];
  const el = document.createElement('span');
  el.className = `smark${m ? '' : ' smark-ic'}`;
  el.setAttribute('aria-hidden', 'true');
  if (m) { el.textContent = m[0]; el.style.setProperty('--c', m[1]); }
  else el.append(icon(SOURCE_ICON[source] || ic('globe'), 11));
  if (label) el.title = label;
  return el;
}
