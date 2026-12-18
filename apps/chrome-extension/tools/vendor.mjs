// Copies pinned third-party libraries from node_modules into extension/lib and their licenses into /licenses.
// Run: npm run vendor   (after `npm ci`)
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const nm = path.join(root, 'node_modules');
const lib = path.join(root, 'extension/lib');
const lic = path.join(root, 'licenses');
const extLic = path.join(root, 'extension/licenses');
for (const d of [lib, lic, extLic, path.join(lib, 'pdfjs')]) fs.mkdirSync(d, { recursive: true });
const ver = (p) => JSON.parse(fs.readFileSync(path.join(nm, p, 'package.json'))).version;
const copies = [
  ['pdfjs-dist/legacy/build/pdf.min.mjs', 'pdfjs/pdf.min.mjs'],
  ['pdfjs-dist/legacy/build/pdf.worker.min.mjs', 'pdfjs/pdf.worker.min.mjs'],
  ['mammoth/mammoth.browser.min.js', 'mammoth.browser.min.js'],
];
for (const [src, dst] of copies) fs.copyFileSync(path.join(nm, src), path.join(lib, dst));
const licenses = [
  ['pdfjs-dist/LICENSE', `pdfjs-dist-${ver('pdfjs-dist')}-LICENSE.txt`],
  ['mammoth/LICENSE', `mammoth-${ver('mammoth')}-LICENSE.txt`],
];
for (const [src, dst] of licenses) {
  fs.copyFileSync(path.join(nm, src), path.join(lic, dst));
  fs.copyFileSync(path.join(nm, src), path.join(extLic, dst));
}
const manifest = { 'pdfjs-dist': ver('pdfjs-dist'), mammoth: ver('mammoth') };
fs.writeFileSync(path.join(lib, 'VERSIONS.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log('vendored', manifest);
