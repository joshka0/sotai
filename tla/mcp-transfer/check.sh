#!/usr/bin/env bash
# Model-check the MCP transfer protocol.
# Usage: tla/mcp-transfer/check.sh [mutants]
# With no argument: every instance, then every mutant, then the sync check.
# With "mutants": only the mutants.
# Exit: 0 pass, 1 property violated or tool error, 2 pass but the code that
# the model binds to changed since the sync commit in the verify skill, or
# transfer code exists while the sync commit is still pending.
set -euo pipefail
case "${1:-}" in ""|mutants) ;; *) echo "usage: $0 [mutants]"; exit 1;; esac
trap 'rc=$?; if [ "$rc" != 0 ] && [ "$rc" != 2 ]; then exit 1; fi' EXIT

here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"

# All invocations share model inputs and logs. Lock before touching scratch.
lock="$here/.run.lock"
if ! mkdir "$lock" 2>/dev/null; then
  echo "ERROR    another checker holds $lock"
  exit 1
fi
trap 'rc=$?; rmdir "$lock"; if [ "$rc" != 0 ] && [ "$rc" != 2 ]; then exit 1; fi; exit "$rc"' EXIT
skill="$repo/.claude/skills/verify-mcp-transfer/SKILL.md"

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

# tlc cfg log: runs TLC on "$module.tla". Returns TLC's exit status.
tlc() {
  local rc=0 module tmp
  tmp="$(mktemp -d "$run/java-tmp.XXXXXX")"
  module="$(sed -n 's/^\\\* Module: //p' "$run/$1")"
  case "$module" in Transfer|Permits|PermitLoss|Decode|Locks|Capacity) ;; *) echo "invalid module in $1"; return 1;; esac
  (cd "$run" && java -Djava.io.tmpdir="$tmp" -Xmx1536m -XX:ActiveProcessorCount=1 -XX:ParallelGCThreads=1 -XX:+UseParallelGC -cp "$jar" tlc2.TLC -workers 1 -lncheck final \
     -metadir "$run/states" -cleanup -config "$1" "$module.tla" >"$2" 2>&1) || rc=$?
  return "$rc"
}

# A mutant is caught only when TLC exits non-zero, prints its Expected
# line, and does not print the pass line. A cfg with no Expected line is
# an error.
run_mutants() {
  local status=0 cfg name expect rc required
  for required in metadata-before-store metadata-keeps-snapshot; do
    if [ ! -f "$here/mutants/$required.cfg" ]; then
      echo "ERROR    missing required mutant: $required"
      status=1
    fi
  done
  for cfg in "$here"/mutants/*.cfg; do
    name="$(basename "$cfg" .cfg)"
    expect="$(sed -n 's/^\\\* Expected: //p' "$cfg")"
    if [ -z "$expect" ]; then
      echo "ERROR    $name: no '\\* Expected:' line"
      status=1
      continue
    fi
    rc=0
    tlc "mutants/$name.cfg" "$run/mutant-$name.log" || rc=$?
    if [ "$rc" != 0 ] && grep -qE "$expect" "$run/mutant-$name.log" \
       && ! grep -q "No error has been found" "$run/mutant-$name.log"; then
      echo "caught   $name ($expect)"
    else
      echo "MISSED   $name (expected $expect, TLC exit $rc); log: $run/mutant-$name.log"
      status=1
    fi
  done
  python3 "$here/binding-mutants.py" "$repo" "$skill" || status=1
  return "$status"
}

if [ "${1:-}" = "mutants" ]; then
  run_mutants
  exit $?
fi

# An instance passes only when TLC exits 0 and prints the pass line.
status=0
instances=0
for path in "$here"/*.cfg; do
  [ -f "$path" ] || continue
  instances=$((instances + 1))
  cfg="$(basename "$path")"
  log="$run/tlc-$(basename "$cfg" .cfg).log"
  rc=0
  tlc "$cfg" "$log" || rc=$?
  if [ "$rc" = 0 ] && grep -q "No error has been found" "$log"; then
    echo "pass     $cfg ($(sed -n 's/.* \([0-9,]*\) distinct states found.*/\1/p' "$log" | tail -1) distinct states)"
  else
    echo "FAIL     $cfg (TLC exit $rc); log: $log"
    status=1
  fi
done
[ "$instances" -gt 0 ] || { echo "no instance cfg found in $here"; exit 1; }
[ "$status" = 0 ] || exit 1
run_mutants || exit 1

python3 "$here/bindings.py" "$repo" "$skill"
