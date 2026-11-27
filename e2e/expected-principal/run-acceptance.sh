#!/usr/bin/env bash
# Each file gets its own bound and report. A startup timeout is not a product refusal.
set -euo pipefail
cd "$(dirname "$0")/../.."
export EXPECTED_PRINCIPAL_PRODUCT_REF=${1:?Pass the committed product source}
receipt=artifacts/expected-principal-tests
mkdir -p "$receipt"
status=0
for suite in routes sockets fence origin credentials rooms completion socketPreparation oauthRegistration; do
  case "$suite" in routes) file=server/expectedPrincipal.acceptance.test.ts ;; *) file="server/expectedPrincipal.acceptance.$suite.test.ts" ;; esac
  rc=0
  EXPECTED_PRINCIPAL_RUN_LABEL="final-$suite" EXPECTED_PRINCIPAL_RUN_TIMEOUT=180 bash e2e/expected-principal/run-local.sh --config e2e/expected-principal/acceptance.vitest.config.ts "$file" > "$receipt/final-$suite.console.log" 2>&1 || rc=$?
  printf '%s exit %s\n' "$suite" "$rc"
  if [ "$rc" -ne 0 ]; then status=1; fi
done
for suite in shared transport ui providers offline producers attachment form ownership retained; do
  case "$suite" in
    shared) file=shared/expectedPrincipal.acceptance.test.ts ;;
    transport) file=web/src/app/expectedPrincipal.acceptance.test.ts ;;
    providers) file=web/src/app/expectedPrincipal.acceptance.sockets.test.ts ;;
    ui|producers|form|retained) file="web/src/app/expectedPrincipal.acceptance.$suite.test.tsx" ;;
    *) file="web/src/app/expectedPrincipal.acceptance.$suite.test.ts" ;;
  esac
  rc=0
  gtimeout --kill-after=5s 90s ./node_modules/.bin/vitest run --config e2e/expected-principal/acceptance.vitest.config.ts "$file" --maxWorkers=1 --no-file-parallelism --testTimeout=5000 --hookTimeout=30000 --reporter=json --outputFile="$receipt/final-$suite.json" > "$receipt/final-$suite.log" 2>&1 || rc=$?
  printf '%s\n' "$rc" > "$receipt/final-$suite.exit"
  printf '%s exit %s\n' "$suite" "$rc"
  if [ "$rc" -ne 0 ]; then status=1; fi
done
exit "$status"
