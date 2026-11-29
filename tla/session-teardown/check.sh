#!/usr/bin/env bash
# Exit 0: bound source and all checks pass. Exit 1: model/tool failure.
# Exit 2: model checks pass, but source binding is pending or stale.
# "mutants" checks only mutants; it does not certify source or the model.
set -euo pipefail

case "${1:-}" in
  ""|mutants) ;;
  *) echo "Usage: bash tla/session-teardown/check.sh [mutants]"; exit 1 ;;
esac
[ "$#" -le 1 ] || { echo "ERROR: too many arguments"; exit 1; }
here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
skill="$repo/.claude/skills/verify-session-teardown/SKILL.md"
lock="$here/.run.lock"
if ! mkdir "$lock" 2>/dev/null; then
  echo "ERROR: another session teardown checker holds $lock"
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
mkdir -p "$run/mutants" "$run/witnesses" "$run/models"
cp "$here"/*.tla "$here/MC.cfg" "$here/check.sh" "$here/source-sync.py" "$here/source-bindings.json" "$run/"
cp "$skill" "$run/verify-skill.md"
cp "$here/check-source-mutant.py" "$here/source-mutant.config.mjs" "$run/"
mkdir -p "$run/native-inputs"
cp "$repo/web/src/app/fk/agentSurface/pageAgent.ts" "$repo/web/src/app/fk/agentSurface/pageAgent.regression.test.ts" "$repo/vitest.config.ts" "$run/native-inputs/"
cp "$here"/mutants/*.cfg "$run/mutants/"
cp "$here"/witnesses/*.cfg "$run/witnesses/"
cp "$here"/models/*.cfg "$run/models/"
: > "$run/check.log"
printf 'kind\tname\ttlc_exit\tdistinct_states\tresult\n' > "$run/results.tsv"
{
  date -u '+date=%Y-%m-%dT%H:%M:%SZ'
  printf 'source_head=%s\n' "$(git -C "$repo" rev-parse HEAD)"
  printf 'command=bash tla/session-teardown/check.sh'
  if [ "$#" -gt 0 ]; then printf ' %s' "$1"; fi
  printf '\n'
  printf 'tlc_version=%s\njar_sha256=%s\nworkers=1\nheap=1536m\n' "$tla_version" "$tla_sha256"
  java -version 2>&1
} > "$run/environment.txt"
(cd "$run" && shasum -a 256 *.tla MC.cfg check.sh source-sync.py source-bindings.json verify-skill.md check-source-mutant.py source-mutant.config.mjs native-inputs/* models/*.cfg mutants/*.cfg witnesses/*.cfg) > "$run/inputs.sha256"

say() { printf '%s\n' "$*" | tee -a "$run/check.log"; }
tlc() {
  local rc=0 tmp heap=1536m
  tmp="$(mktemp -d "$run/java-tmp.XXXXXX")"
  (cd "$run" && java -Djava.io.tmpdir="$tmp" -Xmx"$heap" \
    -XX:ActiveProcessorCount=1 -XX:+UseSerialGC -cp "$jar" tlc2.TLC \
    -workers 1 -lncheck final -metadir "$run/states" -cleanup \
    -config "$1" "${3:-SessionTeardown}.tla" > "$2" 2>&1) || rc=$?
  return "$rc"
}
record() {
  local states
  states="$(sed -n 's/.* \([0-9,]*\) distinct states found.*/\1/p' "$run/$2.log" | tail -1)"
  printf '%s\t%s\t%s\t%s\t%s\n' "$1" "$2" "$3" "$states" "$4" >> "$run/results.tsv"
}

# Keep the witness and mutation contract complete. Do not silently pass an
# empty directory or a deleted case.
for name in island-wait subscription-wait events-wait cache-clear query-callback \
            toast-callback subscription-callback events-message failed-signout \
            offline-wait offline-ack offline-restart durable-purge \
            stale-unauthorized stale-session stale-release \
            swallow-failure early-destroy skip-finally admit-on-failure lose-recovery \
            no-retry overlap-retry skip-widget skip-create skip-discard skip-retry fail-fast \
            no-timeout reload-before-retention \
            module-clear module-fill module-delete module-notify drop-logout \
            remount-read-early remount-failure-open remount-hide-failure \
            invite-drop-focus invite-other-user invite-later-generation invite-effect-guard \
            board-drop-pending board-unregister-early board-admit-pending \
            discard-unselected discard-skip-offline discard-skip-dirty \
            discard-skip-persistence discard-early-retry discard-stale-finish \
            discard-retarget-retry discard-uncertain import-send-retired \
            import-body-after-retire import-stale-result import-early-join \
            reload-keeps-uncertainty discard-offline-unguarded discard-dirty-unguarded \
            discard-persistence-unguarded discard-kind-finish discard-kind-retry \
            discard-persistence-early discard-page-only-joins \
            board-conflict-unreported discard-second-skip-barrier; do
  [ -f "$here/mutants/$name.cfg" ] || { say "ERROR: missing mutant $name"; exit 1; }
done
for name in failed-signout-reread commit-races-stop delayed-two-generations \
            recovery-after-failure editor-retained-on-failure old-cache-after-new \
            logout-remount-read invite-focus-wins pending-observer-retry widget-reload-retained \
            board-retained-after-storage board-selected-discard recovery-discard-joined \
            recovery-stale-completion import-stale-completion uncertain-recovery-closed \
            board-same-attempt-recovery board-own-snapshot-retry uncertain-failed-persistence stored-page-only-discard \
            mixed-retirement-discard recovery-kind-changed discard-persistence-ordered \
            board-conflict-reported recovery-second-discard-joined; do
  [ -f "$here/witnesses/$name.cfg" ] || { say "ERROR: missing witness $name"; exit 1; }
done
for name in RetirementProgress VolatileCaches RootRemount InviteRefresh; do
  [ -f "$here/$name.tla" ] && [ -f "$here/models/$name.cfg" ] || {
    say "ERROR: missing model $name"; exit 1;
  }
done

counterexamples() {
  local group="$1" path name expect rc expected_rc module property status=0
  for path in "$here/$group"/*.cfg; do
    name="$(basename "$path" .cfg)"
    expect="$(sed -n 's/^\\\* Expected: //p' "$path")"
    module="$(sed -n 's/^\\\* Module: //p' "$path")"
    property="$(sed -n 's/^\\\* Property: //p' "$path")"
    expected_rc=12
    case "$expect" in
      "Invariant "*" is violated.") ;;
      "Temporal properties were violated.")
        expected_rc=13
        # TLC does not name the violated temporal property. Require exactly
        # one named property, so another failure cannot satisfy this mutant.
        if [ -z "$property" ] || [ "$(sed -n 's/^PROPERTY //p' "$path")" != "$property" ] \
           || grep -qE '^(PROPERTIES|INVARIANTS?)($| )' "$path"; then
          say "ERROR: $group/$name must check exactly one temporal property"; return 1
        fi ;;
      *) say "ERROR: $group/$name has no exact expected violation"; return 1 ;;
    esac
    rc=0
    tlc "$group/$name.cfg" "$run/$group-$name.log" "${module:-SessionTeardown}" || rc=$?
    # TLC exit 12 is an invariant violation. A parser error, crash, timeout,
    # deadlock or some other invariant is never evidence that a mutant works.
    if [ "$rc" = "$expected_rc" ] && grep -qF "$expect" "$run/$group-$name.log" \
       && ! grep -qF "No error has been found" "$run/$group-$name.log"; then
      say "caught $group/$name: $expect ${property:-}"
      record "$group" "$group-$name" "$rc" caught
    else
      say "FAIL $group/$name: expected $expect; TLC exit $rc"
      record "$group" "$group-$name" "$rc" failed
      status=1
    fi
  done
  return "$status"
}

if [ "${1:-}" = "mutants" ]; then
  counterexamples mutants
  say "Mutant checks only. Model, witnesses, and source binding were not checked."
  exit 0
fi

rc=0
tlc MC.cfg "$run/MC.log" || rc=$?
if [ "$rc" = 0 ] && grep -qF "No error has been found" "$run/MC.log"; then
  record model MC "$rc" pass
  say "pass MC.cfg: all 13 invariants"
else
  record model MC "$rc" failed
  say "FAIL MC.cfg: TLC exit $rc; see $run/MC.log"
  exit 1
fi
for name in RetirementProgress VolatileCaches RootRemount InviteRefresh NativeRetirement NativeImport NativeStoredRecovery NativeBoardStored; do
  rc=0
  module="$(sed -n 's/^\\\* Module: //p' "$here/models/$name.cfg")"
  tlc "models/$name.cfg" "$run/$name.log" "${module:-$name}" || rc=$?
  if [ "$rc" = 0 ] && grep -qF "No error has been found" "$run/$name.log"; then
    record model "$name" "$rc" pass
    say "pass models/$name.cfg"
  else
    record model "$name" "$rc" failed
    say "FAIL models/$name.cfg: TLC exit $rc; see $run/$name.log"
    exit 1
  fi
done
counterexamples witnesses || exit 1
counterexamples mutants || exit 1

# This plant uses the existing independently authored main regression. Its
# assertion failures must name exactly the stale session and screen cases.
python3 "$here/check-source-mutant.py" "$run/source-mutant" > "$run/source-mutant.log" 2>&1 || {
  cat "$run/source-mutant.log" | tee -a "$run/check.log"
  exit 1
}
cat "$run/source-mutant.log" | tee -a "$run/check.log"

rc=0
python3 "$run/source-sync.py" "$repo" "$run/verify-skill.md" "$run/source-bindings.json" > "$run/source-sync.log" 2>&1 || rc=$?
cat "$run/source-sync.log" | tee -a "$run/check.log"
printf 'source_sync_exit=%s\n' "$rc" >> "$run/environment.txt"
exit "$rc"
