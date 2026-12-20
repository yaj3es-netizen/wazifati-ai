// Wazifati AI – one search across every source: company boards (Greenhouse, Lever, SmartRecruiters, Ashby, Workable,
// Recruitee), LinkedIn's public job search, remote-job APIs and (when a runner is given) web search dorks + hiring posts.
// Results are merged, de-duplicated and ranked strictly for one city (match.js → rankForCity).
import { fetchBoards, planFetches } from './jobs.js';
import { runLinkedinPlan, fetchRemoteApis, buildDorks, resultsToJobs } from './sources.js';
import { rankForCity, sourceBreakdown, fieldWords } from './match.js';
import { cityById, cityIdOf, boardLocationName } from './places.js';
import { fetchLocalCached, LOCAL_CITIES, LOCAL_MAX_DAYS } from './local-search.js';
import { LINKEDIN_GEO } from './local/linkedin-geo.js';

/** LinkedIn geoId for a city (Makkah, Jeddah, Taif), or 0. The province id is only used for nearby places without their own. */
const geoOf = (id) => LINKEDIN_GEO[id] || 0;

/** Pick the search terms: the user's active keywords, English first, plus up to 2 Arabic ones. */
export function searchTerms(keywords = [], max = 10) {
  const terms = keywords.map((k) => (typeof k === 'string' ? k : k.term)).filter(Boolean);
  const en = terms.filter((x) => !/[\u0600-\u06FF]/.test(x));
  const ar = terms.filter((x) => /[\u0600-\u06FF]/.test(x));
  return [...new Set([...en.slice(0, Math.max(1, max - 3)), ...ar.slice(0, 3)])].slice(0, max);
}

/**
 * LinkedIn plan for one city: a full sweep of the city (no keyword), the user's terms in the city (used when the sweep
 * is cut short), the terms in up to 2 nearby cities when "nearby" is on, and remote roles open to Saudi Arabia.
 */
export function linkedinPlan({ city = null, nearby = false, remote = true, terms = [] } = {}) {
  const sweep = []; const cityTerms = []; const rest = [];
  const en = terms.filter((x) => !/[\u0600-\u06FF]/.test(x));
  if (city) {
    const loc = boardLocationName(city.id);
    const geoId = geoOf(city.id);
    sweep.push({ keyword: '', location: loc, pages: 30, geoId });
    terms.forEach((k) => cityTerms.push({ keyword: k, location: loc, pages: 2, geoId }));
    // nearby cities are big (Jeddah has thousands of postings): the user's titles plus broad field words ("IT", "data")
    const fw = new Set(fieldWords(en));
    const broad = ['it', 'data', 'software', 'developer', 'analytics', 'network', 'cyber', 'accounting', 'finance', 'marketing', 'sales', 'hr', 'nurse', 'engineer']
      .filter((w) => fw.has(w)).map((w) => (w === 'it' ? 'IT' : w === 'hr' ? 'HR' : w)).slice(0, 4);
    // a nearby place with its own geoId uses it; one without (Rabigh near Jeddah) uses the Makkah province id
    const nearGeo = (n) => geoOf(n) || (geoId ? LINKEDIN_GEO.makkahProvince : 0);
    if (nearby) city.near.slice(0, 2).forEach((n, ci) => [...en.slice(0, ci ? 3 : 6), ...broad.slice(0, ci ? 2 : 4)].forEach((k) => rest.push({ keyword: k, location: boardLocationName(n), pages: broad.includes(k) ? 4 : 2, geoId: nearGeo(n) })));
  }
  if (remote && en.length) en.slice(0, 4).forEach((k) => rest.push({ keyword: k, location: city ? (city.cc === 'sa' ? 'Saudi Arabia' : boardLocationName(city.id)) : 'Saudi Arabia', pages: 2, remote: true }));
  return { sweep, cityTerms, rest };
}

/**
 * Run a full search. opts:
 *   boards, cityId, nearby, remote, remoteScope, days, keywords (objects or strings), skills, exclude, level,
 *   sources: { boards, linkedin, remoteApis, web, mourjan, telegram, tanqeeb, naukrigulf, bayt } (booleans; bayt defaults to
 *   off), dorkRunner(queries) → [{q, kind, results}], localWarmup(url, kind) (side panel only; null in the background, so
 *   alerts never open tabs), localStore ({ get, set }, default chrome.storage.local), boardCache (Map), fetchImpl,
 *   onProgress({ stage, done, total })
 * Returns { ranked, raw, bySource, rawBySource, dropped, errors, linkedin, web }.
 */
export async function runSearch(opts = {}) {
  const { boards = [], cityId = '', nearby = false, remote = true, remoteScope = 'any', days = 15, keywords = [], skills = [], exclude = [], level = 'any', sources = {}, dorkRunner, boardCache, fetchImpl, onProgress = () => {}, linkedinGapMs, localWarmup = null, localStore, localGapMs, telegramChannels, now = Date.now() } = opts;
  const use = { boards: true, linkedin: true, remoteApis: true, web: true, mourjan: true, telegram: true, tanqeeb: true, naukrigulf: true, bayt: false, ...sources };
  const city = cityById(cityIdOf(cityId));
  const terms = searchTerms(keywords);
  const raw = [];
  const errors = {};
  const tasks = [];

  if (use.boards && boards.length) {
    tasks.push((async () => {
      const plan = planFetches(boards, city ? [{ cc: city.cc }] : []);
      const key = (b) => `${b.provider}:${b.token}:${b.opts?.country || ''}`;
      const fresh = Date.now() - 30 * 60e3;
      const cached = boardCache ? plan.filter((b) => (boardCache.get(key(b))?.at || 0) > fresh) : [];
      const todo = plan.filter((b) => !cached.includes(b));
      const got = await fetchBoards(todo, { concurrency: 6, fetchImpl, onProgress: (d) => onProgress({ stage: 'boards', done: d + cached.length, total: plan.length }) });
      got.forEach((r, i) => { if (!r.error && boardCache) boardCache.set(key(todo[i]), { at: Date.now(), result: r }); });
      const all = [...cached.map((b) => boardCache.get(key(b)).result), ...got];
      errors.boards = all.filter((r) => r.error).length;
      errors.boardsOk = all.length - errors.boards;
      errors.byProvider = {};
      all.forEach((r) => { const k = r.board?.provider || '?'; const e = (errors.byProvider[k] ||= { ok: 0, failed: 0, jobs: 0 }); if (r.error) e.failed++; else { e.ok++; e.jobs += r.jobs.length; } });
      all.forEach((r) => raw.push(...r.jobs));
    })());
  }

  let linkedin = null;
  if (use.linkedin && (city || (remote && terms.length))) {
    tasks.push((async () => {
      const plan = linkedinPlan({ city, nearby, remote, terms });
      const prog = (d, t) => onProgress({ stage: 'linkedin', done: d, total: t });
      const opts = { days, gapMs: linkedinGapMs ?? 1000, lanes: 2, fetchImpl, onProgress: prog };
      // 1) every posting in the city (a city has hundreds, not thousands, in 15 days) → relevance is decided locally
      const first = await runLinkedinPlan(plan.sweep, { ...opts, maxRequests: 30 });
      // 2) targeted keyword searches: in the city only when the sweep was cut short, plus nearby cities and remote
      const more = [...(first.items.some((i) => i.capped) ? plan.cityTerms : []), ...plan.rest];
      const second = more.length ? await runLinkedinPlan(more, { ...opts, maxRequests: 60 }) : { jobs: [], requests: 0, errors: 0, throttled: 0, ok: 0, items: [] };
      linkedin = { jobs: [...first.jobs, ...second.jobs], requests: first.requests + second.requests, errors: first.errors + second.errors, throttled: first.throttled + second.throttled, ok: first.ok + second.ok, items: [...first.items, ...second.items] };
      raw.push(...linkedin.jobs);
    })());
  }

  if (use.remoteApis && remote) {
    tasks.push((async () => {
      const res = await fetchRemoteApis({ keywords: terms, fetchImpl });
      errors.remoteApis = res.filter((r) => r.error).length;
      errors.remoteOk = res.length - errors.remoteApis;
      res.forEach((r) => raw.push(...r.jobs));
      onProgress({ stage: 'remote', done: 1, total: 1 });
    })());
  }

  // Makkah, Jeddah, Taif: classifieds (Mourjan), public Telegram channels, Tanqeeb, Naukrigulf and (opt-in) Bayt
  let local = null;
  if (city && LOCAL_CITIES.includes(city.id) && (use.mourjan || use.telegram || use.tanqeeb || use.naukrigulf || use.bayt)) {
    tasks.push((async () => {
      try {
        const r = await fetchLocalCached({
          cityId: city.id, nearby, days: Math.min(days, LOCAL_MAX_DAYS), now: new Date(now), fetchImpl, warmup: typeof localWarmup === 'function' ? localWarmup : null,
          sources: { mourjan: use.mourjan, telegram: use.telegram, tanqeeb: use.tanqeeb, naukrigulf: use.naukrigulf, bayt: use.bayt },
          ...(localStore ? { store: localStore } : {}), ...(Number.isFinite(localGapMs) ? { gapMs: localGapMs } : {}), telegramChannels,
          onProgress: ({ stage }) => onProgress({ stage: 'local', done: 1, total: 1, source: stage }),
        });
        errors.local = r.bySource; // per source: { jobs, requests, status } – shown in the source status line
        local = r.bySource;
        raw.push(...r.jobs);
      } catch (e) { errors.local = { error: e.message }; }
    })());
  }

  let web = null;
  if (use.web && typeof dorkRunner === 'function' && terms.length) {
    tasks.push((async () => {
      const dorks = buildDorks({ roles: terms, city: city ? { en: city.en, ar: city.ar, searchNames: city.id === 'makkah' ? ['Mecca'] : city.id === 'madinah' ? ['Medina'] : [] } : {}, days });
      try {
        const runs = await dorkRunner(dorks);
        web = { queries: dorks.length, results: 0, blocked: runs.some((r) => r.blocked) };
        for (const r of runs) {
          const jobs = resultsToJobs(r.results || [], { kind: r.kind });
          // a hiring post that names the city counts as being in that city
          jobs.forEach((j) => { if (city && j.source === 'social' && new RegExp(`${city.en}|${city.ar.split(' ')[0]}|mecca|makkah|مكه`, 'i').test(`${j.title} ${j.snippet}`)) j.locMention = city.id; if (city && !j.location && j.source === 'web' && new RegExp(city.en, 'i').test(j.snippet)) j.location = city.en; });
          web.results += jobs.length;
          raw.push(...jobs);
        }
      } catch (e) { web = { queries: dorks.length, results: 0, error: e.message }; }
    })());
  }

  await Promise.all(tasks);
  onProgress({ stage: 'rank', done: 0, total: 1 });
  const { ranked, dropped } = rankForCity(raw, { cityId: city?.id || '', nearby, remote, remoteScope, days, keywords, skills, exclude, level, now });
  const rawBySource = {};
  raw.forEach((j) => { rawBySource[j.source] = (rawBySource[j.source] || 0) + 1; });
  // how many sources answered at all (an empty answer counts; a network error or 5xx does not)
  const localOk = local ? Object.values(local).filter((x) => x && typeof x === 'object' && x.jobs > 0).length : 0;
  const answered = (errors.boardsOk || 0) + (linkedin?.ok || 0) + (errors.remoteOk || 0) + (web && web.results > 0 ? 1 : 0) + localOk;
  return { answered, local, ranked, raw, bySource: sourceBreakdown(ranked), rawBySource, dropped, errors, linkedin: linkedin && { requests: linkedin.requests, throttled: linkedin.throttled, errors: linkedin.errors, queries: linkedin.items.map((i) => `${i.keyword || '*'} @ ${i.geoId ? `geo ${i.geoId}` : i.location}: ${i.found}${i.capped ? '+' : ''}`) }, web, terms };
}
