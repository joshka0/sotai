#!/usr/bin/env bash
# Model-check the page index protocol (ADR 0025).
# Usage: tla/page-index/check.sh [mutants]
# No argument: every instance, every mutant, then the sync check.
#   mutants   only the design mutants
# The findings at main (5a56945) are history: counterexamples/configs/ and
# their traces in counterexamples/. Phase 2 removed the code they describe.
# Exit: 0 pass, 1 property violated, mutant missed, or tool error,
# 2 pass but the code that the model binds to changed since the sync commit.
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
skill="$repo/.claude/skills/verify-page-index/SKILL.md"

tla_version="1.7.4"
tla_sha256="936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88"
jar="$HOME/.cache/sotai-tla/$tla_version/tla2tools.jar"
if [ ! -f "$jar" ]; then
  mkdir -p "$(dirname "$jar")"
  curl -fsSL -o "$jar" "https://github.com/tlaplus/tlaplus/releases/download/v$tla_version/tla2tools.jar"
fi
echo "$tla_sha256  $jar" | shasum -a 256 -c --quiet

run="$here/.run"
mkdir -p "$run/mutants"
cp "$here"/*.tla "$here"/*.cfg "$run/"
cp "$here"/mutants/*.cfg "$run/mutants/"

# tlc cfg log: one TLC process, one worker (other agents share the CPUs).
tlc() {
  local rc=0
  (cd "$run" && java -Xmx3g -XX:ActiveProcessorCount=1 -XX:+UseSerialGC -cp "$jar" tlc2.TLC -workers 1 -lncheck final \
     -metadir "$run/states" -cleanup -config "$1" MC.tla >"$2" 2>&1) || rc=$?
  return "$rc"
}

# A mutant is caught only when TLC exits non-zero, prints its
# Expected line, and does not print the pass line. A cfg with no Expected
# line is an error. The formatted trace goes next to the log.
run_expected() {
  local dir="$1" status=0 cfg name expect rc log
  for cfg in "$here/$dir"/*.cfg; do
    name="$(basename "$cfg" .cfg)"
    expect="$(sed -n 's/^\\\* Expected: //p' "$cfg")"
    if [ -z "$expect" ]; then
      echo "ERROR    $dir/$name: no '\\* Expected:' line"
      status=1
      continue
    fi
    log="$run/$dir-$name.log"
    rc=0
    tlc "$dir/$name.cfg" "$log" || rc=$?
    python3 -I "$here/format_trace.py" "$log" >"$run/$dir-$name.trace" || true
    if [ "$rc" != 0 ] && grep -qE "$expect" "$log" && ! grep -q "No error has been found" "$log"; then
      echo "caught   $dir/$name ($expect)"
    else
      echo "MISSED   $dir/$name (expected $expect, TLC exit $rc); log: $log"
      status=1
    fi
  done
  return "$status"
}

case "${1:-}" in
  mutants) run_expected mutants; exit $? ;;
  "") ;;
  *) echo "usage: $0 [mutants]"; exit 1 ;;
esac

# An instance passes only when TLC exits 0 and format_trace.py finds the
# completion line.
status=0
instances=0
for path in "$here"/*.cfg; do
  instances=$((instances + 1))
  cfg="$(basename "$path")"
  log="$run/tlc-$(basename "$cfg" .cfg).log"
  rc=0
  tlc "$cfg" "$log" || rc=$?
  printf '%s: ' "$cfg"
  if [ "$rc" = 0 ] && python3 -I "$here/format_trace.py" "$log"; then :; else
    [ "$rc" = 0 ] || echo "TLC exit $rc"
    echo "log: $log"
    status=1
  fi
done
[ "$instances" -gt 0 ] || { echo "no instance cfg found in $here"; exit 1; }
[ "$status" = 0 ] || exit 1
run_expected mutants || exit 1

sync="$(sed -n 's/^Sync commit: `\([0-9a-z]*\)`.*/\1/p' "$skill")"
[ -n "$sync" ] || { echo "ERROR    no sync commit in $skill"; exit 1; }
covered=()
while IFS= read -r f; do covered+=("$f"); done < <(sed -n '/^<!-- coverage:start -->/,/^<!-- coverage:end -->/s/^- `\([^`]*\)`.*/\1/p' "$skill")
# Covered paths may name files that do not exist yet (the phase 2 writer,
# sweeper and migration): a new file, committed or not, is drift too.
changed="$(cd "$repo" && { git diff --name-only "$sync" -- "${covered[@]}"; git ls-files --others --exclude-standard -- "${covered[@]}"; })"
if [ -n "$changed" ]; then
  echo "STALE: covered code changed since sync commit $sync. Check the model against it:"
  printf '  %s\n' $changed
  exit 2
fi
echo "in sync with $sync"
