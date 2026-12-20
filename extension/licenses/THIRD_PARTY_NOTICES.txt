# Third-party notices

Wazifati AI (formerly Fursa) bundles the following open-source libraries, unmodified, in `extension/lib/`:

| Library | Version | License | File(s) | Source |
|---|---|---|---|---|
| pdf.js (`pdfjs-dist`, legacy build) | 6.5.438 | Apache License 2.0 | `lib/pdfjs/pdf.min.mjs`, `lib/pdfjs/pdf.worker.min.mjs` | https://github.com/mozilla/pdf.js |
| mammoth.js (browser build) | 1.13.1 | BSD 2-Clause | `lib/mammoth.browser.min.js` | https://github.com/mwilliamson/mammoth.js |

The mammoth.js browser bundle includes its own dependencies (for example JSZip, under MIT/GPLv3 dual licence, used here under MIT; bluebird, MIT; underscore, MIT; xmlbuilder, MIT; dingbat-to-unicode, BSD-2-Clause; lop, BSD-2-Clause; base64-js, MIT; sax, ISC). See the mammoth.js repository for their notices.

Full licence texts: `pdfjs-dist-6.5.438-LICENSE.txt`, `mammoth-1.13.1-LICENSE.txt` (also shipped inside the extension under `licenses/`).

## Icons (v2.2.1)

| Icons | Version | License | File(s) | Source |
|---|---|---|---|---|
| Lucide (`lucide-static`) | 1.94.0 | ISC License | `icons/lucide.svg` (a sprite with only the icons the extension uses, SVG paths unchanged) | https://lucide.dev · https://github.com/lucide-icons/lucide |

Built locally by `tools/make-icons.mjs` (no CDN, no remote requests). Full licence text: `lucide-1.94.0-LICENSE.txt` (also shipped inside the extension under `licenses/`). The small source badges on job rows (a letter on a colour) are drawn by Wazifati AI; no site logos are copied.

## Fonts (v2.1.0)

| Font | Version | License | File(s) | Source |
|---|---|---|---|---|
| IBM Plex Sans Arabic (Regular 400, Medium 500, SemiBold 600) | 1.101 (= @ibm/plex-sans-arabic 1.1.0, latest; google/fonts `ofl/ibmplexsansarabic`) | SIL Open Font License 1.1 (Reserved Font Name "Plex") | `fonts/IBMPlexSansArabic-*.woff2` | https://github.com/google/fonts/tree/main/ofl/ibmplexsansarabic |

The font files are the original TTFs converted to WOFF2 (format conversion only: no glyphs, names or metadata changed, no subsetting), loaded locally by the extension pages (no remote font requests). Full licence text: `IBMPlexSansArabic-OFL.txt` (also shipped inside the extension under `licenses/`).
