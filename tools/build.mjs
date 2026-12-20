// Builds dist/wazifati-ai-<version>.zip from extension/ (manifest at zip root) + dist/SHA256SUMS.txt, then validates the zip.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const ext = path.join(root, 'extension');
const { version } = JSON.parse(fs.readFileSync(path.join(ext, 'manifest.json'), 'utf8'));
const dist = path.join(root, 'dist');
fs.mkdirSync(dist, { recursive: true });
const zip = path.join(dist, `wazifati-ai-${version}.zip`);
fs.rmSync(zip, { force: true });
// fixed timestamps for reproducible zips
const files = [];
(function walk(d) { for (const f of fs.readdirSync(d).sort()) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (!/(^\.|\.map$|~$)/.test(f)) files.push(path.relative(ext, p)); } })(ext);
const stamp = new Date('2026-12-16T00:00:00Z');
for (const f of files) fs.utimesSync(path.join(ext, f), stamp, stamp);
execFileSync('zip', ['-X', '-9', '-q', zip, ...files], { cwd: ext });
const listing = execFileSync('unzip', ['-Z1', zip]).toString().trim().split('\n');
const size = fs.statSync(zip).size;
const problems = [];
if (!listing.includes('manifest.json')) problems.push('manifest.json not at zip root');
if (listing.some((f) => /^(tests|node_modules|tools|store)\//.test(f) || /\.(map|md)$/.test(f))) problems.push('dev files inside zip');
for (const need of ['js/local/local.js', 'js/local/common.js', 'js/local-search.js', 'js/translit.js', 'background.js', 'sidepanel.html', 'content/autofill.js', 'content/textmatch.js', 'js/ai.js', 'js/answers.js', 'js/kit.js', 'js/nudge.js', 'lib/pdfjs/pdf.min.mjs', 'lib/pdfjs/pdf.worker.min.mjs', 'lib/mammoth.browser.min.js', '_locales/en/messages.json', '_locales/ar/messages.json', 'data/keywords.json', 'data/boards.json', 'icons/icon128.png', 'privacy.html', 'help.html', 'onboarding.html', 'dashboard.html', 'js/dashboard.js', 'js/stats.js', 'js/dom.js', 'css/dashboard.css', 'icons/lucide.svg', 'js/sprite.js', 'js/icons.js', 'licenses/lucide-1.94.0-LICENSE.txt']) if (!listing.includes(need)) problems.push(`missing ${need}`);
if (size > 2 * 1024 * 1024) problems.push(`zip too large: ${size}`);
const sha = crypto.createHash('sha256').update(fs.readFileSync(zip)).digest('hex');
// one line per released zip (older releases stay listed)
const sums = fs.readdirSync(dist).filter((f) => /^wazifati-ai-\d+\.\d+\.\d+\.zip$/.test(f)).sort().map((f) => `${crypto.createHash('sha256').update(fs.readFileSync(path.join(dist, f))).digest('hex')}  ${f}`);
fs.writeFileSync(path.join(dist, 'SHA256SUMS.txt'), sums.join('\n') + '\n');
console.log(JSON.stringify({ zip: path.relative(root, zip), files: listing.length, bytes: size, sha256: sha, problems }, null, 2));
if (problems.length) process.exit(1);
