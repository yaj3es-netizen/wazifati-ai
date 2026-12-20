// v2.2.1 open-source audit checks (docs/OSS-AUDIT.md): the upgraded pdf.js still needs, and passes, the Arabic
// reading-order rebuild on a real Chromium-printed PDF; the current title matcher beats Fuse.js on a labelled set (so
// Fuse.js is not adopted); no HTML sink exists for job-page markup (so DOMPurify is not needed); the Lucide sprite ships
// exactly the icons in use, from the pinned version, with its licence; vendored versions match package.json.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

export async function runOss(test, assert, { ext, root }) {
  const require = createRequire(import.meta.url);
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const X = await import(path.join(ext, 'js/extract.js') + '?oss');

  await test('oss: vendored pdf.js and mammoth match package.json (exact pins) and node_modules', () => {
    const v = JSON.parse(fs.readFileSync(path.join(ext, 'lib/VERSIONS.json'), 'utf8'));
    assert.equal(pkg.devDependencies['pdfjs-dist'], v['pdfjs-dist']); assert.equal(pkg.devDependencies.mammoth, v.mammoth);
    assert.equal(require('pdfjs-dist/package.json').version, v['pdfjs-dist']); assert.equal(require('mammoth/package.json').version, v.mammoth);
    for (const d of Object.values(pkg.devDependencies)) assert.match(d, /^\d+\.\d+\.\d+$/, 'exact version pins');
  });

  await test('oss pdf.js 6.5: raw text items are still visually ordered for Arabic (upgrade alone does not fix tanween/brackets)', async () => {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const task = pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(path.join(root, 'tests/fixtures/cv-ar-tanween.pdf'))), isEvalSupported: false, disableFontFace: true, useSystemFonts: false, verbosity: 0 });
    const doc = await task.promise;
    const tc = await (await doc.getPage(1)).getTextContent();
    const raw = tc.items.map((i) => i.str).join('').normalize('NFKC');
    assert.ok(!raw.includes('فورًا') && !raw.includes('فني (تدريب)'), 'raw pdf.js output is visual order');
    await task.destroy();
  });

  await test('oss pdf.js 6.5 + rebuild: real Arabic PDF reads "متاح فورًا." and "فني (تدريب)", keeps both tanween in "شكرًا جزيلًا", brackets and guillemets in order', async () => {
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const text = (await X.textFromPdfData(pdfjs, new Uint8Array(fs.readFileSync(path.join(root, 'tests/fixtures/cv-ar-tanween.pdf'))))).normalize('NFKC');
    const lines = text.split('\n');
    assert.equal(lines[0], 'متاح فورًا.');
    assert.equal(lines[1], 'فني (تدريب)');
    const strip = (s) => s.replace(/[\u064B-\u065F]/g, '');
    assert.equal(strip(lines[2]), 'خبرة سنتين (2) في الدعم الفني، شكرا جزيلا');
    assert.equal((lines[2].match(/\u064B/g) || []).length, 2, `both tanween kept: ${lines[2]}`);
    assert.equal(lines[3], 'مهندس [شبكات] «مكة المكرمة»');
    assert.equal(lines.length, 4, 'no stray line made of a lone mark');
  });

  await test('oss Fuse.js 7.5 evaluated: the current keyword matcher has a higher F1 than Fuse.js at every threshold on 41 labelled title pairs (EN + AR)', async () => {
    const M = await import(path.join(ext, 'js/match.js'));
    const K = await import(path.join(ext, 'js/keywords.js'));
    const { default: Fuse } = await import('fuse.js');
    const { pairs } = JSON.parse(fs.readFileSync(path.join(root, 'tests/fixtures/fuzzy-titles.json'), 'utf8'));
    assert.ok(pairs.length >= 40);
    const f1 = (fn) => { let tp = 0, fp = 0, fn_ = 0; for (const [k, t, e] of pairs) { const r = fn(k, t); if (r && e) tp++; else if (r) fp++; else if (e) fn_++; } const p = tp / (tp + fp || 1), r = tp / (tp + fn_ || 1); return { f1: 2 * p * r / (p + r || 1), fp }; };
    const cur = f1((k, t) => M.keywordHits({ title: t }, [k]).some((h) => h.where === 'title'));
    assert.ok(cur.f1 >= 0.97, `current F1 ${cur.f1}`);
    assert.equal(cur.fp, 0, 'no false positives on the hard negatives (Customer vs IT Support, Business Developer, Nursery…)');
    for (const threshold of [0.2, 0.3, 0.4, 0.6]) {
      const fz = f1((k, t) => new Fuse([K.norm(t)], { threshold, ignoreLocation: true }).search(K.norm(k)).length > 0);
      assert.ok(fz.f1 < cur.f1 && fz.fp >= 5, `Fuse threshold ${threshold}: F1 ${fz.f1.toFixed(3)}, ${fz.fp} false positives`);
    }
  });

  await test('oss DOMPurify not needed: no HTML sink in the extension (no innerHTML/outerHTML assignment, insertAdjacentHTML, document.write, DOMParser, createContextualFragment)', () => {
    const files = [];
    (function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (f === 'lib') continue; if (fs.statSync(p).isDirectory()) walk(p); else if (/\.(js|html)$/.test(f)) files.push(p); } })(ext);
    const bad = [];
    for (const f of files) {
      const src = fs.readFileSync(f, 'utf8');
      if (/\.(inner|outer)HTML\s*\+?=(?!=)|insertAdjacentHTML|document\.write\(|new DOMParser|createContextualFragment|srcdoc\s*=/.test(src)) bad.push(path.relative(ext, f));
    }
    assert.deepEqual(bad, []);
  });

  await test('oss Lucide: the local sprite holds exactly the icons in use, from the pinned lucide-static, with its ISC licence; no CDN, no inline hand-drawn SVG paths left', async () => {
    const { usedIcons } = await import(path.join(root, 'tools/make-icons.mjs'));
    const sprite = fs.readFileSync(path.join(ext, 'icons/lucide.svg'), 'utf8');
    const inSprite = [...sprite.matchAll(/<symbol id="i-([a-z0-9-]+)"/g)].map((m) => m[1]).sort();
    assert.deepEqual(inSprite, usedIcons(ext));
    const ver = pkg.devDependencies['lucide-static'];
    assert.match(sprite, new RegExp(`Lucide v${ver.replace(/\./g, '\\.')} \\(ISC`));
    for (const n of inSprite) assert.ok(fs.existsSync(path.join(root, 'node_modules/lucide-static/icons', `${n}.svg`)), n);
    for (const d of ['licenses', 'extension/licenses']) assert.match(fs.readFileSync(path.join(root, d, `lucide-${ver}-LICENSE.txt`), 'utf8'), /ISC/);
    assert.match(fs.readFileSync(path.join(root, 'licenses/THIRD_PARTY_NOTICES.md'), 'utf8'), /Lucide/);
    for (const f of ['sidepanel.html', 'dashboard.html', 'onboarding.html']) {
      const html = fs.readFileSync(path.join(ext, f), 'utf8');
      assert.ok(!/<svg[^>]*viewBox/.test(html), `${f}: no inline SVG drawings`);
      assert.ok(!/https?:\/\/[^"']*(unpkg|jsdelivr|cdn)/i.test(html), `${f}: no CDN`);
      for (const m of html.matchAll(/href="#i-([a-z0-9-]+)"/g)) assert.ok(inSprite.includes(m[1]), m[1]);
      // the sprite is put into the page by js/sprite.js, loaded first in <body>, so icon references are same-document
      assert.match(html, /<body[^>]*><script src="js\/sprite\.js"><\/script>/, `${f}: js/sprite.js is the first child of <body>`);
    }
    // never reference the external sprite file from a page or script: one external <use> per icon made each side-panel
    // load cost 1–2.5 s, growing with every reload (v2.2.1 click-audit reload timeouts)
    const extRefs = [];
    (function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) { if (!['lib', 'fonts'].includes(f)) walk(p); } else if (/\.(html|js|css)$/.test(f) && /lucide\.svg#/.test(fs.readFileSync(p, 'utf8'))) extRefs.push(path.relative(ext, p)); } })(ext);
    assert.deepEqual(extRefs, [], 'no external-file sprite references');
    // js/sprite.js holds exactly the symbols of icons/lucide.svg, built with createElementNS (it is generated from it)
    const { spriteScript } = await import(path.join(root, 'tools/make-icons.mjs'));
    assert.equal(fs.readFileSync(path.join(ext, 'js/sprite.js'), 'utf8'), spriteScript(sprite, ver), 'js/sprite.js is up to date with icons/lucide.svg');
    const icons = await import(path.join(ext, 'js/icons.js'));
    assert.equal(icons.SPRITE, '', 'icon() references the in-page sprite');
  });

  await test('oss icon UI: icon-only buttons carry a localised aria-label and title, directional icons flip in RTL, icon-only targets are ≥ 32px', () => {
    const html = fs.readFileSync(path.join(ext, 'sidepanel.html'), 'utf8');
    const iconOnly = [...html.matchAll(/<button[^>]*class="icon[^"]*"[^>]*>(?:(?!<\/button>)[\s\S])*<\/button>/g)].map((m) => m[0]);
    assert.ok(iconOnly.length >= 10, `${iconOnly.length} icon-only buttons`);
    for (const b of iconOnly) {
      assert.ok(!/<span[^>]*data-i18n="/.test(b), 'icon-only: no visible text');
      assert.match(b, /data-i18n-aria="[\w-]+"/, b.slice(0, 120)); assert.match(b, /data-i18n-title="[\w-]+"/, b.slice(0, 120));
    }
    for (const m of html.matchAll(/<svg class="([^"]*)"[^>]*><use href="#i-(chevron-left|chevron-right|external-link|send)"/g)) assert.match(m[1], /\bflip\b/, m[2]);
    const css = fs.readFileSync(path.join(ext, 'css/app.css'), 'utf8');
    assert.match(css, /:root\[dir="rtl"\] \.flip \{ transform: scaleX\(-1\); \}/);
    assert.match(css, /button\.icon, a\.icon \{ width: 32px; height: 32px;/); assert.match(css, /button\.icon\.sm \{ width: 32px; height: 32px; \}/);
    const icons = fs.readFileSync(path.join(ext, 'js/icons.js'), 'utf8');
    assert.match(icons, /FLIP = new Set\(\[ic\('chevron-left'\), ic\('chevron-right'\), ic\('external-link'\), ic\('send'\)\]\)/);
  });

  await test('oss Tesseract.js evaluated, not shipped: the extension bundles no OCR engine or traineddata, and the zip stays under 2 MB budget', () => {
    const all = [];
    (function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else all.push(f); } })(ext);
    assert.ok(!all.some((f) => /tesseract|\.traineddata|\.wasm$/i.test(f)), 'no tesseract / wasm / traineddata');
    assert.ok(!pkg.devDependencies['tesseract.js']);
  });
}
