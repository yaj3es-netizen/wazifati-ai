// Wazifati – live job fetching from PUBLIC company job-board APIs (Greenhouse, Lever, SmartRecruiters, Ashby, Workable,
// Recruitee). Only official public JSON endpoints are used. Other sources (LinkedIn public search, remote APIs, web search)
// live in sources.js.

export const PROVIDERS = {
  greenhouse: {
    label: 'Greenhouse',
    url: (t) => `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(t)}/jobs`,
    normalize: (data, board) => (data.jobs || []).map((j) => ({
      id: `gh:${board.token}:${j.id}`,
      title: j.title || '',
      company: j.company_name || board.name || board.token,
      location: j.location?.name || '',
      url: j.absolute_url,
      date: j.first_published || j.updated_at || '',
      remote: /remote/i.test(j.location?.name || ''),
      source: 'greenhouse',
    })),
  },
  lever: {
    label: 'Lever',
    url: (t) => `https://api.lever.co/v0/postings/${encodeURIComponent(t)}?mode=json`,
    normalize: (data, board) => (Array.isArray(data) ? data : []).map((j) => ({
      id: `lv:${board.token}:${j.id}`,
      title: j.text || '',
      company: board.name || board.token,
      location: [j.categories?.location, ...(j.categories?.allLocations || [])].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(' / '),
      country: (j.country || '').toLowerCase(),
      department: j.categories?.team || j.categories?.department || '',
      url: j.hostedUrl,
      date: j.createdAt ? new Date(j.createdAt).toISOString() : '',
      remote: j.workplaceType === 'remote' || /remote/i.test(j.categories?.location || ''),
      snippet: (j.descriptionPlain || '').slice(0, 700),
      source: 'lever',
    })),
  },
  smartrecruiters: {
    label: 'SmartRecruiters',
    url: (t, opts = {}) => `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(t)}/postings?limit=100${opts.country ? `&country=${encodeURIComponent(opts.country)}` : ''}${opts.q ? `&q=${encodeURIComponent(opts.q)}` : ''}`,
    normalize: (data, board) => (data.content || []).map((j) => ({
      id: `sr:${board.token}:${j.id}`,
      title: j.name || '',
      company: j.company?.name || board.name || board.token,
      location: (j.location?.fullLocation || [j.location?.city, j.location?.country].filter(Boolean).join(', ')).replace(/(\s*,\s*)+/g, ', ').replace(/^, |, $/g, ''),
      country: (j.location?.country || '').toLowerCase(),
      department: j.function?.label || j.department?.label || '',
      url: `https://jobs.smartrecruiters.com/${encodeURIComponent(j.company?.identifier || board.token)}/${j.id}`,
      date: j.releasedDate || '',
      remote: !!j.location?.remote,
      snippet: [j.experienceLevel?.label, j.typeOfEmployment?.label, ...(j.customField || []).map((c) => c.valueLabel)].filter(Boolean).join(' · '),
      source: 'smartrecruiters',
    })),
  },
  ashby: {
    label: 'Ashby',
    url: (t) => `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(t)}?includeCompensation=true`,
    normalize: (data, board) => (data.jobs || []).filter((j) => j.isListed !== false).map((j) => {
      const locs = [j.location, ...(j.secondaryLocations || []).map((x) => x.location)].filter(Boolean);
      const addr = j.address?.postalAddress || {};
      return {
        id: `ab:${board.token}:${j.id}`, title: j.title || '', company: board.name || board.token,
        location: [...new Set(locs)].join('; ') || [addr.addressLocality, addr.addressRegion, addr.addressCountry].filter(Boolean).join(', '),
        department: j.department || j.team || '', url: j.jobUrl, date: j.publishedAt || '', remote: !!j.isRemote || j.workplaceType === 'Remote',
        salary: j.compensation?.compensationTierSummary || j.compensation?.scrapeableCompensationSalarySummary || '',
        snippet: String(j.descriptionPlain || '').slice(0, 700), source: 'ashby',
      };
    }),
  },
  workable: {
    label: 'Workable',
    url: (t) => `https://apply.workable.com/api/v1/widget/accounts/${encodeURIComponent(t)}`,
    normalize: (data, board) => (data.jobs || []).map((j) => {
      const locs = (j.locations && j.locations.length ? j.locations : [j]).map((l) => [l.city, l.region || l.state, l.country].filter(Boolean).join(', ')).filter(Boolean);
      return {
        id: `wk:${board.token}:${j.shortcode || j.code || j.url}`, title: j.title || '', company: data.name || board.name || board.token,
        location: [...new Set(locs)].join('; '), country: (j.locations?.[0]?.countryCode || '').toLowerCase(), department: j.department || j.function || '',
        url: j.url || j.shortlink || (j.shortcode ? `https://apply.workable.com/${board.token}/j/${j.shortcode}/` : ''), date: j.published_on || j.created_at || '',
        remote: !!j.telecommuting, snippet: [j.employment_type, j.experience, j.function].filter(Boolean).join(' · '), source: 'workable',
      };
    }),
  },
  recruitee: {
    label: 'Recruitee',
    url: (t) => `https://${encodeURIComponent(t)}.recruitee.com/api/offers/`,
    normalize: (data, board) => (data.offers || []).map((j) => ({
      id: `rc:${board.token}:${j.id}`, title: j.title || '', company: j.company_name || board.name || board.token,
      location: (j.locations || []).map((l) => l.name).filter(Boolean).join('; ') || j.location || [j.city, j.country].filter(Boolean).join(', '),
      country: (j.country_code || '').toLowerCase(), department: j.department || '', url: j.careers_url, date: (j.published_at || '').replace(' UTC', 'Z').replace(' ', 'T'),
      remote: !!j.remote, salary: j.salary?.min ? `${j.salary.currency || ''} ${j.salary.min}–${j.salary.max || j.salary.min} / ${j.salary.period || ''}`.trim() : '',
      snippet: String(j.description || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 700), source: 'recruitee',
    })),
  },
  workday: {
    label: 'Workday',
    // token "host/tenant/site", e.g. "jll.wd1/jll/jllcareers" (the public career site's own JSON search, filtered to Saudi Arabia)
    fetch: async (board, opts = {}) => {
      const [host, tenant, site] = String(board.token).split('/');
      const url = `https://${host}.myworkdayjobs.com/wday/cxs/${tenant}/${site}/jobs`;
      const facets = board.facet ? [board.facet] : ['locationCountry', 'Country', 'Location_Country'];
      const out = [];
      for (const facet of facets) {
        let ok = false;
        for (let offset = 0; offset < 60; offset += 20) {
          const data = await fetchJson(url, { ...opts, method: 'POST', body: { appliedFacets: { [facet]: [WORKDAY_SA] }, limit: 20, offset, searchText: '' } }).catch((e) => { if (/HTTP 4(00|22)/.test(e.message)) return null; throw e; });
          if (!data) break;
          ok = true;
          const posts = data.jobPostings || [];
          out.push(...posts.map((j) => ({
            id: `wd:${tenant}:${j.bulletFields?.[0] || j.externalPath}`, title: j.title || '', company: board.name || tenant,
            location: j.locationsText && !/^\d+ Locations$/i.test(j.locationsText) ? j.locationsText : 'Saudi Arabia', country: 'sa',
            url: `https://${host}.myworkdayjobs.com/en-US/${site}${j.externalPath || ''}`, date: workdayDate(j.postedOn, opts.now), remote: /remote/i.test(j.remoteType || ''), source: 'workday',
          })));
          if (posts.length < 20 || offset + 20 >= (data.total || 0)) break;
        }
        if (ok) break;
      }
      return out;
    },
  },
};

const WORKDAY_SA = '50423b5190ad49bb89e94cd58dfaad69'; // Workday's id for Saudi Arabia (the same on every tenant)
/** "Posted Today" / "Posted Yesterday" / "Posted 3 Days Ago" / "Posted 30+ Days Ago" → ISO date. */
export function workdayDate(posted, now = Date.now()) {
  const s = String(posted || '').toLowerCase();
  if (!s) return '';
  if (/today/.test(s)) return new Date(now).toISOString();
  if (/yesterday/.test(s)) return new Date(now - 864e5).toISOString();
  const m = s.match(/(\d+)\+?\s*days?/);
  if (m) return new Date(now - (Number(m[1]) + (/\+/.test(s) ? 1 : 0)) * 864e5).toISOString();
  return '';
}

/** Parse a user-entered board: "greenhouse:stripe", a board URL, or a bare token (defaults greenhouse). */
export function parseBoardInput(input) {
  const s = String(input || '').trim();
  if (!s) return null;
  let m = s.match(/^(greenhouse|lever|smartrecruiters|ashby|workable|recruitee)\s*[:/]\s*([A-Za-z0-9_.-]+)$/i);
  if (m) return { provider: m[1].toLowerCase(), token: m[2], name: m[2] };
  m = s.match(/greenhouse\.io\/(?:v1\/boards\/)?([A-Za-z0-9_.-]+)/i);
  if (m && !/^(embed|v1)$/i.test(m[1])) return { provider: 'greenhouse', token: m[1], name: m[1] };
  m = s.match(/lever\.co\/(?:v0\/postings\/)?([A-Za-z0-9_.-]+)/i);
  if (m) return { provider: 'lever', token: m[1], name: m[1] };
  m = s.match(/smartrecruiters\.com\/(?:v1\/companies\/)?([A-Za-z0-9_.-]+)/i);
  if (m) return { provider: 'smartrecruiters', token: m[1], name: m[1] };
  m = s.match(/ashbyhq\.com\/(?:posting-api\/job-board\/)?([A-Za-z0-9_.-]+)/i);
  if (m) return { provider: 'ashby', token: m[1], name: m[1] };
  m = s.match(/apply\.workable\.com\/(?:api\/v1\/widget\/accounts\/)?([A-Za-z0-9_.-]+)/i);
  if (m && m[1] !== 'j') return { provider: 'workable', token: m[1], name: m[1] };
  m = s.match(/^https?:\/\/([A-Za-z0-9-]+)\.recruitee\.com/i);
  if (m) return { provider: 'recruitee', token: m[1], name: m[1] };
  if (/^[A-Za-z0-9_.-]+$/.test(s)) return { provider: 'greenhouse', token: s, name: s };
  return null;
}

async function fetchJson(url, { timeoutMs = 15000, fetchImpl = globalThis.fetch, ...opts } = {}) {
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctl ? setTimeout(() => ctl.abort(), timeoutMs) : null;
  try {
    const init = { signal: ctl?.signal, credentials: 'omit', headers: { Accept: 'application/json' } };
    if (opts.method === 'POST') { init.method = 'POST'; init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(opts.body || {}); }
    const res = await fetchImpl(url, init);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally { if (timer) clearTimeout(timer); }
}

/** Fetch & normalise one board. Returns {board, jobs, error}. */
export async function fetchBoard(board, opts = {}) {
  const p = PROVIDERS[board.provider];
  if (!p) return { board, jobs: [], error: 'unknown provider' };
  try {
    if (p.fetch) return { board, jobs: (await p.fetch(board, opts)).filter((j) => j.url && j.title) };
    const data = await fetchJson(p.url(board.token, { ...opts, ...(board.opts || {}) }), opts);
    return { board, jobs: p.normalize(data, board).filter((j) => j.url && j.title) };
  } catch (e) {
    return { board, jobs: [], error: e.name === 'AbortError' ? 'timeout' : e.message };
  }
}

/** Fetch many boards with limited concurrency; calls onProgress(done, total). */
export async function fetchBoards(boards, { concurrency = 6, perProvider = { smartrecruiters: 2, greenhouse: 3, lever: 3, ashby: 2, workable: 1, recruitee: 2, workday: 1 }, onProgress, ...opts } = {}) {
  const results = new Array(boards.length);
  const active = {};
  let next = 0, done = 0;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  async function worker() {
    while (next < boards.length) {
      const i = next++;
      const prov = boards[i].provider;
      // Be polite to public APIs: cap parallel requests per provider (avoids HTTP 429 rate limits).
      while ((active[prov] || 0) >= (perProvider[prov] || concurrency)) await wait(60);
      active[prov] = (active[prov] || 0) + 1;
      try { results[i] = await fetchBoard(boards[i], opts); } finally { active[prov]--; }
      done++;
      onProgress && onProgress(done, boards.length, results[i]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, boards.length) }, worker));
  return results;
}

/**
 * Plan fetches: SmartRecruiters supports a server-side country filter, so query it once per chosen GCC country
 * (plus once unfiltered when no country / Remote is chosen). Other providers return all postings in one call.
 */
export function planFetches(boards, locations = []) {
  const ccs = [...new Set((locations || []).map((l) => l.cc).filter(Boolean))].slice(0, 4);
  const wantsUnfiltered = !ccs.length || (locations || []).some((l) => l.id === 'remote');
  const plan = [];
  for (const b of boards) {
    if (b.provider === 'workday') { if (!ccs.length || ccs.includes('sa')) plan.push(b); continue; }
    if (b.provider === 'smartrecruiters') {
      for (const cc of ccs) plan.push({ ...b, opts: { country: cc } });
      if (wantsUnfiltered) plan.push({ ...b });
    } else plan.push(b);
  }
  return plan;
}
