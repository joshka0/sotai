#!/usr/bin/env bash
# Model-check assistant runtime ordering (ADR 0016).
# Usage: tla/assistant-runtime/check.sh [mutants | instance CONFIG.cfg]
# With no argument: source instances (stop on failure), then every mutant,
# then the sync check. Exit 0 still requires every source instance and mutant.
# With "mutants": only the mutants.
# Exit: 0 pass, 1 property violated or tool error, 2 pass but the code that
# the model binds to changed since the sync commit in the verify skill, or
# the source binding is still pending.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
skill="$repo/.claude/skills/verify-assistant-runtime/SKILL.md"
workers="${ASSISTANT_TLC_WORKERS:-1}"
case "$workers" in
  1|2|3|4) ;;
  *) echo "ERROR    ASSISTANT_TLC_WORKERS must be 1, 2, 3, or 4"; exit 1 ;;
esac

# Source and mutation checks share scratch files. Claim them before any copy.
lock="$here/.run.lock"
if ! mkdir "$lock" 2>/dev/null; then
  echo "ERROR    another runtime checker holds $lock"
  exit 1
fi
trap 'rmdir "$lock"' EXIT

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
if [ -d "$here/mutants" ]; then cp "$here"/mutants/*.cfg "$run/mutants/"; fi

# A configuration may select the focused two-run module.
tlc() {
  local rc=0 module tmp heap=3g
  case "$1" in MC.cfg|Lifecycle.cfg) heap=5g ;; esac
  module="$(sed -n 's/^\\\* Module: //p' "$run/$1")"
  module="${module:-AssistantRuntime}"
  case "$module" in
    AssistantRuntime|RuntimeSwitch|ToolWrites|StopDrain|RunGrant) ;;
    *) echo "ERROR    unsupported module: $module"; return 1 ;;
  esac
  tmp="$(mktemp -d "$run/java-tmp.XXXXXX")"
  (cd "$run" && java -Djava.io.tmpdir="$tmp" -Xmx"$heap" -XX:ActiveProcessorCount="$workers" -XX:+UseSerialGC -cp "$jar" tlc2.TLC -workers "$workers" -lncheck final \
     -metadir "$run/states" -cleanup -config "$1" "$module.tla" >"$2" 2>&1) || rc=$?
  printf '%s\n' "$rc" > "$2.exit"
  return "$rc"
}

# A mutant is caught only when TLC exits non-zero, prints its Expected
# line, and does not print the pass line. A cfg with no Expected line is
# an error.
run_mutants() {
  local status=0 count=0 cfg name expect rc expected_rc required
  for required in cursor-send-before-check tool-call-before-check old-abort-order \
                  provider-switch duplicate-terminal missing-terminal unanswered-shutdown \
                  cache-revision-regression shutdown-before-terminal missing-terminal-abort \
                  admission-before-drain cursor-operation-without-check progress-after-close \
                  registration-stale-revision registration-without-drain \
                  admission-waits-for-settlement timeout-does-not-settle timeout-keeps-registry \
                  timeout-revives-signal timeout-publishes-progress shutdown-accepts-storage-failure \
                  terminal-rejection-without-failure terminal-update-without-match \
                  write-start-after-abort autocommit-start-after-abort autocommit-without-drain \
                  terminal-before-write-commit removal-terminal-before-write-commit \
                  off-success-before-write-drain room-save-outside-run room-publish-before-commit \
                  stop-misses-deadline unconfirmed-run-completes \
                  grant-tool-after-stop grant-write-after-stop grant-terminal-before-commit \
                  grant-65th-call-allowed grant-call-without-revocation-check \
                  grant-disable-without-revoke; do
    if [ ! -f "$here/mutants/$required.cfg" ]; then
      echo "ERROR    missing required mutant: $required"
      status=1
    fi
  done
  for cfg in "$here"/mutants/*.cfg; do
    [ -f "$cfg" ] || continue
    count=$((count + 1))
    name="$(basename "$cfg" .cfg)"
    expect="$(sed -n 's/^\\\* Expected: //p' "$cfg")"
    if [ -z "$expect" ]; then
      echo "ERROR    $name: no '\\* Expected:' line"
      status=1
      continue
    fi
    rc=0
    tlc "mutants/$name.cfg" "$run/mutant-$name.log" || rc=$?
    case "$expect" in
      "Invariant "*" is violated") expected_rc=12 ;;
      "Temporal properties were violated") expected_rc=13 ;;
      *) echo "ERROR    $name: unsupported expected failure"; status=1; continue ;;
    esac
    if [ "$rc" = "$expected_rc" ] && grep -qF "$expect" "$run/mutant-$name.log" \
       && ! grep -q "No error has been found" "$run/mutant-$name.log"; then
      echo "caught   $name ($expect)"
    else
      echo "MISSED   $name (expected $expect, TLC exit $rc); log: $run/mutant-$name.log"
      status=1
    fi
  done
  if [ "$count" = 0 ]; then
    echo "INCOMPLETE: no runtime mutants"
    return 1
  fi
  return "$status"
}

# Read current source defaults; timers are expiry events in the finite model.
for config in "$run"/*.cfg "$run"/mutants/*.cfg; do
  [ -f "$config" ] || continue
  python3 "$here/bind-constants.py" "$repo" "$config"
done

# Diagnostics use the same lock, bound inputs, heap and TLC invocation.
# A single-instance pass does not check the other instances, mutants or sync.
if [ "${1:-}" = "instance" ]; then
  cfg="${2:-}"
  case "$cfg" in
    ""|*/*|.*) echo "ERROR    expected a source configuration basename"; exit 1 ;;
  esac
  [ -f "$here/$cfg" ] || { echo "ERROR    missing source instance: $cfg"; exit 1; }
  log="$run/tlc-${cfg%.cfg}.log"
  rc=0
  tlc "$cfg" "$log" || rc=$?
  if [ "$rc" = 0 ] && grep -q "No error has been found" "$log"; then
    echo "pass     $cfg; log: $log"
    exit 0
  fi
  echo "FAIL     $cfg (TLC exit $rc); log: $log"
  [ "$rc" != 0 ] || exit 1
  exit "$rc"
fi

if [ "${1:-}" = "mutants" ]; then
  run_mutants
  exit $?
fi

# An instance passes only when TLC exits 0 and prints the pass line.
status=0
instances=0
for path in "$here/GrantRevocation.cfg" "$here/GrantDisabled.cfg" "$here/GrantEnded.cfg" "$here/GrantSafety.cfg" \
            "$here/StopAnswers.cfg" "$here/RoomToolWrites.cfg" "$here/ToolWrites.cfg" "$here/AutocommitWrites.cfg" "$here/AutocommitTerminal.cfg" "$here/ToolWriteResponses.cfg" "$here/Switch.cfg" "$here/AdmissionRace.cfg" \
            "$here/Cursor.cfg" "$here/PolicyStorage.cfg" \
            "$here/Abort.cfg" "$here/Off.cfg" "$here/Shutdown.cfg" \
            "$here/Cache.cfg" "$here/MC.cfg" "$here/Lifecycle.cfg"; do
  if [ ! -f "$path" ]; then
    echo "ERROR    missing required source instance: $path"
    exit 1
  fi
  instances=$((instances + 1))
  cfg="$(basename "$path")"
  log="$run/tlc-$(basename "$cfg" .cfg).log"
  rc=0
  tlc "$cfg" "$log" || rc=$?
  if [ "$rc" = 0 ] && grep -q "No error has been found" "$log"; then
    echo "pass     $cfg ($(sed -n 's/.* \([0-9,]*\) distinct states found.*/\1/p' "$log" | tail -1) distinct states)"
  else
    echo "FAIL     $cfg (TLC exit $rc); log: $log"
    exit 1
  fi
done
[ "$instances" -gt 0 ] || { echo "no instance cfg found in $here"; exit 1; }
run_mutants || status=1
[ "$status" = 0 ] || exit 1

sync="$(sed -n 's/^Sync commit: `\([0-9a-z]*\)`.*/\1/p' "$skill")"
if [ "$sync" = "pending" ]; then
  echo "STALE: runtime source binding is pending"
  exit 2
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
