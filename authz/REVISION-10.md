# Authorization spec revision 10

Rule 90 at `b2a4e13` answers Q48. Synced-group insertion accepts only users
with authenticated Entra provenance and other synced groups. A matching
email does not make a local account eligible. INTENT.md is unchanged.
There are **83 open laws**, **77 closed cases**, and **no Questions**.

## Changes

- Add a SyncedUser check to the User branch of sync_nested_member in
  kernel/delegation.bend. AddMember and SetMembers already use this
  validation. Keep local-group and RemoveMember validation unchanged.
- Add the same independent User condition in laws/actor-scope.bend.
  The existing system_actors_have_limited_scope claim and the independent
  sync_membership_succeeds preconditions now require it. No law declaration
  is added, removed, or renamed.
- Add sync_accepts_only_entra_users_case to laws/round9-cases.bend under
  the existing revision_progress claim. Reject local user 3 on add/set,
  including a mixed batch with Entra user 4. Accept user 4. Preserve local
  group acceptance and removal of a local-user edge.
- Mark admin 1 as Entra-authenticated in the two existing sync-log fixtures
  that add this admin. The entra_admin helper adds only SyncedUser to the
  genesis seed and preserves the accepted history. The membership-log and
  member-list privacy assertions remain unchanged.
- Update only the corresponding readings, counts, rule map, and Q48 status.

No other command, policy, audit payload, or native code changes. No AI
trailer is added to the commit message.

## Verification

I wrote the new closed case before changing validation. The temporary
check-round10 runner returned False, exit 0. After the fix it returned True,
exit 0, with identical assertions. The complete gate includes the new case
and all 76 earlier predicates. No assertion is weakened or removed.

| Check | Result |
|---|---|
| BEND_NO_TELEMETRY=1 bend authz/Kernel.bend --check-only | Exit 0; ALL PROOFS CHECK. |
| BEND_NO_TELEMETRY=1 bend authz/LAWS.bend --check-only | Exit 1; exactly 83 TODOs found, no parse/type error. Claims remain intentionally open. |
| BEND_NO_TELEMETRY=1 bend authz/check-closed.bend | Exit 0; True for all 77 predicates. |
| Inventory | Same 83 unique law names; 81 reachable-state claims and two closed-input claims. |
| Readings and split | Rules 1-90 map once each; current links/imports resolve; every law has a reading; topic/index files remain below 14000 bytes, about 3500 tokens by bytes/4. |
| INTENT.md | Byte-identical to HEAD. |
| git diff --check | Exit 0. |

The CPU preflight reported busy. Bend 2.0.36 ran one process at a time,
without a parallel build or native binary. Its interpreter accepts neither
--jobs nor --threads. No proof, TypeScript, push, hook bypass, or subagent
ran. Codex used the selected GPT-6 model; effort is not exposed. These are
local model checks, not universal proofs or native runtime evidence.

The temporary runner is removed. BRIEF-spec.md remains untracked and
outside the commit. The worktree and feat/authz-spec branch remain for
coordinator merge, unpushed. This commit does not freeze the spec.

## Questions

None. Rule 90 resolves Q48. All Questions are answered or void.
