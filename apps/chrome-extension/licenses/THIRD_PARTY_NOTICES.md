# Third-party notices – وظيفتي AI | Wazifati AI (Chrome extension)

Bundled, unmodified, inside the extension:

| Component | Version | License | File(s) | Source |
|---|---|---|---|---|
| pdf.js (`pdfjs-dist`, legacy build) | 4.10.38 | Apache License 2.0 | `lib/pdfjs/pdf.min.mjs`, `lib/pdfjs/pdf.worker.min.mjs` | https://github.com/mozilla/pdf.js |
| mammoth.js (browser build) | 1.8.0 | BSD 2-Clause | `lib/mammoth.browser.min.js` | https://github.com/mwilliamson/mammoth.js |
| IBM Plex Sans Arabic (woff2, Arabic + Latin subsets, weights 400/500/600/700, via `@fontsource/ibm-plex-sans-arabic` 5.3.1) | 2019 release | SIL Open Font License 1.1 | `fonts/plex-arabic-*.woff2` | https://github.com/IBM/plex |

The mammoth.js browser bundle includes its own dependencies (JSZip under MIT/GPLv3 dual licence, used under MIT; bluebird, MIT; underscore, MIT; xmlbuilder, MIT; dingbat-to-unicode, BSD-2-Clause; lop, BSD-2-Clause; base64-js, MIT; sax, ISC).

Full licence texts: `pdfjs-dist-4.10.38-LICENSE.txt`, `mammoth-1.8.0-LICENSE.txt`, `IBM-Plex-Sans-Arabic-OFL-1.1.txt` (also shipped inside the extension under `licenses/`).

Icons and store artwork are original (drawn by `tools/make_icons.py` / `tools/store-images.mjs`).
