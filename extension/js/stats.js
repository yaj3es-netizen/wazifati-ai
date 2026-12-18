// Wazifati AI – dashboard numbers (pure functions; unit-tested in Node). Everything is computed from the local tracker.
import { STATUSES, dueFollowUps } from './tracker.js';

const DAY = 864e5;
const REACHED = { saved: 0, applied: 1, interview: 2, offer: 3, rejected: 1 };

/** Did this entry get as far as an application? (applied, interview, offer, or rejected after applying) */
export const hasApplied = (j) => !!j.appliedAt || ['applied', 'interview', 'offer'].includes(j.status) || (j.status === 'rejected' && !!j.appliedAt);

/** Headline numbers. responseRate = share of applications that got any answer (interview, offer or rejection). */
export function kpis(list = [], now = new Date()) {
  const applied = list.filter(hasApplied);
  const interviews = list.filter((j) => REACHED[j.status] >= 2).length;
  const offers = list.filter((j) => j.status === 'offer').length;
  const answered = applied.filter((j) => ['interview', 'offer', 'rejected'].includes(j.status)).length;
  const weekAgo = now.getTime() - 7 * DAY;
  return {
    total: list.length,
    saved: list.filter((j) => j.status === 'saved').length,
    applied: applied.length,
    interviews,
    offers,
    responseRate: applied.length ? Math.round((answered / applied.length) * 100) : 0,
    appliedThisWeek: applied.filter((j) => j.appliedAt && new Date(j.appliedAt).getTime() > weekAgo && new Date(j.appliedAt) <= now).length,
    followUpsDue: dueFollowUps(list, now).length,
  };
}

/** Entries grouped by status (pipeline columns), newest activity first. */
export function pipeline(list = []) {
  const cols = Object.fromEntries(STATUSES.map((s) => [s, []]));
  for (const j of list) (cols[j.status] || cols.saved).push(j);
  for (const s of STATUSES) cols[s].sort((a, b) => String(b.updatedAt || b.savedAt || '').localeCompare(String(a.updatedAt || a.savedAt || '')));
  return cols;
}

/** Start of the (local) week containing `d`. weekStart 0 = Sunday (Saudi/GCC work week), 1 = Monday. */
export function startOfWeek(d, weekStart = 0) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diff = (x.getDay() - weekStart + 7) % 7;
  x.setDate(x.getDate() - diff);
  return x;
}

/** Applications per week for the last `weeks` weeks (oldest first): [{ start: Date, count }]. */
export function weeklyApplications(list = [], { weeks = 8, now = new Date(), weekStart = 0 } = {}) {
  const thisWeek = startOfWeek(now, weekStart);
  const out = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const start = new Date(thisWeek);
    start.setDate(start.getDate() - i * 7);
    out.push({ start, count: 0 });
  }
  const first = out[0].start.getTime();
  for (const j of list) {
    if (!j.appliedAt) continue;
    const t = new Date(j.appliedAt);
    if (Number.isNaN(t.getTime()) || t.getTime() < first || t > now) continue;
    const ws = startOfWeek(t, weekStart).getTime();
    const slot = out.find((w) => w.start.getTime() === ws);
    if (slot) slot.count++;
  }
  return out;
}

/** Follow-ups that are due now, and the ones coming in the next `days` days. */
export function followUps(list = [], { now = new Date(), days = 7 } = {}) {
  const due = dueFollowUps(list, now).sort((a, b) => String(a.followUpAt).localeCompare(String(b.followUpAt)));
  const until = now.getTime() + days * DAY;
  const upcoming = list.filter((j) => j.followUpAt && !j.followUpDone && !['offer', 'rejected'].includes(j.status) && new Date(j.followUpAt) > now && new Date(j.followUpAt).getTime() <= until)
    .sort((a, b) => String(a.followUpAt).localeCompare(String(b.followUpAt)));
  return { due, upcoming };
}

/** Best cached matches that are not yet in the tracker (and not senior roles). */
export function topMatches(ranked = [], tracked = [], n = 8, normalize = (u) => u) {
  const have = new Set(tracked.filter((j) => j.url).map((j) => normalize(j.url)));
  return ranked.filter((j) => j && j.url && !j.match?.senior && !have.has(normalize(j.url))).slice(0, n);
}
