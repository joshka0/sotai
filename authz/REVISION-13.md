# Authorization spec revision 13

Base: `f2abcef` on `feat/authz-sync-delete`. This revision fixes B1 and N1
from [review 12](REVIEW-12.md). Rule 92 now has a universal preservation
law as well as the existing admission law. The spec author did not edit
INTENT.md. No Questions remain. Review and proof are pending.

There were **87 unique open laws and 83 closed cases**. There are now
**88 unique open laws and 84 closed cases**: 86 reachable-state laws and
the same two closed-input progress claims. No existing law is removed,
renamed or weakened.

## Changes

- Add `synced_provenance_is_fixed` in `laws/admission.bend`. For every
  reachable state, accepted command, actor and user id, SyncedUser after
  the command equals SyncedUser before it, except for FirstSignIn or
  DeleteUser naming that exact user. There is no known/active-user premise,
  so the law also prevents other commands from inventing provenance for an
  unknown or local id. It preserves true and false flags alike.
- The independent `provenance_target` helper enumerates exactly those two
  exceptions, by command form and target id. It calls no replay or command
  decision helper. Another user's admission/deletion is not exempt. The
  existing admission law sets the initial flag; the existing deletion
  cleanup and frame remove the deleted user's provenance and preserve
  other users' flags.
- Add `synced_provenance_stays_fixed_case` to `sync-user-cases.bend` and
  its main conjunction, which already feeds `revision_progress` and the
  closed-law evaluator. Admit local user 6 and Entra user 7, promote user 6
  to admin, then set synced-group membership. User 6 stays local and Sync
  deletion of that user is rejected both after promotion and after the
  membership update. User 7 stays synced until deletion; deleting user 7
  preserves local user 6 and the existing provenance of Entra user 4.
- Map rule 92 to both the admission and preservation laws in the index,
  admission reading and deletion reading. Account linking is native and
  has no model command; any future command falls under the preservation
  law unless it is one of the two explicit exceptions.
- N1: replace the stale index sentence with the requested wording:
  "The spec author did not edit INTENT.md". Update counts, case readings,
  reproduction notes, hand-off and changelog.

No kernel, native evaluator, intent or proof file changed.

## Verification

Bend 2.0.36 ran on the Linux dev box with `BEND_NO_TELEMETRY=1`, one
process at a time. `bend guide` ran before the Bend edit. No native binary,
parallel runner, benchmark or subagent was used.

| Check | Result |
|---|---|
| `bend authz/Kernel.bend --check-only` | Exit 0; ALL PROOFS CHECK. |
| `bend authz/LAWS.bend --check-only` | Exit 1; exactly 88 TODOs found, no parse/type errors. |
| `bend authz/laws/sync-user-cases.bend` | Exit 0; True for all seven cases. |
| `bend authz/check-closed.bend` | Exit 0; True for all 84 predicates. |
| B1 mutant, isolated scratch copy | Change AddAdmin replay to also add SyncedUser for the promoted user. Run only the new closed case: exit 0, False. The same case is included in the passing unchanged-kernel conjunction. |
| Inventory and readings | 88 unique laws; 86 reachable-state premises; 84 case definitions; rules 1-94 map once each; every law has a reading. |
| Scope | Kernel, intent, existing proof files and all other case modules are byte-identical to the base. |
| `git diff --check` | Exit 0. |

The mutant exists only in a separate `/tmp` copy; the checkout's kernel
was never modified. It is the REVIEW-12 counterexample, executed with an
admitted local user. The case fails because the promotion improperly sets
that user's SyncedUser flag. These are concrete model checks, not a proof
of the universal preservation law or native identity-link behavior.

## Proof follow-up

`synced_provenance_is_fixed` needs a new paired proof. The existing
`revision_progress` reflexivity claim now includes one more case and is
expected to normalize once its imported proof dependencies check. Earlier
proof repairs remain as recorded in [revision 11](REVISION-11.md) and
[revision 12](REVISION-12.md). No proof file was edited and no full proof
gate was run.

## Questions

None. Rule 92 and REVIEW-12 B1 specify the preserved flag and its two
exceptions. No additional policy choice was inferred.
