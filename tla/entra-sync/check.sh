#!/usr/bin/env bash
# Model-check the Entra Graph sync concurrency (server/entraSync).
# Usage: tla/entra-sync/check.sh [mutants|witnesses]
# With no argument: every instance, every witness, every mutant, then the
# code-value and sync check. A named mode runs only that set.
# Exit: 0 pass, 1 property violated or tool error, 2 pass but the code that
# the model binds to changed since the sync commit in the verify skill, or
# a code value that the model binds to differs from the model.
# A finding (findings/*.cfg, when present) is a property the code does not
# meet. It must fail with its Expected line; when it passes, the code changed:
# rebind. The fix rounds of 2026-11-02 closed all earlier findings, so none is open.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"

lock="$here/.run.lock"
if ! mkdir "$lock" 2>/dev/null; then
  echo "ERROR    another entra-sync checker holds $lock"
  exit 1
fi
trap 'rmdir "$lock"' EXIT
skill="$repo/.claude/skills/verify-entra-sync/SKILL.md"

tla_version="1.7.4"
tla_sha256="936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88"
jar="$HOME/.cache/sotai-tla/$tla_version/tla2tools.jar"
if [ ! -f "$jar" ]; then
  mkdir -p "$(dirname "$jar")"
  curl -fsSL -o "$jar" "https://github.com/tlaplus/tlaplus/releases/download/v$tla_version/tla2tools.jar"
fi
echo "$tla_sha256  $jar" | shasum -a 256 -c --quiet

run="$here/.run"
mkdir -p "$run/mutants" "$run/findings" "$run/witnesses"
cp "$here"/*.tla "$here"/*.cfg "$run/"
cp "$here"/mutants/*.cfg "$run/mutants/"
cp "$here"/witnesses/*.cfg "$run/witnesses/"
for f in "$here"/findings/*.cfg; do [ -e "$f" ] && cp "$f" "$run/findings/"; done

# tlc cfg log: runs TLC on EntraProps.tla with 2 workers. Returns TLC's exit status.
tlc() {
  local rc=0 tmp
  tmp="$(mktemp -d "$run/java-tmp.XXXXXX")"
  (cd "$run" && java -Djava.io.tmpdir="$tmp" -Xmx2g -XX:ActiveProcessorCount=2 -XX:ParallelGCThreads=2 -XX:+UseParallelGC -cp "$jar" tlc2.TLC -workers 2 -lncheck final \
     -metadir "$run/states" -cleanup -config "$1" EntraProps.tla >"$2" 2>&1) || rc=$?
  rm -rf "${tmp:?}"
  return "$rc"
}

# A mutant, finding or reachability witness is caught only when TLC exits non-zero, prints its
# Expected line, and does not print the pass line.
run_failing() {
  local dir="$1" label="$2" status=0 cfg name expect rc
  for cfg in "$here/$dir"/*.cfg; do
    [ -e "$cfg" ] || continue
    name="$(basename "$cfg" .cfg)"
    expect="$(sed -n 's/^\\\* Expected: //p' "$cfg")"
    if [ -z "$expect" ]; then
      echo "ERROR    $name: no '\\* Expected:' line"
      status=1
      continue
    fi
    rc=0
    tlc "$dir/$name.cfg" "$run/$dir-$name.log" || rc=$?
    if [ "$rc" != 0 ] && grep -qE "$expect" "$run/$dir-$name.log" \
       && ! grep -q "No error has been found" "$run/$dir-$name.log"; then
      echo "$label $name ($expect)"
    else
      echo "MISSED   $name (expected $expect, TLC exit $rc); log: $run/$dir-$name.log"
      status=1
    fi
  done
  return "$status"
}

if [ "${1:-}" = "mutants" ]; then
  run_failing mutants "caught  "
  exit $?
fi
if [ "${1:-}" = "witnesses" ]; then
  run_failing witnesses "witness "
  exit $?
fi

status=0
for path in "$here"/*.cfg; do
  cfg="$(basename "$path")"
  log="$run/tlc-$(basename "$cfg" .cfg).log"
  rc=0
  tlc "$cfg" "$log" || rc=$?
  if [ "$rc" = 0 ] && grep -q "No error has been found" "$log"; then
    echo "pass     $cfg ($(sed -n 's/.* \([0-9,]*\) distinct states found.*/\1/p' "$log" | tail -1) distinct states)"
  else
    echo "FAIL     $cfg (TLC exit $rc); log: $run/tlc-$(basename "$cfg" .cfg).log"
    status=1
  fi
done
[ "$status" = 0 ] || exit 1
run_failing witnesses "witness " || exit 1
run_failing findings "FINDING " || exit 1
run_failing mutants "caught  " || exit 1

# The code values that the model header names must equal the code.
want="$(sed -n 's/^\\\* CODE //p' "$here/EntraPlan.tla")"
cd "$repo"
cap="$(sed -n 's|.*Math.max(\([0-9]*\), syncedUsers / \([0-9]*\)).*|cap_min=\1 cap_div=\2|p' server/entraSync/plan.ts)"
runl="$(sed -n 's/^const SYNC_LOCK_NAMESPACE = \([0-9]*\);.*/run_lock=\1/p' server/entraSync/runStore.ts)"
authl="$(sed -n 's/^export const AUTHORIZATION_QUEUE_NAMESPACE = \([0-9]*\);.*/auth_lock=\1/p' server/authorization/store.ts)"
have="$cap $runl $authl"
if [ "$want" != "$have" ]; then
  echo "STALE: code values differ. model: $want; code: $have"
  exit 2
fi
div="${cap#*cap_div=}"
for cfg in "$here"/*.cfg "$here"/findings/*.cfg "$here"/mutants/*.cfg "$here"/witnesses/*.cfg; do
  [ -e "$cfg" ] || continue
  grep -q "^ *CapDiv = $div\$" "$cfg" || { echo "STALE: $cfg has a CapDiv other than the code value $div"; exit 2; }
done
# Each line is a source statement that a rule of the model stands for.
bound() { grep -qF -- "$2" "$1" || { echo "STALE: $1 no longer has: $2"; exit 2; }; }
bound server/entraSync/runStore.ts 'pg_try_advisory_lock($1, hashtext(current_schema()))'      # UseRunLock
bound server/authorization/store.ts 'pg_advisory_xact_lock($1, 0)'                              # UseAuthLock
bound server/authorization/syncUsers.ts 'ON CONFLICT (provider_id, account_id) DO NOTHING'     # EnsureRereads, Clash
bound db/migrations/050_better_auth.sql 'CREATE UNIQUE INDEX accounts_provider_account_uidx ON accounts (provider_id, account_id)'  # UniqueIndex
# T2, FenceGen: a generation row, taken under the authorization lock, checked in every item's transaction.
bound db/migrations/068_entra_sync_generation.sql 'CREATE TABLE entra_sync_generation'
bound server/entraSync/runStore.ts "S.transaction(() => queryOne<{ generation: string }>('UPDATE entra_sync_generation SET generation = generation + 1 RETURNING generation'))"
bound server/entraSync/runStore.ts "'SELECT generation FROM entra_sync_generation'"
bound server/entraSync/runStore.ts 'if (Number(row!.generation) !== generation) throw new Superseded();'
bound server/entraSync/apply.ts 'await assertGeneration(generation);'
bound server/entraSync/apply.ts 'return applyInside(item, proofs);'
bound server/entraSync/run.ts 'generation = await startGeneration();'
bound server/entraSync/run.ts 'await applyItem(i, generation, proofBatch)'
# T1, DigestFull and ConfirmMode "admin": the digest covers every value; the admin's digest is compared to a fresh plan.
bound server/entraSync/plan.ts 'JSON.stringify([i.kind, i.target, i.userId ?? null, i.oid ?? null, i.name ?? null, i.email ?? null, i.members ? [...i.members].sort() : null])'
bound server/entraSync/run.ts 'const confirmed = options.applyHeld !== undefined && options.applyHeld === hash;'     # ConfirmAny
bound server/entraSync/run.ts 'if ((hold && !confirmed) || (options.applyHeld !== undefined && !confirmed)) {'            # ConfirmAny, HoldPlans
bound shared/entraSync.ts 'applyHeld: z.string().regex(/^[0-9a-f]{64}$/).optional()'
bound web/src/app/admin/access/EntraSyncBlock.tsx 'run.mutate(last.planDigest!)'
# N1, AwaitCleanup: the removal's writes return the post-commit cleanup, and the run awaits it; a failure ends the run failed.
bound server/authorization/removeUser.ts 'export async function removeUserWrites('
bound server/authorization/removeUser.ts 'cancelRemovedUserRuns(user.id).then(resolve, reject);'
bound server/authorization/removeUser.ts 'const { cleanup } = await S.transaction(() => removeUserWrites('
bound server/entraSync/apply.ts "case 'delete': return { ...changed(), cleanup: (await deleteUserWrites(item.userId!, 'graph')).cleanup };"
bound server/entraSync/run.ts 'await done.cleanup?.catch(error => { throw new Error('
# R2, FreshRead: the planner reads inside an authorization transaction.
bound server/entraSync/known.ts 'S.transaction(() => read(directory))'
# R5, SeparateCauses: the planner reads the Sync cause alone and never the local one.
bound server/entraSync/known.ts "syncDisabled: flag(facts, { \$: 'SyncDisabled' }"
bound server/entraSync/plan.ts 'if (k && !k.syncDisabled) disables.push'
bound server/entraSync/plan.ts 'if (k.syncDisabled) enables.push'
bound server/authz/users.ts "F.remove(xs, { \$: 'Fact', relation: { \$: 'SyncDisabled' }, object: u, subject: 0, value: 0 })"  # SyncKeepsLocal
bound server/authorization/syncUsers.ts 'updateUser({ $: '"'"'Sync'"'"' }, userId, { disabled: !active })'
# ADR 0043, SigninStart/SigninEnd: only a plain first Microsoft sign-in (a synced user this request created), schedule on.
bound server/authorization/admission.ts 'if (signup) signup.createdUser = { id: userId, synced: !grant };'
bound server/entraSync/signinGroups.ts 'if (!entra || entra.syncIntervalMinutes === 0) return undefined;'
bound server/entraSync/signinGroups.ts 'if (signup.signedInUser !== created.id || signup.linkedUser !== created.id) return undefined;'
bound server/auth/http.ts 'signedIn && addSigninGroups(signedIn),'
# SigninGen: the generation, read before Graph and outside any transaction.
bound server/entraSync/signinGroups.ts 'const generation = await readGeneration();'
# SigninRead: one budget, no retry, no lock; a failure ends the step with no write.
bound server/entraSync/signinGroups.ts 'const graph = await connectGraph(authConfig().entra!, who.tenant, { signal, retry: false });'
# SigninAdd: one authorization transaction per group; the fence first; an add only when not a member.
bound server/entraSync/signinGroups.ts 'const outcome = await S.transaction(async () => {'
bound server/entraSync/signinGroups.ts '      await assertGeneration(generation);'
bound server/entraSync/signinGroups.ts "if (has(now, { \$: 'Fact', relation: { \$: 'MemberUser' }, object: nat, subject: user, value: 0 })) return 'skipped' as const;"
bound server/entraSync/signinGroups.ts "await addMember(nat, { \$: 'User', id: user });"
bound server/authorization/syncGroups.ts "await S.apply({ \$: 'Sync' }, { \$: 'AddMember', group, member });"
# ADR 0028: binding a Microsoft identity does not make a local account synced.
# PlanItems and GroupItems exclude known links; Resolve rereads links made after planning.
bound server/entraSync/known.ts "!flag(facts, { \$: 'SyncedUser' }, nat) && !flag(facts, { \$: 'UserDeleted' }, nat)"
bound server/entraSync/plan.ts 'if (!k && known.linked.has(d.oid)) { refused.push(linkedRefusal(d.oid)); continue; }'
bound server/entraSync/plan.ts 'const willExist = new Set([...byOid.keys(), ...joins.map(j => j.oid!)]);'
bound server/entraSync/plan.ts 'const members = [...g.members].filter(oid => willExist.has(oid)).sort();'
bound server/entraSync/apply.ts "return !flag(facts, { \$: 'SyncedUser' }, nat);"
bound server/entraSync/apply.ts 'else if (await isLocal(nat)) linked.push(oid);'
bound server/entraSync/apply.ts "if (joined.how === 'bound' && await isLocalUser(joined.userId)) return { changed: false, unresolved: [], linked: [item.oid!] };"
bound server/entraSync/run.ts "for (const oid of done.linked) if (!reported.has(oid)) { reported.add(oid); refused.push({ kind: 'convert', target: oid, reason: 'linked_local_account' }); }"
# ADR 0043: SigninEnd's link branch ends without starting the membership step.
bound server/entraSync/signinGroups.ts 'if (status >= 400 || !signup.microsoft || !created?.synced) return undefined;'
echo "code values match: $have"

sync="$(sed -n 's/^Sync commit: `\([0-9a-z]*\)`.*/\1/p' "$skill")"
if [ "$sync" = "pending" ]; then
  echo "STALE: sync commit is pending. Bind the model to the code and set the commit."
  exit 2
fi
covered=()
while IFS= read -r f; do covered+=("$f"); done < <(sed -n '/^<!-- coverage:start -->/,/^<!-- coverage:end -->/s/^- `\([^`]*\)`.*/\1/p' "$skill")
[ "${#covered[@]}" -gt 0 ] || { echo "no coverage list in $skill"; exit 1; }
changed="$({ git diff --name-only "$sync" -- "${covered[@]}"; git ls-files --others --exclude-standard -- "${covered[@]}"; } | sort -u)"
if [ -n "$changed" ]; then
  echo "STALE: covered code changed since sync commit $sync. Check the model against it:"
  printf '  %s\n' $changed
  exit 2
fi
echo "in sync with $sync"
