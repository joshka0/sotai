#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
source_ref=${1:?Pass the reviewed committed product}
status=0
shift
if [ "$#" -eq 0 ]; then set -- skip-comparison skip-retirement allow-broadcast omit-owner-key load-foreign keep-private reopen-retired; fi
for mutant in "$@"; do
  case "$mutant" in
    skip-comparison) file=shared/expectedPrincipal.acceptance.test.ts; pattern='generated principal' ;;
    skip-retirement) file=web/src/app/expectedPrincipal.acceptance.test.ts; pattern='refusal retires synchronously' ;;
    allow-broadcast) file=web/src/app/expectedPrincipal.acceptance.sockets.test.ts; pattern='peer edits and awareness' ;;
    omit-owner-key) file=web/src/app/expectedPrincipal.acceptance.ownership.test.ts; pattern='complete owner and page strings' ;;
    load-foreign) file=web/src/app/expectedPrincipal.acceptance.ownership.test.ts; pattern='doc keeps A ownership' ;;
    keep-private) file=web/src/app/expectedPrincipal.acceptance.ui.test.tsx; pattern='background identity refresh' ;;
    reopen-retired) file=web/src/app/expectedPrincipal.acceptance.ui.test.tsx; pattern='refusal racing an old auth response' ;;
    *) echo 'Unknown runtime mutant'; exit 2 ;;
  esac
  started=$(date +%s)
  rc=0
  EXPECTED_PRINCIPAL_PRODUCT_REF="$source_ref" EXPECTED_PRINCIPAL_TEST_MUTANT="$mutant" gtimeout --kill-after=5s 90s ./node_modules/.bin/vitest run --config e2e/expected-principal/acceptance.vitest.config.ts "$file" -t "$pattern" --maxWorkers=1 --no-file-parallelism --testTimeout=5000 --hookTimeout=60000 --reporter=json --outputFile="artifacts/expected-principal-tests/runtime-mutant-$mutant.json" > "artifacts/expected-principal-tests/runtime-mutant-$mutant.log" 2>&1 || rc=$?
  printf '%s\n' "$rc" > "artifacts/expected-principal-tests/runtime-mutant-$mutant.exit"
  printf '%s exit %s\n' "$mutant" "$rc"
  if [ "$rc" -ne 1 ]; then status=1; continue; fi
  if ! node - "$source_ref" "$mutant" "$started" <<'NODE'
const fs = require('node:fs'), path = require('node:path');
const [source, mutant, started] = process.argv.slice(2), folder = 'artifacts/expected-principal-tests';
const result = JSON.parse(fs.readFileSync(`${folder}/runtime-mutant-${mutant}.json`));
const failed = result.testResults.flatMap(file => file.assertionResults).filter(test => test.status === 'failed');
const messages = failed.flatMap(test => test.failureMessages).join(' ');
const manifests = fs.readdirSync(folder).filter(name => /^pinned-loads-.*\.json$/.test(name)).filter(name => fs.statSync(path.join(folder, name)).mtimeMs >= Number(started) * 1000).map(name => JSON.parse(fs.readFileSync(path.join(folder, name))));
if (result.numFailedTests !== 1 || result.numPassedTests !== 0 || failed.length !== 1
  || !/AssertionError|TestingLibraryElementError|Unable to find role="button"/.test(messages) || /Test timed out|Failed to resolve|Cannot find module|Error while importing/.test(messages)
  || !manifests.some(item => item.source === source && item.mutant === mutant && item.mutations === 1)) process.exit(1);
console.log(`caught ${mutant}: ${failed[0].title}`);
NODE
  then status=1; fi
done
exit "$status"
