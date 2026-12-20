# Open-source audit (v2.2.1, 2026-12-20)

Rule for adoption: **stable release, permissive licence, runs locally** (no CDN, no remote code, MV3-safe), and it has to earn its bytes with a test. Versions were read from the npm registry on 2026-12-20. Each decision is backed by a check in `tests/unit-oss.mjs` (part of `node tests/run-unit.mjs`).

| Component | Before | Latest stable | Licence | Decision |
|---|---|---|---|---|
| pdf.js (`pdfjs-dist`, legacy build) | 4.10.38 | 6.5.438 (2026-11-01) | Apache-2.0 | **Upgraded** to 6.5.438 |
| mammoth.js | 1.8.0 | 1.13.1 (2026-12-05) | BSD-2-Clause | **Upgraded** to 1.13.1 |
| IBM Plex Sans Arabic | 1.101 | 1.101 (= `@ibm/plex-sans-arabic` 1.1.0) | OFL-1.1 | **Kept**, already the latest |
| Playwright (tests only) | 1.66.0 | 1.66.1 (2026-12-18) | Apache-2.0 | **Upgraded** (dev dependency, not shipped) |
| Lucide icons (`lucide-static`) | none (hand-drawn SVGs) | 1.94.0 (2026-12-17) | ISC | **Adopted**: local sprite with the 94 icons in use |
| Fuse.js | none | 7.5.0 | Apache-2.0 | **Not adopted**: worse than the current matcher on our test set |
| DOMPurify | none | 3.5.2 | MPL-2.0 or Apache-2.0 | **Not adopted**: the extension never puts job-page HTML into the DOM |
| Tesseract.js | none | 7.0.0 | Apache-2.0 | **Evaluated only**: about 4.7 to 7.6 MB, over the 3 MB limit |

All dev dependencies are now pinned to exact versions in `package.json`. `tools/vendor.mjs` copies the browser builds and licences, and `extension/lib/VERSIONS.json` records them.

## pdf.js 4.10.38 → 6.5.438

- **Arabic QA issue (tanween and bracket damage).** I printed a real Arabic PDF with Chromium (`tests/fixtures/cv-ar-tanween.pdf`: "متاح فورًا.", "فني (تدريب)", "شكرًا جزيلًا", "[شبكات] «مكة المكرمة»") and ran it through both versions. **6.5.438 gives the same raw text items as 4.10.38.** The glyphs still come out in visual order ("ا.ًروف حاتم", "(بيردت) ينف"), and each tanween is a separate zero-width item. So the upgrade alone does **not** fix the issue. Our reading-order rebuild in `js/extract.js` is still needed and has been kept.
- **Bug found and fixed while testing.** One tanween sat 4.4 pt off the baseline and was put in a row of its own, so it was dropped ("شكرا" lost its mark). Marks are now placed after the rows are built, on the nearest row within 0.8 × the glyph height. The test checks both tanween are kept and that no stray row is left.
- **API change.** `PDFDocumentProxy.destroy()` no longer exists in 6.x. The document is now freed through its loading task (`task.destroy()`).
- **Why upgrade anyway.** It is a current stable release with two major versions of fixes. It is the same size (worker 1.3 MB, main module 0.5 MB), and the legacy build still supports the manifest's `minimum_chrome_version` 116. All CV parsing tests pass (EN/AR × PDF/DOCX/TXT).

## mammoth 1.8.0 → 1.13.1

A drop-in upgrade. The browser bundle shrank from 628 KB to 396 KB. The DOCX tests (EN/AR, with the built-in zip fallback) and the E2E DOCX upload under the extension CSP pass.

## IBM Plex Sans Arabic

The bundled WOFF2 files are version 1.101, which matches the latest upstream release (`@ibm/plex-sans-arabic` 1.1.0). The google/fonts commits since our copy only change metadata. No change.

## Lucide 1.94.0 (adopted)

- `tools/make-icons.mjs` scans the extension for the icons it actually uses: `icon('…')` and `ic('…')` in JS, and `#i-…` sprite references in HTML and CSS. It writes `extension/icons/lucide.svg` with only those icons (94 icons, about 20 KB) and copies the ISC licence to `licenses/` and `extension/licenses/`. There is no CDN and no font, and the SVG paths are unchanged.
- `js/icons.js` provides `icon()`, the `STATUS_ICON` map and `sourceMark()`. A job source gets a small badge with its initial on a colour (for example "in" on LinkedIn blue). No site logos are copied. Unbranded sources (web search, hiring posts) get a Lucide icon.
- The tests check three things. The sprite must hold exactly the icons in use, with none missing and none unused. No hand-drawn inline SVG may be left. Every icon-only button must have a localised `aria-label` and `title`, a 32 px target, and RTL flipping for chevrons, external-link and send.

## Fuse.js 7.5.0 (not adopted)

- I built a test set of 41 labelled pairs of search keyword and job title in English and Arabic (`tests/fixtures/fuzzy-titles.json`). The positives are real titles from our fixtures. The hard negatives share words with the keyword: "IT Support Specialist" vs "Customer Support Specialist", "Software Developer" vs "Business Developer", "Nurse" vs "Nursery Teacher", "دعم فني" vs "فني كهرباء".
- **Results.** The current matcher (`match.js` `keywordHits`) scored F1 1.000 (22 TP, 0 FP, 0 FN). Fuse.js on normalised text scored F1 0.833 / 0.800 / 0.778 / 0.698 at thresholds 0.2 / 0.3 / 0.4 / 0.6, with 6 to 19 false positives. Extended search with token-exact terms reached 0.933. Bitap fuzzy matching rewards shared letters, and that is exactly what produces wrong job matches here. Job titles come from employers, so typos are rare.
- **Caveat.** Our matcher was tuned on cases like these, so its perfect score shows that it suits this job, not that it is better in general. The test now guards against regressions: the current matcher must have no false positives and must beat Fuse at every threshold.

## DOMPurify 3.5.2 (not adopted)

The extension never inserts HTML from job pages. Job descriptions (Greenhouse, LinkedIn, local sites) are turned into plain text by string code (`sources.js` `htmlText`), and every UI string goes through `textContent` (`dom.js`, `sidepanel.js` `h()`). With no HTML sink there is nothing to sanitise, and adding a sanitiser would only suggest that HTML insertion is fine. A unit test fails the build if any of these appear in extension code: `innerHTML`/`outerHTML` assignment, `insertAdjacentHTML`, `document.write`, `DOMParser`, `createContextualFragment` or `srcdoc`. (Reading `outerHTML` inside the Bayt page scraper is allowed. It produces a string that is parsed as text.) If we ever need to render rich job descriptions, DOMPurify 3.x is the library to add, together with a strict Trusted Types policy.

## Tesseract.js 7.0.0 (evaluated, not shipped)

- **Size.** The smallest local setup would be `worker.min.js` (111 KB), `tesseract.min.js` (63 KB) and the LSTM core `tesseract-core-simd-lstm.wasm` (2.86 MB). Arabic trained data (`ara` best_int, gz) adds 1.66 MB, so Arabic alone is about **4.7 MB**. English (`eng` best_int, gz) adds 2.95 MB, so both languages are about **7.6 MB**. That is over the 3 MB limit, and our whole zip is about 1.1 MB.
- **MV3.** The WASM would have to be bundled, because remote code is not allowed. Downloading trained data at runtime would also be a new network request to disclose in the privacy policy.
- **Kept as an option.** For a scanned CV the app says "No text found. The file may be a scanned image." and the user can fill in the profile by hand. A later opt-in "OCR pack" (a separate download with a clear size and privacy note) could add Arabic + English OCR without making every install bigger. A test checks that no OCR engine, WASM or trained data is in the extension.
