# Verification

[Reading index](../LAWS-READING.md)

Run from the worktree root with Bend **2.0.36**, one process at a time.
The interpreter accepts neither `--jobs` nor `--threads`.
Do not build native binaries.

```sh
BEND_NO_TELEMETRY=1 bend authz/Kernel.bend --check-only
BEND_NO_TELEMETRY=1 bend authz/LAWS.bend --check-only
BEND_NO_TELEMETRY=1 bend authz/check-closed.bend
```

The kernel check exits 0 with `ALL PROOFS CHECK`.
The laws check exits 1 with exactly `94 TODOs found`, without parse/type
errors. Those are the open claims; no proofs were requested or written.
Bend refuses to execute an entry that imports open claims.
`check-closed.bend` imports only definitions. It executes all 96 case
predicates, exits 0, and prints `True{}` when every predicate holds.

You can run the case modules separately to narrow a failure:

```sh
BEND_NO_TELEMETRY=1 bend authz/laws/progress-cases.bend
BEND_NO_TELEMETRY=1 bend authz/laws/revision-cases.bend
BEND_NO_TELEMETRY=1 bend authz/laws/round2-cases.bend
BEND_NO_TELEMETRY=1 bend authz/laws/round3-core-cases.bend
BEND_NO_TELEMETRY=1 bend authz/laws/round4-cases.bend
BEND_NO_TELEMETRY=1 bend authz/laws/round5-cases.bend
BEND_NO_TELEMETRY=1 bend authz/laws/admission-cases.bend
BEND_NO_TELEMETRY=1 bend authz/laws/round6-cases.bend
BEND_NO_TELEMETRY=1 bend authz/laws/admin-log-cases.bend
BEND_NO_TELEMETRY=1 bend authz/laws/round9-cases.bend
BEND_NO_TELEMETRY=1 bend authz/laws/sync-user-cases.bend
BEND_NO_TELEMETRY=1 bend authz/laws/sync-identity-cases.bend
BEND_NO_TELEMETRY=1 bend authz/laws/access-matrix-cases.bend
BEND_NO_TELEMETRY=1 bend authz/laws/folder-creator-cases.bend
rg '^law ' authz/laws
```

The 94 law names are globally unique. Two claims have closed inputs:
`original_progress` conjoins the same twelve original cases;
`revision_progress` conjoins 84 revision cases. These comprise eleven
revision-1, four round-2, eleven round-3, seven round-4, six round-5,
six admission, three retained round-6, thirteen admin-log, and four cases in round9-cases, including the rule-90 case, plus six rule-91 cases and one rule-92 case in sync-user-cases, and six rule-95-97 cases in sync-identity-cases, and six rule-105-119 cases in access-matrix-cases.
All 92 universally quantified state laws have reachable-state premises.

Round 10 applies rule 90 only: sync add/set user members need SyncedUser.
Existing independent scope and progress predicates carry that condition;
no law is added or renamed. One failure-first case covers local-user
rejections, Entra acceptance, unchanged removal, and local-group acceptance.
Two sync-log fixtures now mark their admin as Entra-authenticated.
Revision 11 adds four state laws and six closed cases for rule 91.
The count is 87. All 94 rules map to claims or boundaries. Revision 12 strengthens the
existing deletion law with a fact frame and documents rules 92-94; counts
remain 87 laws and 83 cases in that revision. Revision 13 adds the
provenance-preservation law and its closed case: 88 laws and 84 cases.
Revision 14 adds three state laws and six closed cases for rules 95 to 97: 91 laws
and 90 cases. Rules 98 to 101 are native and map to boundaries. Review 14
strengthens the provisioning law with the rule-102 sync disable; counts
stay 91 laws and 90 cases.
Revision 15 adds three state laws and four closed cases for rules 105 to 113,
and renames two laws: 94 laws and 94 cases. Review 15 strengthens the admin
role-change law with exact effects and a frame, and adds one case: 94 laws
and 95 cases. Rules 114-119 answer the revision 15 questions. The prover
finding on `spec-frozen-5` changes `membership_revocation_is_current` and adds
one case: 94 laws and 96 cases.
Revision 16 models rules 137 to 140: one law changes its text, four state laws are new, and a new module of
eleven closed cases runs in `check-closed.bend`, outside the two closed claims: 105 laws; 96 cases in the closed
claims and 11 beside them. It was written by Claude Fable 5.2 (`claude-fable-5-2`) in Claude Code on the
LayerFS workbench (arm64), one process at a time, with built binaries only for the audit timing.
Rule 90 answers Q48. Rules 102-104 answer the revision 14 Questions. INTENT.md stays read-only.
Sync filtering/retry is a native obligation.
`Kernel.bend` and `LAWS.bend` remain small entry modules. Topic files stay
near or below the requested 3500-token split target, estimated as bytes/4.

A later prover imports each law's owning module. For example, import
`laws/subjects-groups.bend as Groups`, then prove
`def Groups.transitive_membership`. Bend aliases are local to the importer;
do not infer a transitive alias such as `Laws.Groups`.

These checks establish parsing and concrete model progress. They do not
prove universal claims, native TypeScript behavior, PostgreSQL integration,
browser behavior, or real socket scheduling. The author used Codex on the
selected GPT-6 model. Its effort setting is not exposed. No agents were
delegated. No native build or benchmark ran. Revision 14 was written by
Claude Opus 5.5 (`claude-opus-5-5`) in Claude Code, with no delegation; it ran
the checks on the Mac, one process at a time.
