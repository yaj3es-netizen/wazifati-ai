#!/usr/bin/env bash
# Verification phases of a clean pass. Usage: scripts/pass.sh <pass-number> <phase> [phase…]
#   phases: static | build | bundle | e2e-flows | e2e-a11y | e2e-screens | e2e-real
# Logs: test-output/pass<N>-<phase>.log ; summary line appended to test-output/passes.txt
set -uo pipefail
cd "$(dirname "$0")/.."
N="$1"; shift; mkdir -p test-output
export NEXT_TELEMETRY_DISABLED=1 NO_PROXY=127.0.0.1,localhost no_proxy=127.0.0.1,localhost
start_servers() {
  pkill -f "mock/server.mjs" 2>/dev/null; pkill -f "serve-standalone.mjs" 2>/dev/null; pkill -f "standalone/server.js" 2>/dev/null; sleep 1
  (MOCK_PORT=4010 nohup node mock/server.mjs > test-output/mock.log 2>&1 &)
  (PORT=3100 API_ORIGIN=http://127.0.0.1:4010 nohup node scripts/serve-standalone.mjs > test-output/web.log 2>&1 &)
  if [ -n "${REAL_API:-}" ]; then (PORT=3101 API_ORIGIN="$REAL_API" nohup node scripts/serve-standalone.mjs > test-output/web-real.log 2>&1 &); fi
  for i in $(seq 1 30); do curl -sf -o /dev/null http://127.0.0.1:3100/onboarding && curl -sf -o /dev/null http://127.0.0.1:4010/__mock/health && break; sleep 1; done
}
ALL=0
for PHASE in "$@"; do
LOG="test-output/pass${N}-${PHASE}.log"
case "$PHASE" in
  static) { npx tsc --noEmit && npx eslint . --max-warnings=0; } > "$LOG" 2>&1 ;;
  build) { rm -rf .next && npx next build && start_servers; } > "$LOG" 2>&1 ;;
  bundle) node scripts/bundle-size.mjs > "$LOG" 2>&1 ;;
  e2e-flows) npx playwright test e2e/onboarding.spec.ts e2e/dashboard.spec.ts --project=desktop --reporter=line > "$LOG" 2>&1 ;;
  e2e-a11y) npx playwright test e2e/a11y.spec.ts --project=desktop --reporter=line > "$LOG" 2>&1 ;;
  e2e-screens) npx playwright test e2e/screens.spec.ts --reporter=line > "$LOG" 2>&1 ;;
  e2e-real) npx playwright test --project=real-backend --reporter=line > "$LOG" 2>&1 ;;
  *) echo "unknown phase $PHASE"; exit 2 ;;
esac
RC=$?
SUMMARY=$(grep -Eo "[0-9]+ (passed|failed|flaky|skipped)" "$LOG" | tr '\n' ' ')
echo "pass${N} ${PHASE} rc=${RC} ${SUMMARY}" | tee -a test-output/passes.txt
[ $RC -ne 0 ] && ALL=$RC
done
exit $ALL
