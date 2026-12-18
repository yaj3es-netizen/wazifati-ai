// Wazifati AI – daily "new jobs match you" nudge (pure helpers; the service worker does the fetch + notification).
import { fetchBoards, planFetches } from './jobs.js';
import { filterAndRank } from './match.js';

export const NUDGE_ALARM = 'wazifati-daily-nudge';
export const SEEN_CAP = 3000;
export const NUDGE_MIN_SCORE = 40;

/** Jobs in `ranked` whose id/url has not been seen before. */
export function newMatches(ranked, seen = [], minScore = NUDGE_MIN_SCORE) {
  const s = new Set(seen);
  return (ranked || []).filter((j) => (j.match?.score ?? 0) >= minScore && !j.match?.senior && !s.has(j.id || j.url));
}

export function updateSeen(seen = [], ranked = []) {
  const merged = [...new Set([...(ranked || []).map((j) => j.id || j.url), ...seen])];
  return merged.slice(0, SEEN_CAP);
}

/** Minutes until the next 10:00 local time (nudges arrive in the morning, not at install time). */
export function minutesUntil(hour = 10, now = new Date()) {
  const next = new Date(now);
  next.setHours(hour, 0, 0, 0);
  if (next <= now) next.setDate(next.getDate() + 1);
  return Math.max(1, Math.round((next - now) / 60000));
}

/** Fetch boards and compute new matches for the stored keywords/locations. */
export async function computeNudge({ boards, keywords, skills, locations, seen, fetchImpl }) {
  const active = (keywords || []).filter((k) => k.on);
  if (!active.length) return { count: 0, top: [], seen, skipped: 'no-keywords' };
  const plan = planFetches(boards, locations);
  const res = await fetchBoards(plan, { concurrency: 4, fetchImpl });
  const ranked = filterAndRank(res.flatMap((r) => r.jobs || []), { keywords: active, skills: skills || [], locations });
  const fresh = newMatches(ranked, seen);
  return { count: fresh.length, top: fresh.slice(0, 3), seen: updateSeen(seen, ranked), total: ranked.length };
}
