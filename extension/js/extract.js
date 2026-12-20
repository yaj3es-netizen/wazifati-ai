// Wazifati – extract plain text from CV files (PDF via pdf.js, DOCX via mammoth with a built-in fallback, TXT).
// Everything runs locally; the file never leaves the browser.

const RTL_RE = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;
// Arabic combining marks (tanween, harakat, shadda, sukun, superscript alef): zero-width glyphs that belong to a letter.
const MARK_RE = /^[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]+$/;
// Brackets are drawn mirrored in right-to-left text, so a visually ordered RTL line reads them reversed.
const MIRROR = { '(': ')', ')': '(', '[': ']', ']': '[', '{': '}', '}': '{', '<': '>', '>': '<', '«': '»', '»': '«' };
const mirrorBrackets = (s) => s.replace(/[()[\]{}<>«»]/g, (c) => MIRROR[c]);

/** Attach each zero-width combining mark to the letter it sits on, so "فورًا" never reads "فو ًرا". */
function attachMarks(items) {
  const bases = items.filter((i) => !MARK_RE.test(i.str));
  for (const m of items.filter((i) => MARK_RE.test(i.str))) {
    let best = null, dist = Infinity;
    for (const b of bases) {
      // distance outside the glyph box first, then distance to its centre (a mark often touches two boxes)
      const d = (m.x < b.x ? b.x - m.x : m.x > b.x + b.w ? m.x - (b.x + b.w) : 0) * 1000 + Math.abs(m.x - (b.x + b.w / 2));
      if (d < dist) { dist = d; best = b; }
    }
    if (best && dist / 1000 <= Math.max(2, best.h * 0.5)) best.str += m.str;
  }
  return bases;
}

/** Rebuild reading-order lines from pdf.js text items (handles per-glyph, visually ordered Arabic). */
export function itemsToLines(items) {
  const rows = [];
  const marks = [];
  for (const it of items) {
    if (typeof it.str !== 'string' || !it.transform) continue;
    const x = it.transform[4], y = it.transform[5];
    const h = Math.abs(it.transform[3]) || Math.abs(it.transform[0]) || it.height || 10;
    // A combining mark (tanween above/below the letter) can sit a few points off the baseline: place it after the rows exist.
    if (MARK_RE.test(it.str)) { marks.push({ str: it.str, x, y, w: it.width || 0, h }); continue; }
    let row = rows.find((r) => Math.abs(r.y - y) <= Math.max(2, h * 0.3));
    if (!row) { row = { y, items: [] }; rows.push(row); }
    row.items.push({ str: it.str, x, w: it.width || 0, h });
  }
  for (const m of marks) {
    let best = null;
    for (const r of rows) if (Math.abs(r.y - m.y) <= Math.max(2, m.h * 0.8) && (!best || Math.abs(r.y - m.y) < Math.abs(best.y - m.y))) best = r;
    if (best) best.items.push({ str: m.str, x: m.x, w: m.w, h: m.h });
  }
  rows.sort((a, b) => b.y - a.y);
  const lines = [];
  for (const row of rows) {
    const txt = row.items.map((i) => i.str).join('');
    const rtlCount = (txt.match(new RegExp(RTL_RE.source, 'g')) || []).length;
    const ltrCount = (txt.match(/[A-Za-z]/g) || []).length;
    const rtl = rtlCount > ltrCount;
    let its = attachMarks(row.items.filter((i) => i.str.length).map((i) => ({ ...i }))).sort((a, b) => (rtl ? b.x - a.x : a.x - b.x));
    if (rtl) its = its.map((i) => (/[A-Za-z0-9]/.test(i.str) ? i : { ...i, str: mirrorBrackets(i.str) }));
    if (!rtl && rtlCount) {
      // LTR line containing visually ordered Arabic glyph runs: reverse each run of RTL items.
      const out = [];
      let run = [];
      const isR = (i) => RTL_RE.test(i.str) && !/[A-Za-z0-9]/.test(i.str);
      for (const it of its) {
        if (isR(it) || (run.length && /^[\s:،.]+$/.test(it.str))) run.push(it);
        else { out.push(...run.reverse(), it); run = []; }
      }
      its = out.concat(run.reverse());
      // keep geometry consistent for gap detection by walking right-to-left inside runs: treat as no-gap logic below
    }
    let line = '';
    let prev = null;
    for (const it of its) {
      if (prev) {
        const gap = it.x >= prev.x ? it.x - (prev.x + prev.w) : prev.x - (it.x + it.w);
        if (gap > Math.min(prev.h, it.h) * 0.18 && !/\s$/.test(line) && !/^\s/.test(it.str)) line += ' ';
      }
      line += it.str;
      prev = it;
    }
    lines.push(line.replace(/\s+/g, ' ').trim());
  }
  return lines.filter(Boolean).join('\n');
}

/** Extract text from PDF bytes with a pdf.js module (browser build or Node legacy build). */
export async function textFromPdfData(pdfjsLib, data) {
  const task = pdfjsLib.getDocument({ data, isEvalSupported: false, disableFontFace: true, useSystemFonts: false, verbosity: 0 });
  const doc = await task.promise;
  const pages = [];
  for (let p = 1; p <= Math.min(doc.numPages, 15); p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    pages.push(itemsToLines(tc.items));
  }
  try { await (task.destroy ? task.destroy() : doc.destroy()); } catch (_) { /* ignore */ }
  return pages.join('\n');
}

function decodeXmlEntities(s) {
  return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, '&');
}

/** Minimal DOCX text extractor (zip central directory + DecompressionStream). Used if mammoth fails. */
export async function docxTextFallback(arrayBuffer) {
  const u8 = new Uint8Array(arrayBuffer);
  const dv = new DataView(arrayBuffer);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('Not a DOCX/zip file');
  const count = dv.getUint16(eocd + 10, true);
  let off = dv.getUint32(eocd + 16, true);
  const dec = new TextDecoder();
  for (let n = 0; n < count; n++) {
    const method = dv.getUint16(off + 10, true);
    const csize = dv.getUint32(off + 20, true);
    const nameLen = dv.getUint16(off + 28, true);
    const extraLen = dv.getUint16(off + 30, true);
    const commentLen = dv.getUint16(off + 32, true);
    const local = dv.getUint32(off + 42, true);
    const name = dec.decode(u8.subarray(off + 46, off + 46 + nameLen));
    if (name === 'word/document.xml') {
      const lNameLen = dv.getUint16(local + 26, true);
      const lExtra = dv.getUint16(local + 28, true);
      const start = local + 30 + lNameLen + lExtra;
      const comp = u8.subarray(start, start + csize);
      let xmlBytes;
      if (method === 0) xmlBytes = comp;
      else {
        const ds = new DecompressionStream('deflate-raw');
        const stream = new Blob([comp]).stream().pipeThrough(ds);
        xmlBytes = new Uint8Array(await new Response(stream).arrayBuffer());
      }
      const xml = dec.decode(xmlBytes);
      return decodeXmlEntities(xml.replace(/<w:tab\/>/g, '\t').replace(/<w:br\/>/g, '\n').replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, ''))
        .replace(/\n{3,}/g, '\n\n').trim();
    }
    off += 46 + nameLen + extraLen + commentLen;
  }
  throw new Error('word/document.xml not found');
}

/** Extract text from a DOCX using mammoth (if present on globalThis) then fallback. */
export async function textFromDocx(arrayBuffer, mammothLib = globalThis.mammoth) {
  if (mammothLib && mammothLib.extractRawText) {
    try {
      const r = await mammothLib.extractRawText({ arrayBuffer });
      if (r && r.value && r.value.trim()) return r.value;
    } catch (e) {
      console.warn('[Wazifati] mammoth failed, using built-in DOCX reader:', e && e.message);
    }
  }
  return docxTextFallback(arrayBuffer);
}

let pdfjsPromise = null;
async function loadPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import('../lib/pdfjs/pdf.min.mjs').then((lib) => {
      lib.GlobalWorkerOptions.workerSrc = new URL('../lib/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
      return lib;
    });
  }
  return pdfjsPromise;
}

/** Browser entry: File -> text. */
export async function extractTextFromFile(file) {
  const name = (file.name || '').toLowerCase();
  if (file.size > 10 * 1024 * 1024) throw new Error('File too large (max 10 MB)');
  if (name.endsWith('.pdf') || file.type === 'application/pdf') {
    const lib = await loadPdfjs();
    return textFromPdfData(lib, new Uint8Array(await file.arrayBuffer()));
  }
  if (name.endsWith('.docx') || file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    return textFromDocx(await file.arrayBuffer());
  }
  if (name.endsWith('.txt') || name.endsWith('.md') || file.type.startsWith('text/')) return file.text();
  throw new Error('Unsupported file type. Use PDF, DOCX or TXT.');
}
