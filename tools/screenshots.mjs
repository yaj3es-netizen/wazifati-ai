// Captures a filled employer application form (Greenhouse-like fixture) for the store images. The side panel and dashboard
// screenshots come from the E2E runs (tests/e2e-v2.mjs → store/screenshots/raw/v2-*.png, E2E_LIVE=1 → raw/live/,
// tests/e2e-v11.mjs → raw/v11-*.png). Then: python3 tools/compose_store_images.py
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const EXT = path.join(root, 'extension');
const out = path.join(root, 'store/screenshots/raw');
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chromium', headless: true, args: ['--no-sandbox'] });
const F = await browser.newPage({ viewport: { width: 880, height: 820 } });
const errors = [];
F.on('pageerror', (e) => errors.push(e.message));
await F.goto('file://' + path.join(root, 'tests/fixtures/greenhouse.html'));
await F.addStyleTag({ content: 'body{font:15px "Noto Sans",system-ui;margin:0;background:#f4f7f6} form{max-width:640px;margin:24px auto;background:#fff;padding:24px 28px;border-radius:14px;box-shadow:0 2px 12px rgba(0,0,0,.08);display:grid;gap:6px} input,textarea{padding:9px;border:1px solid #cbd5e1;border-radius:8px;font:inherit} textarea{min-height:90px} label{font-weight:600;font-size:13px;margin-top:6px;display:block} label input{display:block;width:100%;box-sizing:border-box;margin-top:6px;font-weight:400} input,textarea{box-sizing:border-box} button{margin-top:12px;padding:10px;border-radius:8px;border:0;background:#24292f;color:#fff;font-weight:600}' });
await F.addScriptTag({ path: path.join(EXT, 'content/textmatch.js') });
await F.addScriptTag({ path: path.join(EXT, 'content/autofill.js') });
const profile = { name: 'Sara Al-Qahtani', firstName: 'Sara', lastName: 'Al-Qahtani', email: 'sara.qahtani@example.com', phone: '+966551234567', city: 'Riyadh', country: 'Saudi Arabia', links: { linkedin: 'https://linkedin.com/in/sara-qahtani', portfolio: 'https://saraq.dev' }, expectedSalary: 9000, coverLetter: 'Dear Hiring Team,\n\nI am a Computer Science graduate from King Saud University with hands-on Power BI and SQL experience from my internship at stc. I would love to bring that to your data team in Riyadh.\n\nKind regards,\nSara' };
const r = await F.evaluate((p) => window.__wazifatiAutofill(p, { lang: 'en', toast: '{n} fields filled – please review and submit.' }), profile);
await F.waitForTimeout(300);
await F.screenshot({ path: path.join(out, 'form-filled.png') });
console.log('form-filled.png', JSON.stringify({ filled: r && r.filled, errors }));
await browser.close();
