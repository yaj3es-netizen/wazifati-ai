// Live search check (real network) with the Makkah fixture CV (tests/fixtures/cv-makkah.txt) through the real pipeline:
// parse CV → keywords → every source → strict ranking. Usage: NODE_USE_ENV_PROXY=1 node tools/live-search.mjs [cityId] [--nearby]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { runSearch } from '../extension/js/search.js';
import { parseCvText } from '../extension/js/parser.js';
import { expandKeywords } from '../extension/js/keywords.js';
const dict = JSON.parse(readFileSync(new URL('../extension/data/keywords.json', import.meta.url)));
const boards = JSON.parse(readFileSync(new URL('../extension/data/boards.json', import.meta.url))).boards;
const cityId = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'makkah';
const nearby = process.argv.includes('--nearby');
const profile = parseCvText(readFileSync(new URL('../tests/fixtures/cv-makkah.txt', import.meta.url), 'utf8'), dict);
const keywords = expandKeywords(profile, dict).keywords.slice(0, 16).map((k) => ({ ...k, on: true }));
// Node's default User-Agent ("node") is throttled by LinkedIn/Workday at once; the extension sends Chrome's own UA.
const UA = 'Mozilla/5.0 (X11; Linux aarch64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const fetchImpl = (url, init = {}) => fetch(url, { ...init, headers: { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9', ...(init.headers || {}) } });
const t0 = Date.now();
const r = await runSearch({ boards, cityId, nearby, remote: true, remoteScope: 'any', days: 15, keywords, skills: profile.skills || [], level: 'any', fetchImpl, onProgress: (p) => process.stderr.write(`\r${p.stage} ${p.done}/${p.total}   `) });
const out = {
  at: new Date().toISOString(), cityId, nearby, seconds: Math.round((Date.now() - t0) / 1000), terms: r.terms, keywords: keywords.map((k) => k.term), total: r.ranked.length, bySource: r.bySource,
  byWhere: r.ranked.reduce((m, j) => ((m[j.match.where] = (m[j.match.where] || 0) + 1), m), {}), rawBySource: r.rawBySource, dropped: r.dropped, errors: r.errors, linkedin: r.linkedin,
  jobs: r.ranked.map((j) => `${j.match.score} ${j.match.where.padEnd(6)} ${j.source.padEnd(13)} ${(j.date || '').slice(0, 10)} ${j.title} · ${j.company} · ${j.location}`),
};
mkdirSync(new URL('../test-output/', import.meta.url), { recursive: true });
writeFileSync(new URL(`../test-output/live-${cityId}${nearby ? '-nearby' : ''}.json`, import.meta.url), JSON.stringify(out, null, 2));
writeFileSync(new URL(`../test-output/live-${cityId}${nearby ? '-nearby' : ''}-raw.json`, import.meta.url), JSON.stringify(r.raw.filter((j) => ['linkedin', 'workday', 'web', 'social'].includes(j.source)).map((j) => `${j.source} | ${j.query ?? ''} | ${j.title} | ${j.company} | ${j.location} | ${(j.date || '').slice(0, 10)}`), null, 1));
console.log(JSON.stringify(out, null, 1));
