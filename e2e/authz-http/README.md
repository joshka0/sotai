# HTTP authorization gate

This gate checks the HTTP API of the server against the proven Bend kernel
(`authz/Kernel.bend`, tag `kernel-proven-8`, revision 16, source `spec-frozen-10`). It is the acceptance gate for
authorization layer 2. The routes and status codes that it expects are in
[CONTRACT.md](CONTRACT.md). The failures that it must detect are in
[FAILURE-LIST.md](FAILURE-LIST.md).

The expected answers come only from the kernel and `authz/INTENT.md`. The
gate does not read `server/authz/`.

## Run it

```sh
npm run gate:authz-http
npm run gate:authz-http -- --seed 7 --cases 4 --steps 20
npm run gate:authz-http -- --self-check
```

You need Node 24 or later, the `bend` CLI on your `PATH`, and a running
Docker daemon with Compose.

| Option | Default | Meaning |
| --- | --- | --- |
| `--target server` or `stub` | `server` | The repository server, or the in-process stub. |
| `--stub MODE` | `reference` | Stub mode: `reference`, `permit-all`, or `mutant:<name>`. |
| `--seed N` | `20261020` | Seed of the generated sequences. |
| `--cases N` | `8` | Number of generated sequences. Each one starts on a reset server. |
| `--steps N` | `30` | Commands per sequence. |
| `--views N` | `6` | View calls on each state of a sequence. |
| `--closed yes` or `no` | `yes` | Also run the closed cases of `e2e/authz/closed-cases.json`. |
| `--self-check` | off | Run the stub in every mode and check that the gate passes and fails as it must. |

The gate exits 0 only when every case that it runs agrees with the kernel.
Each run prints the exact command that reproduces it.

## Output

The gate writes these files to `e2e/authz-http/artifacts/`. Git ignores the
directory.

| File | Contents |
| --- | --- |
| `report.md` | Verdict, reproduce command, mismatches by cause, cases by kind, cases not run. |
| `report-mismatches.json` | Up to three samples of each cause: the kernel inputs, the HTTP request, the expected and the actual answer. |
| `server.txt` | The server log of a `--target server` run, with secrets removed. |
| `self-check.md` | The self-check table, and one `self-check-<mode>.md` report per stub mode. |

## How it works

1. The gate compiles the kernel with the oracle of `e2e/authz/` and uses its
   case generator (`CaseGenerator`, with its revision 15 switch on: admin
   batches, admin actors, admin reads) and seed derivation.
2. Before each sequence and each closed case state, the target is reset. The
   gate then builds the kernel's genesis state over HTTP: the bootstrap admin
   signs up, directory users accept invitations or sign in through the Entra
   mock, and seed groups come through SCIM.
3. The gate sends each kernel command as the HTTP request in CONTRACT.md,
   with the credential of the kernel actor. It compares the answer with the
   kernel's `apply`: 2xx for an accepted command, the mapped status and
   `reason` for a rejected one, 401 for an unusable credential.
4. When the server and the kernel disagree on whether a command is accepted,
   their states diverge. The gate records the mismatch and does not run the
   rest of that sequence. The report counts those cases as not run.
5. After an accepted page create, the gate sends the rule 57 probes: the same
   request again with the same retry key, and requests with a client `id`.
6. The gate sends each view as a `GET` and compares status and content with
   the kernel. A node read compares the role and all nine actions. A space audit
   compares the entries without `time` with the kernel's, and checks apart that
   each entry has a time, and that `people` names only people the entries
   name (CONTRACT.md, `audit`).
7. The server clock is the kernel's `now`. The gate loads `clock.mjs` into
   the server process with `node --import`, and sets the clock before each
   request. One kernel tick is one second.

Generated command candidates that HTTP cannot express are dropped before the
oracle sees them (`inexpressible` in `expressible.ts`). The report counts them
as not run (next section). The generator also inserts admin batches that the
kernel refuses in part (failure list item 38): the read back after each one
shows a change that applied although the batch was refused. A provisioned or converted user signs in through
Entra with its object id (CONTRACT.md, decision 14).

## Cases not run

Every run lists the cases it did not run in `report.md`, "Cases not run". This
table groups them by class. The counts come from the reference stub with
`--cases 16` (`npm run gate:authz-http -- --target stub --stub reference --cases 16`,
seed 20261020, 5463 cases run, 1271 not run). A server run differs by a few
cases, because the stub and the server realize some states differently. The
server run on `8898001` (`--cases 16`) had `reachable` 247, `tick` 147 and
`applyLive` 114.

| Class | Cases | Why it is not run |
| --- | --- | --- |
| (a) `reachable` 248, `tick` 147, `applyLive` 114 | 509 | Kernel internals and live sessions have no HTTP surface. `gate:authz` covers them directly; `gate:authz-sockets` covers live sessions. |
| (b) A request by a group | 153 | Groups never make requests (rule 46). No credential stands for a group. |
| (c) A request by an unknown user id | 365 | The id has no account, so no session or token exists to send. |
| (c) A request by a user who has no session and cannot sign in | 197 | A user provisioned inactive, or disabled by the sync, cannot sign in: the sign-in is refused. A user who was active signs in through the flows below and is run. |
| (d) Closed-state classes | 19 | The state of a closed case needs a bootstrap admin that is a synced user, or an Entra first sign-in with an invitation. HTTP has neither. |
| (d) Commands without an HTTP form | 28 | A provisioning or first sign-in of an id the request cannot name (decisions 14 and 17), a conversion the SCIM layer refuses before the kernel, a sync command that SCIM does not carry, a batch role outside 1-4 (decision 18), and a command by an actor that has no route. |

An active user always has a session when the request is sent. The gate signs
the user in first: a provisioned or converted user through Entra with its
object id (decision 14), a user who was disabled and enabled again with a new
sign-in, and an invited user with the session of the accepted invitation. In
the stub run no active user was left without a session, so no class (c) case
is an active user.

## Self-check

`--self-check` runs the in-process stub (`stub.ts`) in thirteen modes. The stub
implements CONTRACT.md on top of a compiled kernel. It is gate scaffolding,
not layer 2.

| Mode | Required result |
| --- | --- |
| `reference`: the proven kernel | zero mismatches |
| `permit-all`: accepts every command and shows every node | at least one mismatch |
| `mutant:viewer-comments`: rule 15 changed | at least one mismatch |
| `mutant:expiry-inclusive`: rule 50 changed | at least one mismatch |
| `mutant:convert-admin`: rule 103 changed | at least one mismatch |
| `mutant:provision-inactive-enabled`: rule 102 changed | at least one mismatch |
| `mutant:convert-keeps-local`: rule 96 changed | at least one mismatch |
| `mutant:batch-first-refusal`: rule 110 changed, a batch names only its first refusal | at least one mismatch |
| `mutant:batch-empty-accepted`: rule 117 changed | at least one mismatch |
| `mutant:batch-partial`: rule 110 broken by the stub, the allowed changes of a refused batch apply | at least one mismatch |
| `mutant:person-change-unaudited`: rule 140 changed, a person's change on a folder or page is not audited | at least one mismatch |
| `mutant:audit-every-reader`: rule 140 changed, every reader of the space reads its audit | at least one mismatch |
| `mutant:audit-person-duplicate`: rule 140 broken by the stub, a person's change on a folder or page is listed twice | at least one mismatch |

The stub has no SSO. Its `POST /stub/sso` stands in for the Entra flow, so
the self-check does not cover the SSO part of setup.

## Isolation and cleanup

- The server target uses the ports of the sign-in gate (4880, 5480, 6380,
  8088) and 4884 for the clock. The gate refuses to start when a port is in
  use, so it does not run beside `e2e/auth/run.sh`.
- Compose projects are named `sotai-http-gate-<pid>-<id>`. The gate removes
  its containers, its `data/` directory and its server process on exit.
- The gate refuses to start when `data/` or `.env` exists.

## Files

| File | Job |
| --- | --- |
| `gate.ts` | Entry point, closed cases, generated sequences, reports, self-check. |
| `world.ts` | Server ids and credentials of one instance; builds a genesis over HTTP. |
| `routes.ts` | The HTTP request for each kernel command. |
| `commands.ts` | Sends a command, compares with `apply`, binds new ids, rule 57 probes, first sign-in. |
| `views.ts` | Sends a view and compares status and content with the kernel. |
| `batch.ts` | The admin batch: answer and refusals against the kernel, then a read back of grants and audit. |
| `expressible.ts` | Which kernel cases have an HTTP form. |
| `answers.ts` | Request record, answer classification ("route missing"), stable order. |
| `model.ts` | Fact queries, contract names, and the kernel-to-wire value encoding. |
| `harness.ts` | The server target: Compose, server start and reset, SSO. |
| `stub.ts`, `stub-state.ts`, `stub-identity-routes.ts`, `stub-node-routes.ts` | The self-check stub. |
| `mutants.ts` | Kernel builds for the stub, including the one-rule mutants. |
| `results.ts` | Counts by kind, by cause and by reason not run. |
| `clock.mjs` | The clock preload for the server process. |

## Limits

- Live sessions (rule 43) are not covered. They need a WebSocket gate.
- Search, backlinks, graph, tags and the tree are not called.
- A pass proves agreement only on the cases that the gate ran.
- The cause label "route missing" relies on the server's current not-found
  answer. It labels causes only; it does not decide pass or fail.
