// Builds extension/icons/lucide.svg: a local sprite with ONLY the Lucide icons the extension uses (no CDN, no unused SVGs).
// Icons are found in the extension's own files: `#i-<name>` in HTML/CSS/JS (sprite references) and `icon('<name>'` /
// `ic('<name>')` in JS. Source: node_modules/lucide-static (ISC, https://lucide.dev), pinned in package.json.
// Run: node tools/make-icons.mjs   (tests/unit-oss.mjs checks the sprite matches the icons in use)
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const ext = path.join(root, 'extension');
const pkgDir = path.join(root, 'node_modules/lucide-static');
const version = JSON.parse(fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8')).version;

export function usedIcons(dir = ext) {
  const names = new Set();
  (function walk(d) {
    for (const f of fs.readdirSync(d)) {
      const p = path.join(d, f);
      if (['lib', 'licenses', 'fonts', '_locales', 'data'].includes(f) && d === dir) continue;
      if (fs.statSync(p).isDirectory()) walk(p);
      else if (/\.(html|js|css)$/.test(f)) {
        const s = fs.readFileSync(p, 'utf8');
        for (const m of s.matchAll(/#i-([a-z0-9-]+)/g)) names.add(m[1]);
        for (const m of s.matchAll(/\b(?:icon|ic)\(\s*'([a-z0-9-]+)'/g)) names.add(m[1]);
      }
    }
  })(dir);
  return [...names].sort();
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const names = usedIcons();
  const symbols = names.map((n) => {
    const file = path.join(pkgDir, 'icons', `${n}.svg`);
    if (!fs.existsSync(file)) throw new Error(`Lucide has no icon "${n}"`);
    const inner = fs.readFileSync(file, 'utf8').replace(/<!--[\s\S]*?-->/g, '').replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '')
      .split('\n').map((l) => l.trim()).filter(Boolean).join('');
    return `<symbol id="i-${n}" viewBox="0 0 24 24">${inner}</symbol>`;
  });
  const out = `<svg xmlns="http://www.w3.org/2000/svg"><!-- Lucide v${version} (ISC licence, https://lucide.dev). Only the ${names.length} icons Wazifati AI uses. Built by tools/make-icons.mjs. -->\n${symbols.join('\n')}\n</svg>\n`;
  fs.writeFileSync(path.join(ext, 'icons/lucide.svg'), out);
  for (const d of ['licenses', 'extension/licenses']) fs.copyFileSync(path.join(pkgDir, 'LICENSE'), path.join(root, d, `lucide-${version}-LICENSE.txt`));
  console.log(JSON.stringify({ version, icons: names.length, bytes: Buffer.byteLength(out), names }));
}
