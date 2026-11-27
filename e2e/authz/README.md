# Authorization evaluator gate

This gate checks the native evaluator `server/authz/kernel.ts` against the
Bend kernel `authz/Kernel.bend`. It enforces
[the evaluator contract](../../authz/EVALUATOR-CONTRACT.md).

## Oracle status

The oracle is `authz/Kernel.bend` and `authz/kernel/` at tag `kernel-proven-4`
(kernel revision 15, the access matrix: `spec-frozen-6` with all 94 laws
proved). The gate stops when they differ from that tag.

## Run it

```sh
npm run gate:authz
npm run gate:authz -- --seed 7 --cases 100 --jobs 2
```

You need the `bend` CLI on your `PATH`. The gate compiles the kernel to
JavaScript with it and keeps the build in `e2e/authz/artifacts/build/`.

| Option | Default | Meaning |
| --- | --- | --- |
| `--seed N` | `20261020` | Seed of the generated sequences. |
| `--cases N` | `24` | Number of generated command sequences. |
| `--steps N` | `40` | Commands per sequence. |
| `--views N` | `6` | View calls on each state of a sequence. |
| `--jobs N` | `1` | Worker threads. The result does not depend on it. |
| `--evaluator PATH` | `server/authz/kernel.ts` | Module under test. |

The gate exits 0 only when every case agrees. It writes
`e2e/authz/artifacts/report.md` and, on a mismatch,
`e2e/authz/artifacts/mismatches.json`. Git ignores `e2e/authz/artifacts/`.

## What it checks

1. The evaluator file exists and exports all 15 functions. If not, the gate
   fails with "evaluator missing" or "evaluator incomplete".
2. `closed-cases.json` matches the Kernel calls that the closed cases in
   `authz/laws/*-cases.bend` make today.
3. The revision 15 closed cases of `matrix-cases.ts` give the answer that
   their rule demands on the oracle. If not, the gate stops: the case or the
   spec is wrong.
4. Each closed case gives the same output on both sides.
5. Each generated case gives the same output on both sides.

The gate compares outputs by deep equality on the contract encoding. It also
fails a case when the evaluator throws, returns a value that JSON cannot
carry, or changes its arguments.

On a mismatch, the gate prints the function, the inputs, both outputs and the
seed. It first removes commands from the state's history while the state stays
reachable and the outputs still differ.

## Files

| File | Job |
| --- | --- |
| `gate.ts` | Entry point and report. |
| `oracle.ts` | Compiles `authz/Kernel.bend` to an ES module and calls it. |
| `encoding.ts` | Converts between the contract encoding and the compiled Bend values. |
| `closed-cases.ts` | Extracts the closed cases into `closed-cases.json`. |
| `generate.ts` | Seeded command sequences from the seed state, with view calls. |
| `generate-matrix.ts` | Revision 15 draws: admin batches, admin actors, targeted read checks. |
| `matrix-cases.ts` | Closed cases for rules 105 to 119, each with the answer its rule pins. |
| `matrix-world.ts` | Fixtures of those cases: one world of a space, a restricted folder, pages, a share link and an agent. |
| `sequences.ts` | Runs generated sequences, also in worker threads. |
| `differential.ts` | Calls the evaluator, compares, and shrinks a mismatch. |

If you change a case file under `authz/laws/`, run
`npx tsx e2e/authz/closed-cases.ts` and commit `closed-cases.json`.

## Revision 15 cases

Generated sequences (`generate-matrix.ts`) add these to the sequences of
earlier revisions:

- `AdminBatch` commands: empty, one change, many changes; grants and revokes
  on spaces, to users, to groups and to `everyone` (`Group{0}`); invalid
  targets (folders, pages, the instance, a missing id) and invalid grantees
  (agents, anonymous); repeated changes to the same space and subject.
- Partly refused batches (rule 110, HTTP failure list item 38): on about one
  step in five that has a live space and an active admin, one extra batch of
  that admin with one to three changes that are allowed on their own and one
  or two planted refusals (a folder or page target, an agent or anonymous
  recipient, an id that no resource holds). The generator keeps a draw only
  when the oracle refuses exactly the planted changes and accepts the others
  alone. The batch changes nothing, and it is drawn from its own random
  stream, so every other case of a seed stays as it was; the extra cases are
  inserted (seed 20261020: 98 in `gate:authz`, 24 commands in
  `gate:authz-http`).
- Actors of a batch: an active admin, a disabled admin, a non-admin person, a
  token, Sync and SignIn. Admins also try other commands that rule 105 must
  not widen.
- Read checks (`readAnswer`, `check`, `recheck`, `listGrants`) aimed at
  admins with and without grants, disabled admins, agents of admins, anonymous
  readers and share links, on restricted, published, linked and space
  resources, so that Found, FoundByAdminRead and NotFound all occur.

`CaseGenerator` only adds them when its `matrix` argument is true. The
sequence runner and the HTTP gate (`e2e/authz-http/`) both pass true.

`matrix-cases.ts` holds one table of closed cases per group of rules 105 to
119 of [INTENT.md](../../authz/INTENT.md). Each case names its rule and pins
the answer in the table, written from the rule text. The oracle must give
that answer, and the evaluator must give the oracle's answer.

## Rule 137 failing cases

`rule137-cases.ts` holds the failing cases K01 to K17 of the folder creator
restrict amendment (INTENT rules 137 to 140, spec packet
`docs/design/folder-creator-restrict-kernel-amendment.md`, revision 3), and
K18 to K23 for what that list misses. Each part pins the answer of the
amended kernel. Parts marked guard pin an answer the packet keeps as it is.

```sh
npm run gate:authz-rule137 -- --expect-red   # before the amendment: every case red, every guard green
npm run gate:authz-rule137                   # after it: every part green
```

`rule137-baseline.json` holds digests of the answers of every earlier closed
case at `spec-frozen-9`, for K11. K11 names the two intended changes: creator
restricts under the clause, and the audit calls that rule 140 lengthens. Rewrite it with `--baseline` only on that
kernel. The run writes `e2e/authz/artifacts/rule137-report.md`. These cases
are not part of `gate:authz` yet; step 8 of the packet adds them.

For K12 the matrix generator also aims some draws, from a random stream of
its own so the main stream is unchanged: a creator restricts an empty folder
it made (the generator tracks creators from the log, not from the kernel), a
manager makes an editor or an agent and gives the agent a role, an editor or a
token creates a folder. The HTTP gate, which runs without the matrix, keeps
its sequences.

## Limits

A pass does not prove performance, Postgres storage or route wiring. It proves
agreement only on the cases that the gate ran.
