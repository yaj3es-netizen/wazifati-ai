#!/bin/sh
# Regenerates extension/privacy.html from PRIVACY.md (pandoc). Run after editing PRIVACY.md.
set -e
cd "$(dirname "$0")/.."
BODY=$(pandoc -f gfm -t html PRIVACY.md)
cat > extension/privacy.html <<HTML
<!doctype html>
<html lang="en" dir="ltr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>وظيفتي AI | Wazifati AI – Privacy policy</title><link rel="stylesheet" href="css/page.css"></head>
<body><div class="page"><section>
$BODY
</section></div></body></html>
HTML

# the Arabic summary reads right-to-left
python3 - <<'PY'
p = 'extension/privacy.html'; s = open(p, encoding='utf-8').read()
i = s.index('<h2 id="سياسة')
s = s[:i] + '<div dir="rtl" lang="ar">' + s[i:].replace('</section></div></body></html>', '</div></section></div></body></html>')
open(p, 'w', encoding='utf-8').write(s)
PY
echo "privacy.html built"
