// Re-verifies every starter board in extension/data/boards.json against the live public API (HTTP 200 + ≥1 job).
import fs from 'node:fs';
import path from 'node:path';
import { fetchBoards } from '../extension/js/jobs.js';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const { boards } = JSON.parse(fs.readFileSync(path.join(root, 'extension/data/boards.json'), 'utf8'));
const res = await fetchBoards(boards, { concurrency: 4 });
const bad = res.filter((r) => r.error || !r.jobs.length);
for (const r of res) console.log(`${r.error || !r.jobs.length ? 'BAD ' : 'OK  '} ${r.board.provider}:${r.board.token} ${r.error || r.jobs.length + ' jobs'}`);
console.log(`\n${res.length - bad.length}/${res.length} boards OK`);
process.exit(bad.length ? 1 : 0);
