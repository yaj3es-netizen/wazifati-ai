#!/bin/sh
# One full test pass: build zip → unit + autofill → E2E (v1.0 flows) → E2E-v11 (simple mode, AI rotation, auto-step…) →
# E2E-v2 (one click EN/AR, dashboard, migration) → E2E-v22 (strict city, sources, filters, insights, sending, one key) →
# E2E-v221 (local sources: Makkah strict + Nearby counts vs Node, warm-up tab, Bayt, switches, outreach, local time) →
# click audit (every control in EN light, AR dark, AR light, EN dark),
# all against the UNZIPPED release artifact. Usage: sh tools/test-pass.sh <pass-number>
set -u
cd "$(dirname "$0")/.."
N=${1:-1}
V=$(node -p "require('./extension/manifest.json').version")
mkdir -p test-output
node tools/build.mjs > test-output/pass$N-build.log 2>&1; B=$?
rm -rf /tmp/wazifati-zip && mkdir -p /tmp/wazifati-zip && unzip -q dist/wazifati-ai-$V.zip -d /tmp/wazifati-zip
node tests/run-unit.mjs > test-output/pass$N-unit.log 2>&1
WAZIFATI_EXT=/tmp/wazifati-zip node tests/e2e.mjs > test-output/pass$N-e2e.log 2>&1
WAZIFATI_EXT=/tmp/wazifati-zip node tests/e2e-v11.mjs > test-output/pass$N-e2e11.log 2>&1
WAZIFATI_EXT=/tmp/wazifati-zip node tests/e2e-v2.mjs > test-output/pass$N-e2e2.log 2>&1
WAZIFATI_EXT=/tmp/wazifati-zip node tests/e2e-v22.mjs > test-output/pass$N-e2e22.log 2>&1
WAZIFATI_EXT=/tmp/wazifati-zip node tests/e2e-v221.mjs > test-output/pass$N-e2e221.log 2>&1
WAZIFATI_EXT=/tmp/wazifati-zip node tests/click-audit.mjs > test-output/pass$N-audit.log 2>&1
echo "pass $N $(date -u +%H:%M:%SZ) v$V build=$([ $B = 0 ] && echo ok || echo FAIL) | $(tail -1 test-output/pass$N-unit.log) | $(tail -1 test-output/pass$N-e2e.log) | $(tail -1 test-output/pass$N-e2e11.log) | $(tail -1 test-output/pass$N-e2e2.log) | $(tail -1 test-output/pass$N-e2e22.log) | $(tail -1 test-output/pass$N-e2e221.log) | $(tail -1 test-output/pass$N-audit.log) | sha256=$(sha256sum dist/wazifati-ai-$V.zip | cut -c1-16)" >> test-output/passes-v$V.txt
tail -1 test-output/passes-v$V.txt
