// Wazifati AI – combine the local fill with a prepared application from Wazifati cloud (only when the user connected).
// Used by the side panel, the popup and the keyboard shortcut. Falls back to the local profile on any cloud problem.
import { isConnected, getCloud, hasHostPermission, prepared, planFromPrepared, fetchResume, syncEvents } from './cloud.js';
import { isBlockedUrl } from './urls.js';

/**
 * Returns {profile, answers, resume, cloud} for fillTab. `cloud` describes what happened:
 *   {state:'off'}                        not connected → local fill only
 *   {state:'error', code}                backend unreachable / revoked → local fill only
 *   {state:'none', status}               no prepared application for this URL → local fill
 *   {state:'ready'|'needs_info', ...}    prepared application used
 *   {state:'blocked'} / {state:'already_submitted'}  → do not fill
 */
export async function planFill(tab, profile, answers, { withResume = true } = {}) {
  const base = { profile, answers, resume: null, cloud: { state: 'off' } };
  if (!tab || !tab.url || !/^https?:/.test(tab.url) || isBlockedUrl(tab.url)) return base;
  if (!(await isConnected())) return base;
  const c = await getCloud();
  if (!(await hasHostPermission(c.baseUrl))) return { ...base, cloud: { state: 'error', code: 'no_permission' } };
  let res;
  try { res = await prepared(tab.url); } catch (e) { return { ...base, cloud: { state: 'error', code: e.code || 'network' } }; }
  const plan = planFromPrepared(res, profile, answers);
  if (plan.block) return { ...base, cloud: { state: 'blocked' } };
  if (plan.status === 'already_submitted') return { ...base, cloud: { state: 'already_submitted', job: plan.job } };
  if (!plan.use) return { ...base, cloud: { state: 'none', status: plan.status } };
  let resume = null;
  if (withResume && plan.resume) { try { resume = await fetchResume(plan.resume); } catch (_) { resume = null; } }
  return {
    profile: plan.profile, answers: plan.answers, resume,
    cloud: { state: plan.status, applicationId: plan.applicationId, job: plan.job, cloudAnswers: plan.cloudAnswers, needsUser: plan.needsUser, resume: !!resume },
  };
}

/** Best-effort report to the backend after a fill (never blocks the user). */
export async function reportFilled(tab, cloud, res) {
  if (!cloud || !['ready', 'needs_info'].includes(cloud.state) || !res || !res.ok) return false;
  try { await syncEvents([{ type: 'filled', url: tab.url, application_id: cloud.applicationId || null }]); return true; } catch (_) { return false; }
}

/** The user pressed "I submitted it" – recorded only on their word; Wazifati never submits. */
export async function reportSubmitted(url, applicationId) {
  return syncEvents([{ type: 'submitted', url, application_id: applicationId || null, confirmation: '' }]);
}

/**
 * One entry point for every "Fill" button: plan (cloud or local) → fill the tab → report.
 * Returns fillTab's result plus `cloud` (see planFill). Never submits anything.
 */
export async function smartFill(fillTab, tab, profile, answers, opts = {}) {
  const plan = await planFill(tab, profile, answers, { withResume: opts.withResume !== false });
  if (plan.cloud.state === 'blocked') return { ok: false, blocked: true, cloud: plan.cloud };
  if (plan.cloud.state === 'already_submitted') return { ok: false, alreadySubmitted: true, cloud: plan.cloud };
  const res = await fillTab(tab, plan.profile, { ...opts, answers: plan.answers, resume: plan.resume });
  res.cloud = plan.cloud;
  if (res.ok) reportFilled(tab, plan.cloud, res).catch(() => {});
  return res;
}
