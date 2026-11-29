#!/usr/bin/env bash
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"

# All invocations share model inputs and logs. Lock before touching scratch.
lock="$here/.run.lock"
if ! mkdir "$lock" 2>/dev/null; then
  echo "ERROR    another checker holds $lock"
  exit 1
fi
trap 'rmdir "$lock"' EXIT
jar="$HOME/.cache/folio-tla/1.7.4/tla2tools.jar"
echo "936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88  $jar" | shasum -a 256 -c --quiet
mkdir -p "$here/.run"
attempts="$(cd "$repo" && node --import tsx --input-type=module -e 'import { OCR_MAX_ATTEMPTS } from "./server/ocr/limits.ts"; console.log(OCR_MAX_ATTEMPTS)')"
for name in Ocr no-blob-check no-live-check no-identity-check no-kind-check failed-text no-running-recovery unbounded-retry stale-index-rev; do
  cat "$here/$name.cfg" > "$here/.run/$name.cfg"
  echo "CONSTANT MaxAttempts = $attempts" >> "$here/.run/$name.cfg"
  rc=0
  (cd "$here" && java -XX:+UseParallelGC -cp "$jar" tlc2.TLC -workers 2 -cleanup \
    -metadir "$here/.run/states" -config "$here/.run/$name.cfg" Ocr.tla >"$here/.run/$name.log" 2>&1) || rc=$?
  if [ "$name" = Ocr ]; then
    if [ "$rc" != 0 ] || ! grep -q 'No error has been found' "$here/.run/$name.log"; then
      cat "$here/.run/$name.log"; exit 1
    fi
    echo 'PASS publication, failed outcomes, recovery and bounded attempts'
  else
    if [ "$rc" = 0 ] || ! grep -qE 'Invariant (CurrentTextOnly|IndexedTextWasCurrent|NoInvalidPublication|RecoveredRunningRows|BoundedAttempts) is violated' "$here/.run/$name.log"; then
      cat "$here/.run/$name.log"; exit 1
    fi
    echo "caught $name"
  fi
done
skill="$repo/.claude/skills/verify-pdf-ocr/SKILL.md"
sync="$(sed -n 's/^Sync commit: `\([0-9a-z]*\)`.*/\1/p' "$skill")"
changed="$(cd "$repo" && git diff --name-only "$sync" -- server/ocr server/content/binaryPages.ts server/content/indexRow.ts server/content/pageOrderIcon.ts server/content/pageContent.ts server/content/derivedWrites.ts server/storage.ts server/authorization/store.ts server/trash/restoreRows.ts server/index.ts server/filePages.ts db/migrations/056_page_ocr.sql db/migrations/057_ocr_attempts.sql db/migrations/064_page_index_consistency.sql server/indexV2/indexPage.ts server/indexV2/indexRun.ts server/indexV2/sweeper.ts server/htmlArtifacts.pure.ts)"
[ -z "$changed" ] || { echo "STALE: $changed"; exit 2; }
echo "in sync with $sync"
