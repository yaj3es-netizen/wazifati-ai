#!/bin/sh
# One full, clean test pass against the RELEASE ARTIFACT:
#   build zip → unzip to a fresh folder → unit + browser fixtures → E2E core flows → E2E simple mode (Arabic browser)
#   → E2E Wazifati cloud (mock backend) → one summary line in test-output/passes.txt (with the zip's SHA-256).
# Usage: sh tools/test-pass.sh <pass-number> [all|a|b|c]
#   a = build + unzip + unit;  b = E2E core + E2E simple;  c = E2E cloud + summary line
#   (the stages exist for sandboxes with a 2-minute command limit; "all" runs everything in one go)
set -u
cd "$(dirname "$0")/.."
N=${1:-1}
STAGE=${2:-all}
V=$(node -p "require('./extension/manifest.json').version")
ZIP=dist/wazifati-extension-$V.zip
OUT=test-output
DIR=/tmp/waz-pass-$N
mkdir -p $OUT
if [ "$STAGE" = all ] || [ "$STAGE" = a ]; then
  node tools/build.mjs > $OUT/pass$N-build.log 2>&1; echo $? > $OUT/pass$N-build.rc
  rm -rf $DIR && mkdir -p $DIR && unzip -q $ZIP -d $DIR
  node tests/run-unit.mjs > $OUT/pass$N-unit.log 2>&1
fi
if [ "$STAGE" = all ] || [ "$STAGE" = b ]; then
  WAZ_EXT=$DIR node tests/e2e.mjs > $OUT/pass$N-e2e.log 2>&1
  WAZ_EXT=$DIR node tests/e2e-v11.mjs > $OUT/pass$N-e2e-simple.log 2>&1
fi
if [ "$STAGE" = all ] || [ "$STAGE" = c ]; then
  WAZ_EXT=$DIR node tests/e2e-cloud.mjs > $OUT/pass$N-e2e-cloud.log 2>&1
  B=$(cat $OUT/pass$N-build.rc)
  SHA=$(sha256sum $ZIP | cut -c1-64)
  rm -rf $DIR
  echo "pass $N $(date -u +%H:%M:%SZ) v$V build=$([ "$B" = 0 ] && echo ok || echo FAIL) sha256=$SHA | $(tail -1 $OUT/pass$N-unit.log) | $(tail -1 $OUT/pass$N-e2e.log) | $(tail -1 $OUT/pass$N-e2e-simple.log) | $(tail -1 $OUT/pass$N-e2e-cloud.log)" >> $OUT/passes.txt
  tail -1 $OUT/passes.txt
fi
