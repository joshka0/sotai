# Authorization spec revision 16

Base: tag `spec-frozen-9` (proven as `kernel-proven-7`, 101 laws). This revision models rules 137 to 140 of
[INTENT.md](INTENT.md): the creator of a folder may restrict it, and a person's access change on a folder or
page enters the audit of its space. The brief is the accepted packet
[`docs/design/folder-creator-restrict-kernel-amendment.md`](../docs/design/folder-creator-restrict-kernel-amendment.md),
revision 3, frozen at `92b49dc0` and not edited here. The independent failing cases K01 to K17 exist on branch
`lfs/rule137-cases` (23 cases). Review and proof are pending. Nothing here is frozen.

There were **101 unique open laws**. There are now **105**: one law changes its text, one independent
projection and one independent predicate change, four laws are new. No law is removed. The existing closed claims keep their cases; one new
case module adds eleven cases to the closed evaluator.

Reading: [Folder creator and content audit](reading/folder-creator.md).

## Changed definitions

| File | Change |
|---|---|
| `kernel/types.bend` | `Relation` gets `FolderCreator{}`, after `LinkRevoked`. |
| `kernel/facts.bend` | `relation_code(FolderCreator) = 35`. |
| `kernel/replay.bend` | New `folder_creator(f, actor)`: a fact for a `Person` actor, none for any other. `evolve`, case `CreateFolder`, adds it for the allocated id. |
| `kernel/mutations.bend` | `resource_policy` includes `FolderCreator`, so `keep_after_delete` drops the record with a deleted folder, as it drops the folder's grants. |
| `kernel/users.bend` | `keep` drops a `FolderCreator` fact whose subject is the deleted person. |
| `kernel/tree.bend` | New `live_child(scan, xs, r)`: some `Folder` or `Page` fact has parent `r` and its node is alive. |
| `kernel/commands.bend` | New `creator_restricts(xs, u, r)`. `person_decision`, case `Restrict`, permits when `manages` or `creator_restricts`. Validity and masking unchanged. |
| `kernel/audits.bend` | New `person_actor` and `content_change`. `space_entry`: `Grant` and `Revoke` also when `content_change`; new cases `Restrict` and `Unrestrict` when `content_change`. |

No other kernel file changed. `Kernel.bend` and its exports are unchanged. Tokens, Sync and SignIn reach the
existing `Forbidden` fallback for `Restrict`. Contract encoding for the native evaluator: one relation,
`{"$": "FolderCreator"}`, in the fact encoding. No new command, reason, answer or actor.

Effects on existing definitions, from the changes above:

- `resource_policy` is a premise of the law `move_preserves_explicit_policy` in `laws/transition-effects.bend`.
  That law keeps its text and now also says that a move keeps the creator record.
- `Restrict` on a restricted resource by a creator who is not its manager is refused: `creator_restricts` needs
  the folder to be open. A manager's repeat stays accepted and changes nothing (rule 63).
- `creator_restricts` reads the creator with `F.field`, the first matching fact. `folder_creator_exact` pins that
  value, so the decision cannot depend on a second, stale fact.

## Changed and new laws

| File | Law | Change |
|---|---|---|
| `laws/roles-grants.bend` | `policy_needs_manager` | Text changed. Without Manage: Unrestrict, Publish and Unpublish fail; Restrict fails unless `Creator.may_restrict` holds. |
| `laws/intent-audits.bend` | (projection `required_entry`) | New `actor_person` and `content_target`; Grant, Revoke, Restrict and Unrestrict cases as rule 140. `space_audit_contents_are_exact` keeps its text. |
| `laws/lifecycle-invariants.bend` | (predicate `stale_user_fact`) | A `FolderCreator` fact that names the deleted person is stale. `deleted_user_has_no_authority_records` keeps its text and now requires that record to go, and every other creator record to stay. |
| `laws/folder-creator.bend` | `creator_restricts_empty_folder` | New. Progress for rule 137. |
| `laws/folder-creator.bend` | `folder_creator_exact` | New. The recorded creator equals the creator read from the log. |
| `laws/folder-creator.bend` | `creator_gives_no_access` | New. `can`, `granted_role` and `admin_read` on the creator-erased snapshot equal those on the snapshot. |
| `laws/folder-creator.bend` | `person_access_change_is_audited` | New. Progress for rule 140. |

New law-support module `laws/intent-folder-creator.bend`: `creator` (the creator read from the event log),
`has_child`, `may_restrict` (the creator clause in full) and `erase`. It never reads the `FolderCreator` fact
and never calls `creator_restricts`, `folder_creator` or `live_child`.

New closed cases, `laws/folder-creator-cases.bend`, run by `check-closed.bend` and by `LAWS.bend`'s `main`:
`creator_restricts_case`, `other_creator_and_page_case`, `child_case`, `lost_create_case`, `repeat_case`,
`unrestrict_case`, `lifetime_case`, `move_case`, `deletion_law_case`, `audit_case`, `no_access_case`. They are evidence for their
histories, not a law: the law count stays 105.

## Points for the review of these files

1. `creator_restricts_empty_folder` has the premise `Tree.alive(r)`. The packet's clause has five conditions and
   takes aliveness from validity. A deleted folder has no creator, so the premise removes no case that should
   succeed; it is stated so the law does not rest on that lemma.
2. `may_restrict` reads the creator from the log (`Creator.creator`), not from the fact. `policy_needs_manager`
   and the progress law then bind the decision to the log, and `folder_creator_exact` binds the fact to it.
3. `creator_gives_no_access` states `read_answer` through its two inputs, `granted_role` and `admin_read`,
   because `read_answer` takes a state and the erased snapshot is not a state.
4. `content_change` and `content_target` both require `node_kind(r) >= 3`. For `Restrict` and `Unrestrict`
   validity already gives it; for `Grant` and `Revoke` it is what keeps a person's grant on the space itself out
   (packet R6).
5. Adding `FolderCreator` to `resource_policy` widens one existing law without changing its text
   (`move_preserves_explicit_policy`). The alternative is a separate clause in `keep_after_delete`.
6. No closed case of the earlier revisions changed its value. None of them asserts an audit list that holds a
   person's access change on a folder or page.

## Formal review, pass 1

Verdict REVISE on `372afeee`; the six points above were accepted.

| Finding | Outcome |
|---|---|
| F6 (High): `deleted_user_has_no_authority_records` required the deleted person's creator record to stay, because its independent predicate `stale_user_fact` did not list the relation. Counterexample: `base()`, admin 1 deletes user 3, fact `FolderCreator(4, 3)`. | `stale_user_fact` lists the relation. The law's text is unchanged; its meaning changes through the predicate, as `move_preserves_explicit_policy` changes through `resource_policy`. New closed `deletion_law_case` evaluates the law's conclusion at that input and at another person's record. |
| F7 (Low): `move_case` built a state it never asserted on, and its viewer grant did not remove Create. | `move_case` now has both directions: destination restricted and the creator only a viewer there, refused with the record kept; editor in the new parent and only viewer in the old one, accepted. |

Three unchanged-text laws therefore change meaning through a support definition: `space_audit_contents_are_exact`
(`required_entry`), `move_preserves_explicit_policy` (`resource_policy`) and
`deleted_user_has_no_authority_records` (`stale_user_fact`).

What the closed cases do not show: `audit_case` asserts lengths and reader exclusion, not the payload or order
of entries; the open law `person_access_change_is_audited` states those. `folder_creator_exact` equates the first
recorded value; that no second creator tuple exists follows from the single writer on fresh ids, not from that
equality.

## Time of the audit view (packet R8)

`K.audit` on a log that grows by one `CreateFolder`, one `Restrict` and one `Grant` per folder, in one space.
Built binaries (`bend -o`), `--threads 1`, the workbench (arm64, 10 cores, load average about 7: contended, so
the absolute numbers are a lower bound on speed, and only the ratio is meaningful).

| Events | `spec-frozen-9` | This revision | Entries returned |
|---|---|---|---|
| 157 | 0.98 s | 1.26 s | 2 against 102 |
| 307 | 7.31 s | 10.13 s | 2 against 202 |
| 607 | 69.82 s | 100.36 s | 2 against 402 |

The reference view is cubic in the length of the log in both versions: it replays the snapshot before every
event. The amendment adds a factor of about 1.4, not a new order. The native evaluator walks the history once
(`server/authz/audits.ts`, `spaceEvents`), so this bounds the oracle in the differential gate, not production.
The gate's generated cases must stay short logs; a log of 600 events takes more than a minute per audit call.

## Verification

`bend guide` was read before the Bend edit. Bend 2.0.39. No proof was written or run.

| Command | Result |
|---|---|
| `bend authz/Kernel.bend --check-only` | Exit 0; `ALL PROOFS CHECK`. |
| `bend authz/LAWS.bend --check-only` | Exit 1; exactly `105 TODOs found`, no parse or type error. |
| `bend authz/laws/folder-creator-cases.bend` | `True{}` (eleven cases). |
| each other `authz/laws/*-cases.bend` (13 files) | `True{}`. |
| `bend authz/check-closed.bend` | Exit 0; `True{}` (about 29 s, contended). |

`PROOF.bend` and `proof/` are untouched and no longer check against these definitions. That is the prover's
work after the freeze.

## Questions

None open. The packet's review decided R1 to R5; the operator decided rule 140, R6 and R7.
