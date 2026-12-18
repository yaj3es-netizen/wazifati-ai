# Third-party notices

Wazifati AI (formerly Fursa) bundles the following open-source libraries, unmodified, in `extension/lib/`:

| Library | Version | License | File(s) | Source |
|---|---|---|---|---|
| pdf.js (`pdfjs-dist`, legacy build) | 4.10.38 | Apache License 2.0 | `lib/pdfjs/pdf.min.mjs`, `lib/pdfjs/pdf.worker.min.mjs` | https://github.com/mozilla/pdf.js |
| mammoth.js (browser build) | 1.8.0 | BSD 2-Clause | `lib/mammoth.browser.min.js` | https://github.com/mwilliamson/mammoth.js |

The mammoth.js browser bundle includes its own dependencies (for example JSZip, under MIT/GPLv3 dual licence, used here under MIT; bluebird, MIT; underscore, MIT; xmlbuilder, MIT; dingbat-to-unicode, BSD-2-Clause; lop, BSD-2-Clause; base64-js, MIT; sax, ISC). See the mammoth.js repository for their notices.

Full licence texts: `pdfjs-dist-4.10.38-LICENSE.txt`, `mammoth-1.8.0-LICENSE.txt` (also shipped inside the extension under `licenses/`).

## Fonts (v2.1.0)

| Font | Version | License | File(s) | Source |
|---|---|---|---|---|
| IBM Plex Sans Arabic (Regular 400, Medium 500, SemiBold 600) | google/fonts `ofl/ibmplexsansarabic` (Dec 2026) | SIL Open Font License 1.1 (Reserved Font Name "Plex") | `fonts/IBMPlexSansArabic-*.woff2` | https://github.com/google/fonts/tree/main/ofl/ibmplexsansarabic |

The font files are the original TTFs converted to WOFF2 (format conversion only: no glyphs, names or metadata changed, no subsetting), loaded locally by the extension pages (no remote font requests). Full licence text: `IBMPlexSansArabic-OFL.txt` (also shipped inside the extension under `licenses/`).
