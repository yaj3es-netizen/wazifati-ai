#!/bin/sh
# Regenerates extension/privacy.html from PRIVACY.md (pandoc). Run after editing PRIVACY.md.
set -e
cd "$(dirname "$0")/.."
BODY=$(pandoc -f gfm -t html PRIVACY.md)
cat > extension/privacy.html <<HTML
<!doctype html>
<html lang="en" dir="ltr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Wazifati AI – Privacy policy</title><link rel="icon" href="icons/icon32.png"><link rel="stylesheet" href="css/page.css"></head>
<body><div class="page"><section>
$BODY
</section></div></body></html>
HTML
echo "privacy.html built"
