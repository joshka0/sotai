# Collaborative acknowledgement spike

EF01 is a review draft. Existing TLA+ and Bend artifacts remain unchanged.
TLC and Apalache write to `/private/tmp/claude-501/ef01-actor-out` through server port 18841.
Set `EF01_OUT` and `EF01_PORT` for `check.py` (and `EF01_OUT` for `plants.py`) to use another folder and port when another run holds the defaults.
The other audited groups have parked designs in `docs/state-machines/`.
The discarded preliminary models do not meet the model-quality bar.
Their old logs are excluded from proof evidence.

If root dependencies are absent, run `sfw npm ci --no-audit --no-fund`.
Install the isolated tooling through Socket Firewall:

```sh
sfw npm ci --prefix quint/state-machines --ignore-scripts --no-audit --no-fund
```

Run checks from the repository root:

```sh
python3 quint/state-machines/check.py
node_modules/.bin/tsx quint/state-machines/replay.mjs
FINCH_MAIN=EF01_safe node_modules/.bin/tsx quint/state-machines/replay.mjs
FINCH_TRACE_TEST=1 node_modules/.bin/tsx quint/state-machines/replay.mjs
FINCH_TRACE_TEST=late node_modules/.bin/tsx quint/state-machines/replay.mjs
FINCH_TRACE_TEST=clean node_modules/.bin/tsx quint/state-machines/replay.mjs
FINCH_TRACE_TEST=close node_modules/.bin/tsx quint/state-machines/replay.mjs
FINCH_MAIN=EF01_close node_modules/.bin/tsx quint/state-machines/replay.mjs
FINCH_TRACE_TEST=overflow node_modules/.bin/tsx quint/state-machines/replay.mjs
FINCH_MAIN=EF01_overflow node_modules/.bin/tsx quint/state-machines/replay.mjs
python3 quint/state-machines/plants.py
npm run typecheck
node_modules/.bin/vitest run web/src/app/collabAck.test.ts web/src/app/offline/syncEngine.flush.test.ts
node_modules/.bin/tsx e2e/state-machines/ef01.mjs
node_modules/.bin/tsx e2e/state-machines/ef01.mjs --writable
npm run build
```

## Model boundary

One flush actor owns the offline copy. The model has two kinds of action.
Environment actions change the world (socket, server, the document as typed)
and put a message in the actor's mailbox of at most four messages. Actor
actions take the oldest message (`ActorDequeue`) or settle the one running
storage effect (`ClearDone`, `WriteDone`, `CleanDone`, and their failures).
`ActorDequeue` is enabled only when no storage effect runs.

The model is `EF01.qnt`; `EF01_types.qnt` holds its types; `EF01_instances.qnt` holds the instances, the plants, the scripted traces, and the scripted `run` witnesses (`EF01_runs`, `EF01_close_runs`).

The finite state holds two edits, two tombstones, two probes, and two socket
generations. It tracks per-connection role, outbound frame order, probe
sequence bookkeeping, unsolicited replies, deferred callbacks, mixed edits,
checkpoint coalescing, the copy on disk (`retained`, `durClock`, `durDs`), the
unsynced record (`dirty`), and one crash.

A third instance, `EF01_close`, models a collab session that closes while the server holds everything its copy
holds (`collabOffline.ts`). The actor starts after its first step (the clear runs), the provider is gone (no
frame is sent after a crash-free start), only `local` and `settled` reach the actor, and `LocalMixed` is
excluded once `closingDone` holds. The replay starts that actor through `startClosingCopy` and types into a
real `Y.Doc`.

A fourth instance, `EF01_overflow`, models the full mailbox: `deliver` records a drop instead of refusing the
message (`dropOver`, `dropClose`), the fiber applies `overflow` after the message it took, and a dropped
`close` waits for an empty mailbox. `Close` comes once from the environment and ends the fiber at the top of
its loop when nothing is owed. The model found a product bug: a dropped `close` overtook a queued edit and
the fiber ended with the edit unapplied. `flushActor.ts` now applies it only when the mailbox is empty. The
replay passes the model's mailbox size (2) to `startFlushActor`.

Two groups of faults run in separate instances, because together they
multiply the state space: `EF01_safe` has socket faults (viewer, downgrade,
stray frames, reconnect); `EF01_storage` has storage faults (crash, failed
clear, write, or clean, abort, timeout).

Invariants:

- `ackSound`: observable confirmation implies the server holds what the actor
  has processed.
- `copySafe`: whenever the actor is quiet (no storage effect, no local edit in
  the mailbox), the disk copy or the server holds the whole document, or a
  storage effect has failed.
- `editKept`: an edit typed while the clear ran is on disk or on the server
  once the actor is quiet, or a storage effect failed, or the process crashed.

Plants (each must give a counterexample): `legacy` (probe bookkeeping),
`peer_plant` (BroadcastChannel frame counted as server evidence),
`bypass_plant` (a local edit writes the actor state and the disk copy
directly, not through the mailbox), `drop_plant` (the actor never stores an
edit that arrived during the clear).

Overflow plant: `EF01_overflow_plant` forgets a dropped message instead of recording it. Native plants:
`overflow-forgotten`, `dropped-close-forgotten`, `dropped-close-overtakes`, `overflow-keeps-clearing`,
`overflow-writes-nothing`.

Closing-session plants (each must give a counterexample): `EF01_close_bypass_plant` (the old direct clear:
the edit writes the disk copy itself) and `EF01_close_drop_plant`. The scripted `closeEditDuringClear`
witness types the last write while the closing session deletes its copy.

`editDuringClear` is a scripted witness: the edit is typed while the clear
runs, is stored again, is confirmed again, and the copy is cleared again.

Crash: the document returns to what the disk holds. An edit that lived only
in memory is lost, like any unflushed write. This is the one residual window;
`editKept` excludes it on purpose.

`ackSound` compares observable confirmation with independent server state.
The native step never reads that server state. Replay invokes `stepFlush`
through the production actor shell (`startFlushActor`), not a second
implementation of its decisions. The replay offers one staged message at a
time to the real Effect queue and holds each storage effect pending until the
trace settles it. Transport and storage are simulated. The browser
reproduction executes real IndexedDB and WebSocket protocols against a
permission fixture. It does not prove full authenticated application
behavior or PostgreSQL durability.

The liveness check covers a healthy writable connection with weakly fair
transport, actor, and storage actions. It excludes abort, crash, permission
loss, and persistent storage failure. The safety checks include those events.

## Code plants

Run plants without another native test or build in this tree. The runner
changes one source file at a time, runs the replay (random traces on both
instances and the scripted witness), restores exact bytes in `finally`, and
runs a restored baseline. Each plant must fail with `StateMismatchError`;
tool errors do not count as kills.

The pure plants remove deletion confirmation, ignore insertion clocks,
truncate a merged deletion interval, ignore `owed`, clear before confirmation
or before the first sync, accept frames of any generation, forget the unsynced record after a rewrite, or
keep the copy after a clear. The shell plant `bypass-mailbox` applies a local
edit directly instead of through the mailbox. The plant `bypass-actor-on-close` does the same in the
session-close wiring (`closingCopy.ts`): the document's update listener writes the copy itself instead of
sending `local` to the actor. The scripted witnesses are the
control for bugs that random traces rarely reach (`witness` types an edit during the
clear; `witness-late` confirms the server before `Settle`; `witness-clean` types an edit while the record is removed). Removing the `busy` guard
in `schedule` survives on purpose: the shell never steps a message while an effect
runs, so the guard is a second line of defence that no replay can reach. This does not prove
coverage of arbitrary deletion-range layouts or multiple Yjs clients.

The separate shell plant weakens the actual `collabAck.ts` socket-origin guard.
The BroadcastChannel regression must fail. The same check must pass before
mutation and after byte-for-byte restoration. This challenges a real shell
guard rather than the transport guard simulated by the pure-unit replay.

## Pure capability budget

`tsconfig.state-machines-pure.json` uses `noLib`, `types: []`, and `noResolve`.
`types/state-machine-pure-env.d.ts` supplies only deterministic array and
iteration types. The unit cannot resolve host APIs or imported modules.
The main typecheck runs this budget first. An independent author still needs
to challenge the gate from `docs/state-machines/pure-gate-failures.md`.

## Review and acceptance

The first formal review returned CHANGES. The second review passes the
acknowledgement model that preceded the actor. The actor model has no formal
review. Passing model checks and native replay remain distinct from full-app
acceptance.
Native full-app role downgrade and a browser reproduction of the
asynchronous clear race remain outside the delivered acceptance evidence.

Tooling references: [Quint references](../../docs/references/state-machines-quint.md).
