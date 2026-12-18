// Generate PDF CV fixtures (EN + AR) by printing the text CVs with Chromium (Playwright).
import { chromium } from 'playwright';
import fs from 'node:fs';
const dir = new URL('./fixtures/', import.meta.url).pathname;
const b = await chromium.launch({ args: ['--no-sandbox'] });
const page = await b.newPage();
for (const lang of ['en', 'ar']) {
  const txt = fs.readFileSync(dir + `cv-${lang}.txt`, 'utf8');
  const esc = txt.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  await page.setContent(`<html dir="${lang === 'ar' ? 'rtl' : 'ltr'}" lang="${lang}"><body style="font-family:'DejaVu Sans',sans-serif;font-size:12pt;white-space:pre-wrap">${esc}</body></html>`);
  await page.pdf({ path: dir + `cv-${lang}.pdf`, format: 'A4' });
}
await b.close();
console.log('pdf ok');
