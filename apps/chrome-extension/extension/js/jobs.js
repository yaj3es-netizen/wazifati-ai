// Wazifati AI – live job fetching from PUBLIC company job-board APIs (Greenhouse, Lever, SmartRecruiters).
// Only official public JSON endpoints are used. No job-board site (LinkedIn, Indeed, Bayt…) is ever fetched or scraped.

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
};

/** Parse a user-entered board: "greenhouse:stripe", a board URL, or a bare token (defaults greenhouse). */
export function parseBoardInput(input) {
  const s = String(input || '').trim();
  if (!s) return null;
  let m = s.match(/^(greenhouse|lever|smartrecruiters)\s*[:/]\s*([A-Za-z0-9_.-]+)$/i);
  if (m) return { provider: m[1].toLowerCase(), token: m[2], name: m[2] };
  m = s.match(/greenhouse\.io\/(?:v1\/boards\/)?([A-Za-z0-9_.-]+)/i);
  if (m && !/^(embed|v1)$/i.test(m[1])) return { provider: 'greenhouse', token: m[1], name: m[1] };
  m = s.match(/lever\.co\/(?:v0\/postings\/)?([A-Za-z0-9_.-]+)/i);
  if (m) return { provider: 'lever', token: m[1], name: m[1] };
  m = s.match(/smartrecruiters\.com\/(?:v1\/companies\/)?([A-Za-z0-9_.-]+)/i);
  if (m) return { provider: 'smartrecruiters', token: m[1], name: m[1] };
  if (/^[A-Za-z0-9_.-]+$/.test(s)) return { provider: 'greenhouse', token: s, name: s };
  return null;
}

async function fetchJson(url, { timeoutMs = 15000, fetchImpl = globalThis.fetch } = {}) {
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctl ? setTimeout(() => ctl.abort(), timeoutMs) : null;
  try {
    const res = await fetchImpl(url, { signal: ctl?.signal, credentials: 'omit', headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally { if (timer) clearTimeout(timer); }
}

/** Fetch & normalise one board. Returns {board, jobs, error}. */
export async function fetchBoard(board, opts = {}) {
  const p = PROVIDERS[board.provider];
  if (!p) return { board, jobs: [], error: 'unknown provider' };
  try {
    const data = await fetchJson(p.url(board.token, { ...opts, ...(board.opts || {}) }), opts);
    return { board, jobs: p.normalize(data, board).filter((j) => j.url && j.title) };
  } catch (e) {
    return { board, jobs: [], error: e.name === 'AbortError' ? 'timeout' : e.message };
  }
}

/** Fetch many boards with limited concurrency; calls onProgress(done, total). */
export async function fetchBoards(boards, { concurrency = 6, perProvider = { smartrecruiters: 2, greenhouse: 3, lever: 3 }, onProgress, ...opts } = {}) {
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
    if (b.provider === 'smartrecruiters') {
      for (const cc of ccs) plan.push({ ...b, opts: { country: cc } });
      if (wantsUnfiltered) plan.push({ ...b });
    } else plan.push(b);
  }
  return plan;
}
