# Native evaluator contract

This contract binds the native authorization evaluator to the proven Bend
kernel. The oracle is `authz/Kernel.bend` at tag `kernel-proven-8`, which
proves the definitions and laws frozen at `spec-frozen-10`. Do not change
frozen kernel definitions or law statements without operator approval.

## ADR 0036 bounded token sharing

Operator GO on 2026-11-09 permits the bounded-token amendment accepted at
`64023845`. Rules 132 to 136 in `INTENT.md` record that policy. The native
port implements `kernel/commands.bend` and `kernel/audits.bend`. The
cross-family proof lane proved all 101 laws, including the seven
`laws/token-sharing.bend` laws and the affected audit and actor-scope laws,
at `f748e6a9`. The operator approved both tags; `360e5f16` updated the gate
pin to `kernel-proven-7`.

The independent Bend 2.0.39 harness port at `8eb5337d` is integrated on
both builds. Each differential run passes 10,843 comparisons against the
proven model. The operator maps A44 and A52 of `gate:share-node` to a
passing `gate:authz` receipt at the same tested revision; the independent
sharing tests keep their `it.todo` declarations. Receipts and exact
commands are in `e2e/sharing/share-node/artifacts/VERIFICATION.md`.

## ADR 0047 folder creator restrict and content audit

Operator GO on 2026-11-12. Rules 137 to 140 in `INTENT.md` record the
policy; `REVISION-16.md` lists the changed definitions and laws. The
operator approved `spec-frozen-10` (105 laws, after two cross-family review
passes of the formal files) and then `kernel-proven-8` (all 105 laws proved
by another model family). The native port follows eight kernel files:
`types`, `facts`, `replay`, `mutations`, `users`, `tree`, `commands` and
`audits`. One relation, `FolderCreator`, joins the fact encoding. No
command, reason, answer or actor is new. The gate pin is `kernel-proven-8`.

The independent cases `npm run gate:authz-rule137` (23 cases, 118 parts)
were red at `spec-frozen-9` and are the acceptance test of the port.

Kernel state is replayed from the log in each server process and is not
stored, so a process that starts with this evaluator has the creator of
every folder a person made, also of earlier ones. Old and new evaluators
must not serve the same instance: replace all replicas together.

## Layer 1 scope

Layer 1 is a pure port. It has no database, no HTTP and no route wiring.
Postgres storage and route wiring are layer 2, after this gate passes.

## Module

- Path: `server/authz/kernel.ts`. Helper modules go under `server/authz/`.
- The module is pure and synchronous: no IO, no clock, no randomness, no
  global mutable state.
- It exports one function for each `def` in `authz/Kernel.bend`, with the
  same parameters in the same order, named in camelCase:
  `check`, `lookup`, `apply`, `reachable`, `readAnswer`, `recheck`, `audit`,
  `applyLive`, `tick`, `listGrants`, `spaceDirectory`, `agentAudit`,
  `groupNames`, `groupInfo`, `adminMembershipAudit`.
- `server/authz/types.ts` declares the TypeScript types of the encoding
  below.

## Value encoding

The gate and the evaluator exchange values as JSON with this encoding:

| Bend | JSON |
| --- | --- |
| `Nat` | a non-negative safe integer (`number`) |
| `Bool` | `true` or `false` |
| `String` | a JSON string |
| `List<T>` | an array, in list order |
| a constructor `C{f1: A, f2: B}` of a `type` | `{ "$": "C", "f1": <A>, "f2": <B> }` |
| a constructor with no fields `C{}` | `{ "$": "C" }` |
| `Maybe<T>` and other `Base` types | the constructor rule above, with the constructor and field names that `Base` declares |

- Constructor and field names are exactly as `authz/kernel/types.bend` and
  `Base` declare them.
- A function that returns a type returns its encoded value. The gate
  compares outputs by deep equality on this encoding.

## Gate

- A separate agent writes the gate in `e2e/authz/`. The evaluator
  implementer never edits `e2e/authz/`.
- The gate feeds the same cases to `server/authz/kernel.ts` and to the Bend
  kernel, and requires equal outputs for every exported function.
- The gate compares only the 15 exported functions. It does not compare
  the kernel internals that some closed cases also check, such as the fact
  snapshot and group membership.
- Cases are generated command sequences from the seed state, plus every
  closed case in `authz/laws/*-cases.bend`.
- A mismatch is an evaluator bug. If a counterexample shows that the spec
  is wrong, stop and report it. Never change the oracle to match the
  evaluator.
