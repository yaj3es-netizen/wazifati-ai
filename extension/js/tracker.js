// Wazifati – application tracker model: dedupe, status, follow-ups, CSV/JSON import/export (pure; unit-tested).
import { t } from './i18n.js';

export const STATUSES = ['saved', 'applied', 'interview', 'offer', 'rejected'];
const TRACKING = /^(utm_|gh_src|gh_jid|lever-|source$|ref$|refid$|trk|src$|fbclid|gclid)/i;

export function normalizeUrl(url) {
  try {
    const u = new URL(String(url).trim());
    u.hash = '';
    u.hostname = u.hostname.toLowerCase().replace(/^www\./, '');
    for (const k of [...u.searchParams.keys()]) if (TRACKING.test(k)) u.searchParams.delete(k);
    let s = u.toString();
    if (s.endsWith('/') && u.pathname !== '/') s = s.slice(0, -1);
    return s.replace(/\/\?/, '?');
  } catch (_) {
    return String(url || '').trim().toLowerCase();
  }
}

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/** A tracked job's title for display ("Untitled role" in the UI language when it has none). */
export function jobTitle(j, lang) {
  const s = String((j && j.title) || '').trim();
  return s && s !== 'Untitled role' ? s : t('untitledRole', {}, lang);
}

export function makeEntry(job, now = new Date()) {
  const iso = now.toISOString();
  return {
    id: job.id && !String(job.id).includes(':') ? job.id : uid(),
    title: String(job.title || '').trim(), // shown as "Untitled role" in the UI language when empty (i18n jobTitle)
    company: String(job.company || '').trim(),
    location: String(job.location || '').trim(),
    url: String(job.url || '').trim(),
    source: job.source || 'manual',
    status: STATUSES.includes(job.status) ? job.status : 'saved',
    matchScore: job.match?.score ?? job.matchScore ?? '',
    notes: job.notes || '',
    contactName: job.contactName || '',
    contactEmail: job.contactEmail || job.contact?.emails?.[0] || '',
    contactPhone: job.contactPhone || job.contact?.phones?.[0] || '',
    postedAt: job.date || job.postedAt || '',
    salary: job.salary || '',
    savedAt: job.savedAt || iso,
    appliedAt: job.appliedAt || (job.status === 'applied' ? iso : ''),
    followUpAt: job.followUpAt || '',
    lastContactAt: job.lastContactAt || '',
    lastContactVia: job.lastContactVia || '',
    updatedAt: iso,
  };
}

/** Add a job unless one with the same (normalised) URL – or same title+company when no URL – exists. */
export function addJob(list, job, now = new Date()) {
  const key = job.url ? normalizeUrl(job.url) : '';
  const existing = list.find((j) => (key && j.url && normalizeUrl(j.url) === key)
    || (!key && !j.url && j.title.toLowerCase() === String(job.title || '').toLowerCase() && j.company.toLowerCase() === String(job.company || '').toLowerCase()));
  if (existing) return { list, added: false, entry: existing };
  const entry = makeEntry(job, now);
  return { list: [entry, ...list], added: true, entry };
}

export function isTracked(list, url) {
  const key = normalizeUrl(url);
  return list.some((j) => j.url && normalizeUrl(j.url) === key);
}

/** Change status; stamps appliedAt and schedules a follow-up `reminderDays` after applying. */
export function setStatus(list, id, status, { now = new Date(), reminderDays = 7 } = {}) {
  return list.map((j) => {
    if (j.id !== id) return j;
    const out = { ...j, status, updatedAt: now.toISOString() };
    if (status === 'applied' && !j.appliedAt) out.appliedAt = now.toISOString();
    if (status === 'applied' && !j.followUpAt && reminderDays > 0) out.followUpAt = new Date(now.getTime() + reminderDays * 864e5).toISOString();
    if (['offer', 'rejected'].includes(status)) out.followUpAt = '';
    return out;
  });
}

export function updateJob(list, id, patch, now = new Date()) {
  return list.map((j) => (j.id === id ? { ...j, ...patch, updatedAt: now.toISOString() } : j));
}

export function removeJob(list, id) { return list.filter((j) => j.id !== id); }

export function dueFollowUps(list, now = new Date()) {
  return list.filter((j) => j.followUpAt && new Date(j.followUpAt) <= now && !['offer', 'rejected'].includes(j.status) && !j.followUpDone);
}

export function appliedOn(list, day = new Date()) {
  const d = day.toISOString().slice(0, 10);
  return list.filter((j) => (j.appliedAt || '').slice(0, 10) === d).length;
}

export function countsByStatus(list) {
  const c = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  list.forEach((j) => { c[j.status] = (c[j.status] || 0) + 1; });
  return c;
}

// ---------- CSV ----------
export const CSV_FIELDS = ['title', 'company', 'location', 'url', 'status', 'source', 'matchScore', 'savedAt', 'appliedAt', 'followUpAt', 'contactName', 'contactEmail', 'contactPhone', 'lastContactAt', 'notes'];

function csvCell(v) {
  let s = v === undefined || v === null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // prevent spreadsheet formula injection
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCSV(list) {
  const rows = [CSV_FIELDS.join(',')];
  for (const j of list) rows.push(CSV_FIELDS.map((f) => csvCell(j[f])).join(','));
  return '\uFEFF' + rows.join('\r\n') + '\r\n'; // BOM so Excel opens Arabic correctly
}

export function parseCSV(text) {
  const s = String(text || '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) {
      if (ch === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

export function fromCSV(text) {
  const rows = parseCSV(text);
  if (!rows.length) return [];
  const head = rows[0].map((h) => h.trim());
  return rows.slice(1).map((r) => {
    const o = {};
    head.forEach((h, i) => { let v = r[i] ?? ''; if (/^'[=+\-@]/.test(v)) v = v.slice(1); o[h] = v; });
    return o;
  }).filter((o) => o.title || o.url);
}

/** Merge imported entries (from JSON or CSV) into the list with dedupe. Returns {list, added, skipped}. */
export function mergeImport(list, entries, now = new Date()) {
  let out = list, added = 0, skipped = 0;
  for (const e of entries) {
    const r = addJob(out, { ...e, id: undefined }, now);
    out = r.list; r.added ? added++ : skipped++;
  }
  return { list: out, added, skipped };
}
