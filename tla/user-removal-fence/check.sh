#!/usr/bin/env bash
# Model-check the user removal write fence (ADR 0012).
# Usage: tla/user-removal-fence/check.sh [mutants|witnesses]
# With no argument: every instance, mutant and witness, then the sync check.
# With an argument: only that group of expected failures.
# Exit: 0 pass, 1 property violated or tool error, 2 pass but the code that
# the model binds to changed since the sync commit in the verify skill, or
# fence code exists while the sync commit is still pending.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"

# Claim shared scratch before copying inputs or starting Java.
lock="$here/.run.lock"
if ! mkdir "$lock" 2>/dev/null; then
  echo "ERROR    another fence checker holds $lock"
  exit 1
fi
trap 'rmdir "$lock"' EXIT
skill="$repo/.claude/skills/verify-user-removal-fence/SKILL.md"

tla_version="1.7.4"
tla_sha256="936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88"
jar="$HOME/.cache/folio-tla/$tla_version/tla2tools.jar"
if [ ! -f "$jar" ]; then
  mkdir -p "$(dirname "$jar")"
  curl -fsSL -o "$jar" "https://github.com/tlaplus/tlaplus/releases/download/v$tla_version/tla2tools.jar"
fi
echo "$tla_sha256  $jar" | shasum -a 256 -c --quiet

run="$here/.run"
mkdir -p "$run/mutants" "$run/witnesses"
cp "$here"/*.tla "$here"/*.cfg "$run/"
cp "$here"/mutants/*.cfg "$run/mutants/"
cp "$here"/witnesses/*.cfg "$run/witnesses/"

# tlc cfg log: runs the configured module (the original model by default).
tlc() {
  local rc=0 tmp module
  module="$(sed -n 's/^\\\* Module: //p' "$here/$1")"
  module="${module:-UserRemovalFence}"
  tmp="$(mktemp -d "$run/java-tmp.XXXXXX")"
  (cd "$run" && java -Djava.io.tmpdir="$tmp" -Xmx1536m -XX:ActiveProcessorCount=1 -XX:ParallelGCThreads=1 -XX:+UseParallelGC -cp "$jar" tlc2.TLC -workers 1 -lncheck final \
     -metadir "$run/states" -cleanup -config "$1" "$module.tla" >"$2" 2>&1) || rc=$?
  return "$rc"
}

# A mutant or witness is caught only when TLC exits non-zero, prints its Expected
# line, and does not print the pass line. A cfg with no Expected line is
# an error.
run_expected_failures() {
  local status=0 cfg name expect rc kind
  kind="$1"
  for cfg in "$here"/"$kind"/*.cfg; do
    name="$(basename "$cfg" .cfg)"
    expect="$(sed -n 's/^\\\* Expected: //p' "$cfg")"
    if [ -z "$expect" ]; then
      echo "ERROR    $name: no '\\* Expected:' line"
      status=1
      continue
    fi
    rc=0
    tlc "$kind/$name.cfg" "$run/$kind-$name.log" || rc=$?
    if [ "$rc" != 0 ] && grep -qE "$expect" "$run/$kind-$name.log" \
       && ! grep -q "No error has been found" "$run/$kind-$name.log"; then
      echo "$kind   $name ($expect)"
    else
      echo "MISSED   $name (expected $expect, TLC exit $rc); log: $run/$kind-$name.log"
      status=1
    fi
  done
  return "$status"
}

if [ "${1:-}" = "mutants" ] || [ "${1:-}" = "witnesses" ]; then
  run_expected_failures "$1"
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
run_expected_failures mutants || exit 1
run_expected_failures witnesses || exit 1

sync="$(sed -n 's/^Sync commit: `\([0-9a-z]*\)`.*/\1/p' "$skill")"
if [ "$sync" = "pending" ]; then
  # No fence code yet: the model is the design contract. Once the removal
  # transaction or a fence query exists, a person must bind the model to it.
  # Production code only (server/, db/): the gate under e2e/ names them too.
  landed="$(cd "$repo" && {
    [ ! -e server/authorization/removeUser.ts ] || echo server/authorization/removeUser.ts
    grep -rliE 'disabled[[:space:]]*=[[:space:]]*false[[:space:]]+FOR[[:space:]]+SHARE' server db \
      --include='*.ts' --include='*.js' --include='*.mjs' --include='*.sql' 2>/dev/null || true
  } | sort -u)"
  if [ -n "$landed" ]; then
    echo "STALE: fence code exists, but the sync commit is pending. Bind the model to it:"
    printf '  %s\n' $landed
    exit 2
  fi
  echo "design mode: no fence code yet (sync commit pending)"
  exit 0
fi

covered=()
while IFS= read -r f; do covered+=("$f"); done < <(sed -n '/^<!-- coverage:start -->/,/^<!-- coverage:end -->/s/^- `\([^`]*\)`.*/\1/p' "$skill")
[ "${#covered[@]}" -gt 0 ] || { echo "no coverage list in $skill"; exit 1; }
changed="$(cd "$repo" && git diff --name-only "$sync" -- "${covered[@]}")"
if [ -n "$changed" ]; then
  echo "STALE: covered code changed since sync commit $sync. Check the model against it:"
  printf '  %s\n' $changed
  exit 2
fi
echo "in sync with $sync"
