# Proof report

Frozen reference: `spec-frozen-4`. Prover: `bend 2.0.36`.

## Result

All 83 laws in `authz/laws/*.bend` are proved in `authz/PROOF.bend` and the
modules under `authz/proof/`. No law was found false, and none is blocked.

## Gate output

```
bend exit=0
ALL PROOFS CHECK
Use --verdict for mathematical validity.
laws=83 proved-defs=83
open:

extra defs:

no forbidden tokens
frozen diff empty
```

The gate checks these points:
- `bend authz/PROOF.bend` exits 0 and prints exactly the two lines above.
- The `law` names in `authz/laws/*.bend` and the proved `def Laws.*` names
  are the same 83, with none missing and none extra.
- The proof files have no unsafe constructs or holes and declare no laws.
- `git diff spec-frozen-2` over the frozen files is empty.

No proof file is over the 5000-token hook limit. A few are slightly above
3500 tokens (largest about 3800).

## Law count

83 proved, 0 open, 0 blocked. `authz/proof/PROGRESS.md` lists every law by
law file.

## `--verdict`

Not run to completion. `bend --verdict authz/PROOF.bend` stops before
checking:

```
Error: the kernel did not build (lean: Executable not found in $PATH: "lean"); --verdict needs Lean v4.34.0 (elan toolchain leanprover/lean4:v4.34.0), or $BENDTT set to a built kernel
```

This machine has no Lean toolchain and no prebuilt kernel (`$BENDTT` is
unset). The brief does not ask for building a native kernel, so it was not
built. To run the check, install `leanprover/lean4:v4.34.0` with elan, or
point `$BENDTT` at a built kernel, and rerun `bend --verdict
authz/PROOF.bend`. The plain check is the gate.

## Bend defects

None found. `--verdict` never ran, so no kernel-mismatch defect could show.

These behaviours look surprising but are not defects:
- **TODO counts in standalone checks.** Checking one proof module on its own
  reports `N TODOs found` when it imports a law file whose laws are proved in
  other modules. `PROOF.bend`, which imports all of them, reports none.
- **Erased premises.** Under `spec-frozen-1`, erased premises (`-x`) could
  not serve as evidence, so the laws were re-frozen with live premises as
  `spec-frozen-2`. This is language semantics, not a defect.
- **`case other` fallbacks.** These do not reduce on a variable scrutinee. A
  lemma over facts therefore enumerates all 35 relations.

## Main invariants of reachable states

These hold in every reachable state; each has a `*-reach.bend` induction:
- **`IR`**: grant ranks.
- **`CU`**: content ids are unique among lookup candidates.
- **`TS`**: a space has no folder or page fact.
- **`PZ`**: folders and pages name a nonzero parent.
- **`EP`**: every content node has a finite parent chain in the node
  projection. The bound is the count of folder and page facts, so it holds
  for moved nodes too.
- Groups, users, agents and admin membership.

The last three laws rest on these arguments:
- **`space_audit_contents_are_exact`**: along a finite chain, a space is above
  a node exactly when it is the node's space (`sa-ch.bend`).
- **`transitive_membership`**: the group walk is sound and complete for paths
  of child groups. Its fuel is bounded by the member edges whose child is not
  yet seen (`tm-*.bend`). This holds in every state.
- **`editor_safe_move_succeeds`**: each walk up the tree is unchanged by a
  safe move: inherited roles, publication, share links, liveness and space.
  Off the moved subtree this is direct; beneath the moved node it follows
  through the neutral parent chains (`sv-*.bend`, `svw-*.bend`). So no
  reader widens, and the move is permitted.

## Revision 13

Frozen reference: `spec-frozen-3` (commit `2db70d8`). Prover: `bend 2.0.36`.
Host: `dev-machine`, Linux x86_64, 16 logical CPUs, one `bend` process at a time.

### Result

All 88 laws are proved: the 83 earlier laws and the 5 new ones. No law was found
false, and none is blocked. The `revision_progress` reflexivity proof checks
with its seven new cases.

New laws:
- `sync_user_deletion_succeeds`, `sync_user_deletion_rejects_protected_targets`,
  `sync_user_deletion_matches_admin`, `deleted_user_is_final` (`uf-law.bend`).
- `synced_provenance_is_fixed` (`sp-law.bend`).

Repairs:
- `admission-scope.bend`: Sync DeleteUser is rejected without SyncedUser.
- `admin-step.bend` `rem_del`: accepted Sync deletion passes the removal guard.
- `deleted_user_has_no_authority_records` has a new proof (`du-frame.bend`) for
  the strengthened frame. `delete-user.bend` `ar` now means a canonical
  revocation; a new revocation names an agent the user owned, by AgentOwner
  uniqueness (`ao-reach.bend`).

New invariant: a reachable state never holds both `UserDeleted{u}` and
`KnownUser{u}` (`uf-inv.bend`, induction over reachable states).

### Gate output

```
bend exit=0 secs=30
ALL PROOFS CHECK
Use --verdict for mathematical validity.
laws=88 proved-defs=88
open:
extra defs:
no forbidden tokens
frozen diff empty
```

The 30 seconds are wall time for the full `bend authz/PROOF.bend` run over SSH.
`git diff spec-frozen-3` over the frozen files is empty. No proof file is over
the 5000-token hook limit. The new files are below 3500 tokens; ten earlier
files are slightly above it (largest about 3800).

### `--verdict`

Not run to completion, for the same reason as before:

```
Error: the kernel did not build (lean: Executable not found in $PATH: "lean"); --verdict needs Lean v4.34.0 (elan toolchain leanprover/lean4:v4.34.0), or $BENDTT set to a built kernel
```

This is a missing toolchain, not a BendTT/TypeScript mismatch. No Bend defect
was found. The plain check is the gate.
