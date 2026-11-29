#!/usr/bin/env bash
# Model-check the layer 1 page write protocol (ADR 0007, amendment 2026-10-22).
# Usage: tla/page-write-order/check.sh [mutants]
# With no argument: every instance, then every mutant, then the sync check.
# With "mutants": only the mutants.
# Exit: 0 pass, 1 property violated or tool error, 2 pass but the code that
# the model binds to changed since the sync commit in the verify skill, or
# layer 1 code exists while the sync commit is still pending.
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
skill="$repo/.claude/skills/verify-page-write-order/SKILL.md"

tla_version="1.7.4"
tla_sha256="936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88"
jar="$HOME/.cache/folio-tla/$tla_version/tla2tools.jar"
if [ ! -f "$jar" ]; then
  mkdir -p "$(dirname "$jar")"
  curl -fsSL -o "$jar" "https://github.com/tlaplus/tlaplus/releases/download/v$tla_version/tla2tools.jar"
fi
echo "$tla_sha256  $jar" | shasum -a 256 -c --quiet

run="$here/.run"
mkdir -p "$run/mutants"
cp "$here"/*.tla "$here"/*.cfg "$run/"
cp "$here"/mutants/*.cfg "$run/mutants/"

# tlc cfg log: runs TLC on the spec module that the cfg names in a
# "\* Spec:" line (default MC.tla). Returns TLC's exit status.
tlc() {
  local spec
  local cfg="$1"
  case "$cfg" in /*) ;; *) cfg="$run/$cfg" ;; esac
  spec="$(sed -n 's/^\\\* Spec: //p' "$cfg")"
  [ -n "$spec" ] || spec="MC.tla"
  local rc=0
  (cd "$run" && java -Xmx1536m -XX:ActiveProcessorCount=1 -XX:ParallelGCThreads=1 -XX:+UseParallelGC -cp "$jar" tlc2.TLC -workers 1 \
     -metadir "$run/states" -cleanup -config "$1" "$spec" >"$2" 2>&1) || rc=$?
  return "$rc"
}

# A mutant is caught only when TLC exits non-zero, prints its Expected
# line, and does not print the pass line. A cfg with no Expected line is
# an error.
run_mutants() {
  local status=0 cfg name expect rc
  for cfg in "$here"/mutants/*.cfg; do
    name="$(basename "$cfg" .cfg)"
    expect="$(sed -n 's/^\\\* Expected: //p' "$cfg")"
    if [ -z "$expect" ]; then
      echo "ERROR    $name: no '\\* Expected:' line"
      status=1
      continue
    fi
    rc=0
    tlc "$cfg" "$run/mutant-$name.log" || rc=$?
    if [ "$rc" != 0 ] && grep -qE "$expect" "$run/mutant-$name.log" \
       && ! grep -q "No error has been found" "$run/mutant-$name.log"; then
      echo "caught   $name ($expect)"
    else
      echo "MISSED   $name (expected $expect, TLC exit $rc); log: $run/mutant-$name.log"
      status=1
    fi
  done
  return "$status"
}

if [ "${1:-}" = "mutants" ]; then
  run_mutants
  exit $?
fi

# An instance passes only when TLC exits 0 and format_trace.py finds the
# completion line.
status=0
# Every cfg next to this script is an instance; mutants/ holds the mutants.
instances=0
for path in "$here"/*.cfg; do
  [ -f "$path" ] || continue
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
run_mutants || exit 1

sync="$(sed -n 's/^Sync commit: `\([0-9a-z]*\)`.*/\1/p' "$skill")"
if [ "$sync" = "pending" ]; then
  # No layer 1 code yet: the model is the design contract. Once code that
  # names the layer 1 tables exists, a person must bind the model to it.
  # Production code only (server/, db/): the gate under e2e/ names them too.
  landed="$(cd "$repo" && grep -rlE 'page_content|page_versions' server db \
    --include='*.ts' --include='*.tsx' --include='*.js' --include='*.mjs' \
    --include='*.cjs' --include='*.sql' 2>/dev/null || true)"
  if [ -n "$landed" ]; then
    echo "STALE: layer 1 code exists, but the sync commit is pending. Bind the model to it:"
    printf '  %s\n' $landed
    exit 2
  fi
  echo "design mode: no layer 1 code yet (sync commit pending)"
  exit 0
fi

covered=()
while IFS= read -r f; do covered+=("$f"); done < <(sed -n '/^<!-- coverage:start -->/,/^<!-- coverage:end -->/s/^- `\([^`]*\)`.*/\1/p' "$skill")
changed="$(cd "$repo" && git diff --name-only "$sync" -- "${covered[@]}")"
if [ -n "$changed" ]; then
  echo "STALE: covered code changed since sync commit $sync. Check the model against it:"
  printf '  %s\n' $changed
  exit 2
fi
echo "in sync with $sync"
