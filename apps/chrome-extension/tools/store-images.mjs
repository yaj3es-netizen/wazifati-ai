// Store artwork rendered in Chromium with the bundled IBM Plex Sans Arabic (proper Arabic shaping):
//   store/promo-small-440x280.png and store/screenshots/store-1..5.png (1280×800)
// from the real captures in store/screenshots/raw/ (written by tests/e2e-v11.mjs and tests/e2e-cloud.mjs).
// Run after the E2E suites: node tools/store-images.mjs
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const raw = path.join(root, 'store/screenshots/raw');
const out = path.join(root, 'store/screenshots');
const u = (p) => pathToFileURL(p).href;
const font = (w, s) => u(path.join(root, `extension/fonts/plex-arabic-${s}-${w}.woff2`));
const faces = [400, 600, 700].flatMap((w) => ['arabic', 'latin'].map((s) => `@font-face{font-family:P;font-weight:${w};src:url('${font(w, s)}') format('woff2');unicode-range:${s === 'arabic' ? 'U+0600-06FF,U+FB50-FDFF,U+FE70-FEFC,U+200C-200F' : 'U+0000-00FF,U+2000-206F,U+2190-21FF'};}`)).join('');
const BASE = `${faces}
*{box-sizing:border-box;margin:0}
body{font-family:P,sans-serif;background:linear-gradient(160deg,#f3f8f5 0%,#e3f0ea 100%);color:#10201b}
.brand{display:flex;align-items:center;gap:10px;font-weight:700;font-size:20px;color:#0b6b4e}
.brand img{width:34px;height:34px;border-radius:9px}
h1{font-size:40px;font-weight:700;line-height:1.25;letter-spacing:-.01em}
p.sub{font-size:20px;color:#3f5550;margin-top:8px}
.shot{border-radius:18px;overflow:hidden;box-shadow:0 18px 40px rgba(11,107,78,.18),0 2px 6px rgba(0,0,0,.06);background:#fff;border:1px solid #dbe6e1}
.shot img{display:block}
`;

function sheet({ dir = 'rtl', title, sub, shots, height = 560 }) {
  const imgs = shots.map((s) => {
    const f = path.join(raw, `${s.name}.png`);
    if (!fs.existsSync(f)) throw new Error(`missing raw screenshot ${s.name}.png – run the E2E suites first`);
    return `<div class="shot" style="${s.style || ''}"><img src="${u(f)}" style="height:${s.h || height}px;${s.css || ''}"></div>`;
  }).join('');
  return `<!doctype html><html dir="${dir}" lang="${dir === 'rtl' ? 'ar' : 'en'}"><head><meta charset="utf-8"><style>${BASE}
  .page{width:1280px;height:800px;padding:40px 56px;display:flex;flex-direction:column;gap:26px;overflow:hidden}
  .row{display:flex;gap:28px;justify-content:center;align-items:flex-start}
  </style></head><body><div class="page">
  <div><div class="brand"><img src="${u(path.join(root, 'extension/icons/icon128.png'))}"><bdi>وظيفتي AI</bdi> · <bdi>Wazifati AI</bdi></div><h1 style="margin-top:14px">${title}</h1><p class="sub">${sub}</p></div>
  <div class="row">${imgs}</div></div></body></html>`;
}

const SHEETS = [
  { file: 'store-1.png', title: 'عبّئ طلب التوظيف بضغطة واحدة', sub: 'من أيقونة شريط الأدوات: بياناتك وخطاب التقديم والإجابات وسيرتك – وأنت تضغط «إرسال»', shots: [{ name: 'ar-popup-filled', h: 400 }, { name: 'cloud-form-filled', h: 560, css: 'width:520px;object-fit:cover;object-position:top' }, { name: 'ar-sidepanel', h: 560 }] },
  { file: 'store-2.png', title: 'خمس خطوات وتكون جاهزًا', sub: 'ارفع سيرتك ← بياناتك ← أين تريد أن تعمل ← نوع الوظائف ← ابدأ البحث', shots: [{ name: 'v11-ar-wizard-2', h: 560 }, { name: 'v11-ar-wizard-where', h: 560 }, { name: 'v11-ar-wizard-ready', h: 560 }] },
  { file: 'store-3.png', title: 'وظائف تناسبك وحقيبة تقديم جاهزة', sub: 'وظائف مباشرة من صفحات الشركات · خطاب تقديم وإجابات وتذكير بالمتابعة · «إجاباتي» بالعربية والإنجليزية', shots: [{ name: 'v11-ar-simple-jobs', h: 560 }, { name: 'v11-ar-kit', h: 560 }, { name: 'v11-ar-answers', h: 560 }] },
  { file: 'store-4.png', title: 'سحابة وظيفتي – اختيارية', sub: 'سجّل الدخول عبر Google أو برمز الربط لمزامنة ملفك وتعبئة الطلبات التي جهّزتها لوحتك. الإضافة تعمل بدونها.', shots: [{ name: 'ar-options-connected', h: 520, css: 'width:620px;object-fit:cover;object-position:top' }, { name: 'ar-sidepanel-settings', h: 560 }] },
  { file: 'store-5.png', dir: 'ltr', title: 'Fully bilingual: Arabic and English', sub: 'Fill this page · Find jobs · Apply kit – you always review and press Submit', shots: [{ name: 'en-popup', h: 400 }, { name: 'en-sidepanel', h: 560 }, { name: 'v11-en-kit', h: 560 }] },
];

const PROMO = `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><style>${BASE}
body{width:440px;height:280px;background:linear-gradient(150deg,#0e805d 0%,#08583f 100%);color:#fff;overflow:hidden;position:relative}
.logo{position:absolute;inset-block-start:34px;inset-inline-end:34px;width:92px;height:92px;border-radius:24px;box-shadow:0 10px 24px rgba(0,0,0,.25)}
.t{position:absolute;inset-inline-start:34px;inset-block-end:30px;inset-inline-end:34px}
.ar{font-size:44px;font-weight:700;line-height:1.1}
.en{font-size:24px;font-weight:600;opacity:.95;margin-top:4px}
.tag{font-size:15px;opacity:.88;margin-top:8px}
.spark{position:absolute;color:#e8b648;font-size:22px}
</style></head><body>
<img class="logo" src="${u(path.join(root, 'store/icon-512.png'))}">
<span class="spark" style="inset-block-start:150px;inset-inline-end:70px">✦</span><span class="spark" style="inset-block-start:40px;inset-inline-start:46px;font-size:14px;opacity:.7">✦</span>
<div class="t"><div class="ar">وظيفتي AI</div><div class="en" dir="ltr" style="text-align:end">Wazifati AI</div><div class="tag">مساعدك الذكي للتوظيف · Your AI job application assistant</div></div>
</body></html>`;

const browser = await chromium.launch({ args: ['--no-sandbox', '--allow-file-access-from-files'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
for (const s of SHEETS) {
  const f = path.join(root, 'store/tmp-sheet.html');
  fs.writeFileSync(f, sheet(s));
  await page.goto(u(f));
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(out, s.file) });
  fs.rmSync(f);
  console.log('wrote', s.file);
}
await page.setViewportSize({ width: 440, height: 280 });
const pf = path.join(root, 'store/tmp-promo.html');
fs.writeFileSync(pf, PROMO);
await page.goto(u(pf));
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: path.join(root, 'store/promo-small-440x280.png') });
fs.rmSync(pf);
console.log('wrote promo-small-440x280.png');
await browser.close();
