// Builds dist/wazifati-extension-<version>.zip from extension/ (manifest at zip root) + dist/SHA256SUMS.txt, then validates it.
//
// Operator configuration: config/extension.config.json (backendUrl, dashboardUrl, googleClientId, googleAuthUrl) is
// written into extension/config.json before zipping. Environment overrides for CI:
//   WAZIFATI_BACKEND_URL, WAZIFATI_DASHBOARD_URL, WAZIFATI_GOOGLE_CLIENT_ID
// The zip is reproducible: sorted file list, fixed timestamps, `zip -X` (no extra attributes).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const ext = path.join(root, 'extension');
const { version } = JSON.parse(fs.readFileSync(path.join(ext, 'manifest.json'), 'utf8'));
const dist = path.join(root, 'dist');
fs.mkdirSync(dist, { recursive: true });
const problems = [];

// ---- operator config → extension/config.json
const cfgFile = path.join(root, 'config/extension.config.json');
const src = fs.existsSync(cfgFile) ? JSON.parse(fs.readFileSync(cfgFile, 'utf8')) : {};
const cfg = {
  backendUrl: process.env.WAZIFATI_BACKEND_URL ?? src.backendUrl ?? '',
  dashboardUrl: process.env.WAZIFATI_DASHBOARD_URL ?? src.dashboardUrl ?? '',
  googleClientId: process.env.WAZIFATI_GOOGLE_CLIENT_ID ?? src.googleClientId ?? '',
  googleAuthUrl: src.googleAuthUrl || 'https://accounts.google.com/o/oauth2/v2/auth',
};
for (const k of ['backendUrl', 'dashboardUrl']) {
  const v = cfg[k];
  if (!v) continue;
  try {
    const u = new URL(v);
    const local = /^(localhost|127\.0\.0\.1)$/.test(u.hostname);
    if (!(u.protocol === 'https:' || (u.protocol === 'http:' && local))) problems.push(`${k} must be https:// (http only for localhost): ${v}`);
    cfg[k] = `${u.protocol}//${u.host}${u.pathname.replace(/\/+$/, '').replace(/\/api$/i, '')}`;
  } catch (_) { problems.push(`${k} is not a URL: ${v}`); }
}
if (!/^https:\/\/accounts\.google\.com\//.test(cfg.googleAuthUrl)) problems.push('googleAuthUrl must be the Google OAuth endpoint');
if (/secret/i.test(JSON.stringify(src))) problems.push('config must not contain secrets (only the public OAuth client id)');
fs.writeFileSync(path.join(ext, 'config.json'), JSON.stringify(cfg, null, 2) + '\n');

// ---- zip
const zip = path.join(dist, `wazifati-extension-${version}.zip`);
fs.rmSync(zip, { force: true });
const files = [];
(function walk(d) { for (const f of fs.readdirSync(d).sort()) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (!/(^\.|\.map$|~$|\.md$)/.test(f)) files.push(path.relative(ext, p)); } })(ext);
const stamp = new Date('2026-12-18T00:00:00Z');
for (const f of files) fs.utimesSync(path.join(ext, f), stamp, stamp);
execFileSync('zip', ['-X', '-9', '-q', zip, ...files], { cwd: ext, env: { ...process.env, TZ: 'UTC' } });

// ---- validate
const listing = execFileSync('unzip', ['-Z1', zip]).toString().trim().split('\n');
const size = fs.statSync(zip).size;
if (!listing.includes('manifest.json')) problems.push('manifest.json not at zip root');
if (listing.some((f) => /^(tests|node_modules|tools|store|config|dist)\//.test(f) || /\.(map|md|mjs\.map)$/.test(f))) problems.push('dev files inside zip');
const need = ['manifest.json', 'config.json', 'background.js', 'sidepanel.html', 'popup.html', 'options.html', 'help.html', 'privacy.html', 'onboarding.html',
  'content/autofill.js', 'content/textmatch.js', 'js/cloud.js', 'js/cloudfill.js', 'js/cloud-ui.js', 'js/popup.js', 'js/options.js', 'js/ai.js', 'js/answers.js', 'js/kit.js', 'js/nudge.js',
  'css/app.css', 'css/fonts.css', 'fonts/plex-arabic-arabic-400.woff2', 'fonts/plex-arabic-latin-400.woff2', 'licenses/IBM-Plex-Sans-Arabic-OFL-1.1.txt',
  'lib/pdfjs/pdf.min.mjs', 'lib/pdfjs/pdf.worker.min.mjs', 'lib/mammoth.browser.min.js', '_locales/en/messages.json', '_locales/ar/messages.json',
  'data/keywords.json', 'data/boards.json', 'icons/icon16.png', 'icons/icon32.png', 'icons/icon48.png', 'icons/icon128.png'];
for (const n of need) if (!listing.includes(n)) problems.push(`missing ${n}`);
// every file referenced by the manifest + every local script/style referenced by the HTML pages must be inside
const m = JSON.parse(fs.readFileSync(path.join(ext, 'manifest.json'), 'utf8'));
for (const f of [m.background.service_worker, m.side_panel.default_path, m.action.default_popup, m.options_ui.page, ...Object.values(m.icons), ...Object.values(m.action.default_icon)]) if (!listing.includes(f)) problems.push(`manifest refers to ${f} (not in zip)`);
for (const h of listing.filter((f) => f.endsWith('.html'))) {
  const html = fs.readFileSync(path.join(ext, h), 'utf8');
  for (const [, ref] of html.matchAll(/(?:src|href)="([^"#?:]+\.(?:js|mjs|css|png))"/g)) if (!listing.includes(path.posix.normalize(path.posix.join(path.posix.dirname(h), ref)))) problems.push(`${h} refers to missing ${ref}`);
}
if (size >= 2 * 1024 * 1024) problems.push(`zip too large: ${size} bytes (limit 2 MB)`);
const sha = crypto.createHash('sha256').update(fs.readFileSync(zip)).digest('hex');
const sums = fs.readdirSync(dist).filter((f) => /^wazifati-extension-\d+\.\d+\.\d+\.zip$/.test(f)).sort().map((f) => `${crypto.createHash('sha256').update(fs.readFileSync(path.join(dist, f))).digest('hex')}  ${f}`);
fs.writeFileSync(path.join(dist, 'SHA256SUMS.txt'), sums.join('\n') + '\n');
console.log(JSON.stringify({ zip: path.relative(root, zip), files: listing.length, bytes: size, sha256: sha, backendUrl: cfg.backendUrl || '(none – user sets it in Options)', problems }, null, 2));
if (problems.length) process.exit(1);
