# Foldkit session teardown

Topic: `effect-folio-foldkit-frontend`

Status: author rebind proposed in the [current packet](review-model-1cbc787e.md).
The sync marker stays at reviewed commit
`e4b087a84957f5bda50fdee53fa530562c16fdbd` until independent review.
All 85 source sites are present, including the page-agent response guard.
The five model roots run through nine positive configurations. The suite
keeps all original obligations and adds native board, recovery and import
checks: 43 distinct safety invariants, four temporal properties, 23 witnesses
and 65 mutants.
The [bound guard receipt](native-retirement-bound-receipt.md) records exit 0
at `ea327657` after all 97 formal rows pass in 324.163 seconds.

Claude cross-family review of `8cab3b65` / `e4b087a8` is CLEAN. Read the
[native retirement packet](native-retirement-review-packet.md) for its source
mapping, every added bound and reproduction commands. Read the
[source-site inventory](native-retirement-binding-sites.md) for every refreshed
and added site. The earlier companion contracts and binding history are in
[the companion-model record](companion-models.md).
The [board room review](board-room-review.md) follows the extracted room
owner and its retained React caller. [source review]
The [portability follow-up](board-portability-review.md) covers the revised
helper pins and extracted offline React hooks. [source review]
The [Stage 3B fix review](stage3b-fix-review.md) closes F01 at the source and
bridge/DOM boundary; full browser acceptance remains separate. [source review]

This model does not certify the React or Foldkit implementation. The source
guard checks that the reviewed paths have not changed since the sync commit.
It does not check that the review is correct. [scope]

## Run the check

From the repository root, run:

```sh
bash tla/session-teardown/check.sh
```

Check `local-procs load` first. The checker runs each JVM in sequence. Each
JVM uses one TLC worker, one active processor and Serial GC. Each heap
is 1536 MiB.
It uses the same TLA+ tools release and jar digest as the removal fence:
release 1.7.4, whose banner reports TLC 2.19. TLC needs no extra install
when that checked jar is already cached. The native source check needs the
repository's locked Node dependencies. [verified]

The full gate also checks the real page-agent response module through the existing
main regression. All 16 positive cases must pass. A pre-transform removes the
captured generation/lifetime comparisons; exactly eight stale-response assertions
must fail, and the other eight controls must pass. Tool errors and different
failures fail the gate. This native source mutant supplements the 65 TLA mutants.
It does not edit product files or replay traces through a production container.
Read `check-source-mutant.py` and `source-mutant.config.mjs`. [verified]

The checker takes a directory lock before it copies inputs. It gives each
JVM a separate temporary directory. It writes logs, exact inputs, hashes,
TLC exit codes, and the source head to `.run/`. [verified]

| Exit | Meaning |
|---|---|
| 0 | Model passes, witnesses and mutants behave as required, and reviewed source is in sync. |
| 1 | Model, witness, mutant, or tool failure. Read the named log. |
| 2 | Model checks pass, but the source binding is pending or stale. |

`check.sh mutants` checks only the mutants. Its exit 0 is not a model or
product pass. [verified]

## Contract and evidence

The design requires retirement before admission of another private lifetime.
The original failure list was frozen at commit `958f31db03d2e3cf0a80b8ee44542d2d49b402a2`.
The extension also follows S3A2-108 through S3A2-128 in the current failure list. [contract]

| Contract | Ground truth |
|---|---|
| Generation stamps, withdrawal, release, cache disposal, auth reread, then admission | `docs/foldkit/stage3-design.md:324`; `docs/foldkit/stage3a2-failures.md:92` |
| One private `/events` owner and no old reconnect or frame publication | `docs/foldkit/stage3-design.md:368`; `docs/foldkit/stage3a2-failures.md:115` |
| Stop must await the active offline run and its mutable work | `docs/foldkit/stage3-design.md:408`; `docs/foldkit/stage3a2-failures.md:141` |
| Cancellation is not rollback or acknowledgement; keep pending edits | `docs/foldkit/stage3a2-failures.md:164`; `docs/foldkit/stage3a2-failures.md:171` |
| Source binding and runtime evidence remain separate | `docs/foldkit/stage3a2-failures.md:183` |

These are design references. The product mapping and its limits are in
[the source review](source-review.md). [source review]

The following state, invariant, mutant and bound sections describe the
unchanged original `SessionTeardown` model. The companion-model record
and native packet describe the other model roots and the added instance.

## State and steps

`session.generation` identifies a private lifetime. It is not the user ID.
Even a new admission of the same user increments the generation. The model
starts with a confirmed user and one live private lifetime. [model]

`Retire` withdraws private outputs and marks the generation retired.
`Release` disposes React islands, subscriptions, `/events`, and QueryClient
handles in separate steps. These steps can finish in any order. The old
callback mailbox survives release, so cancellation alone cannot make the
model pass. [model]

`Barrier` requires every old handle to be released and the offline engine to
be joined. `ReadAuth` waits for that barrier and for sign-out settlement.
`AuthResult` can return either principal, a guest, or an error. `Admit` checks
the barrier again, allocates the next generation, and creates its handles.
Guest admission requires an authoritative guest response. [model]

The model permits failed sign-out followed by an authoritative guest result.
It forbids treating the failure itself as that result. It also permits a
failed sign-out followed by confirmation of the same user, with a new private
generation after retirement. This follows S3A2-53. [model/interpretation]

`Enqueue` captures the generation when work starts. Its mailbox can retain
one callback across both later admissions. The callback can be a query
result, toast, subscription publication, `/events` frame, unauthorized signal,
session result, or offline restart. A separate release message represents a
late duplicate Mount completion. Delivery must use the captured lifetime.
A current same-user session result leaves the lifetime intact. [model]

`offline.runs` includes the run's owned mutable callbacks, persistence waits,
room handoff, and headless flush handles. `StopSources` removes queued restart
work. `RunSettles` means that all work in that run has settled or has stopped.
`JoinOffline` can acknowledge stop only after both steps finish. A buffered
restart message can still arrive later; its generation guard must refuse it.
[model]

`ServerCommit` can occur after retirement but before the run settles. It does
not remove pending records. `PendingEdits` represents records with no confirmed
acknowledgement. This model introduces no new sync or acknowledgement protocol.
[model]

## Invariants

All 13 invariants are enabled in `MC.cfg`. The five output invariants are
stronger than isolation only after the next admission: a retired generation
cannot publish private output while the gate is closed either. [model]

| Invariant | Required result | Failure cases covered at model level |
|---|---|---|
| `TypeOK` | Each state has the specified shape and finite domain. | Model integrity. |
| `PrivateIslandsAreCurrent` | Only current private output is visible; no old React lifetime remains on admission. | 30, 45, 50, 51, 52, 55. |
| `SubscriptionsAreCurrent` | Old private subscriptions cannot remain on admission or publish after retirement. | 47, 48, 51, 67, 76. |
| `QueryCallbacksAreCurrent` | An old callback cannot publish into the current view or cache projection. | 48, 49, 71, 74, 79, 86, 97. |
| `ToastsAreCurrent` | No old private toast remains or appears after retirement. | 30, 48, 86, 97. |
| `EventMessagesAreCurrent` | An old `/events` message cannot publish private state. | 42, 67, 71, 74, 76. |
| `QueryClientIsFresh` | Admission has one new client lifetime and no old client handle. | 49, 50, 51. |
| `OneEventsOwner` | Logical `/events` owners do not overlap across generations. | 61, 63, 66, 76, at the lifetime boundary only. |
| `FailedSignOutNeverInventsGuest` | Only an authoritative auth result can establish a guest. | 24, 53. |
| `OfflineStopIsJoined` | A stop acknowledgement has no live engine, run, or queued restart behind it. | 80, 81, 83, 84, 85. |
| `OfflineJoinedBeforeAdmission` | Every retired offline lifetime is joined before a new private lifetime starts. | 51, 54, 80, 87, 97. |
| `PendingEditsSurviveTeardown` | Teardown retains every unacknowledged pending record. | 60, 88, 89, 92, 93, 96, at the retention boundary only. |
| `SessionSignalsAreCurrent` | An old 401 or session result cannot retire a newer generation. | 33, 35, 46, 54, 56, at the generation boundary only. |

These references identify modeled parts of each failure case. They do not
claim full coverage of any browser, storage, decoder, or server behavior.
[scope]

## Mutants

Each configuration changes one protocol rule. It checks one named invariant.
A mutant counts as caught only with TLC exit 12 and that exact violation.
A parser error, timeout, deadlock, crash, or unrelated failure does not count.
The checker requires all 16 named files. [verified]

| Mutant | Broken rule | Expected invariant | Result |
|---|---|---|---|
| `island-wait` | Admit before old React disposal. | `PrivateIslandsAreCurrent` | Caught. |
| `subscription-wait` | Admit before old subscription release. | `SubscriptionsAreCurrent` | Caught. |
| `events-wait` | Admit before the old `/events` owner releases. | `OneEventsOwner` | Caught. |
| `cache-clear` | Admit while the old client handle remains. | `QueryClientIsFresh` | Caught. |
| `query-callback` | Let an old query result publish. | `QueryCallbacksAreCurrent` | Caught. |
| `toast-callback` | Let an old callback show a toast. | `ToastsAreCurrent` | Caught. |
| `subscription-callback` | Let an old subscription publish. | `SubscriptionsAreCurrent` | Caught. |
| `events-message` | Let a buffered old frame publish. | `EventMessagesAreCurrent` | Caught. |
| `failed-signout` | Treat sign-out failure as guest confirmation. | `FailedSignOutNeverInventsGuest` | Caught. |
| `offline-wait` | Skip the offline join barrier on admission. | `OfflineJoinedBeforeAdmission` | Caught. |
| `offline-ack` | Acknowledge stop while a run or restart remains. | `OfflineStopIsJoined` | Caught. |
| `offline-restart` | Run a buffered restart after joined shutdown. | `OfflineStopIsJoined` | Caught. |
| `durable-purge` | Delete pending records on retirement. | `PendingEditsSurviveTeardown` | Caught. |
| `stale-unauthorized` | Accept an old request's unauthorized result. | `SessionSignalsAreCurrent` | Caught. |
| `stale-session` | Accept an old identity result against the current session. | `SessionSignalsAreCurrent` | Caught. |
| `stale-release` | Let old Mount cleanup remove the current island. | `PrivateIslandsAreCurrent` | Caught. |

For example, `offline-restart` has this failing order: capture a restart,
retire the generation, acknowledge its stopped engine, then deliver the old
restart. The run appears after its join acknowledgement. `stale-release`
releases an old island, admits the next generation, then applies old cleanup
to the new island. Read the full traces in the receipt. [verified]

## Witnesses and checked result

Three unmutated witness configurations assert that a required scenario is
unreachable. Each must fail that named assertion. These are reachability
checks, not failing safety properties and not liveness proofs. [model]

| Witness | Reachable scenario |
|---|---|
| `failed-signout-reread` | Sign-out fails; auth is read again; the same user is admitted with generation 2. |
| `commit-races-stop` | An old run commits after retirement; it settles and joins before generation 2 starts. |
| `delayed-two-generations` | A generation-1 callback is held until generation 3 and is refused. |

TLC checked 1,743,433 generated states and 392,286 distinct states. The main
search finished at depth 41 with an empty queue and all 13 invariants intact.
All three witnesses reached their named target. All 16 mutants were caught.
The full checker returned 2 for the named pending source bindings. [verified]

Receipt: [design check inputs and logs](receipts/design-contract/README.md).
The receipt records the exact source head, tool, command, input hashes, and
exit codes. No application build or browser gate was run for this model-only
task. [verified]

The later source-bound check returned 0 against product commit
`4383594e4a7548cf777efbf2be4a40227b755d43`. It checked the same state count,
13 invariants, three witnesses, and 16 mutants. That historical safety-only
check did not cover S3A2-121. The extension adds its progress and retention
obligations below. [verified/source review]

## Bounds and assumptions

- `MC.cfg` uses two principals, three private generations, two pending record
  kinds, and one delayed mailbox message at a time. It checks one callback
  across two later admissions. [model]
- Mutants use two generations, except old session/401 signals use three so
  a bad late signal can cause a further retirement. The two-admission witness
  also uses three. No symmetry or state constraint hides an interleaving.
  [model]
- Resource release order is arbitrary. Auth can return a user, guest, or
  error. A failed sign-out cannot bypass the subsequent auth read. [model]
- The original `SessionTeardown` model is safety-only. The companion models
  add fairness and temporal obligations below. None proves a wall-clock bound
  or replaces browser checks. [scope]
- `Retire` treats the withdrawal of all private outputs as one atomic step.
  This is an implementation obligation, not a claim about present Foldkit
  scheduling. During source binding, split the action if renderers can expose
  an intermediate state. Do not count a queued message as withdrawal. [scope]
- Each resource set contains one logical owner per generation. It catches
  overlap across generations. It does not enumerate duplicate constructors
  inside one generation, actual WebSockets, React roots, or browser timers.
  Independent runtime checks must count those resources. [scope]
- The mailbox captures the start generation. Runtime tests and source review
  must prove that every request, retry, stream, and callback does the same.
  It does not model request IDs for competing reads in the same generation,
  duplicate sign-out replies, decoder failures, or every query callback at
  once. S3A2-06, 31, 32, 36, and 56 need those additional checks. [scope]
- A run represents all its mutable child work. The binding must establish
  that `RunSettles` means real settlement or stopped access for every child.
  Native APIs, promises, IndexedDB, and cancellation are not executed here.
  [scope]
- Record membership stands for retention of an unacknowledged durable edit.
  The model does not verify Yjs contents, parent remap, acknowledgement state
  vectors, retry keys, or the existing server sync protocol. [scope]
- Public route lifetimes, UI routes, same-user metadata changes, error text,
  notification dispatch details, and auth UI behavior need separate checks.
  The model starts after successful session admission. [scope]
- Durable records have no per-user ownership in the present contract. This
  model does not assign them to a new principal, migrate them, or certify
  cross-account durable storage isolation. That separate item remains open.
  [scope]

## Source binding

`source-bindings.json` stores the representative source sites and the review
path. The verify skill stores the full sync commit and the coverage list.
The guard checks that each site exists inside coverage. It compares tracked,
staged, and untracked covered source with the reviewed commit. This detects
drift; it does not perform the semantic review. [verified]

The source comparison excludes these test paths within the coverage roots:

- File names matching `*.test.*` or `*.spec.*`.
- File names matching `acceptance.steps.*`.
- Any file or directory component starting with `testSupport`.
- Any file below a directory named `e2e`.



Six audited support files use other names. Their importers are tests or
other test support, so they are excluded by exact path:

- `web/src/app/fk/network.steps.ts`.
- `web/src/app/fk/root/scene.steps.ts`.
- `web/src/app/fk/root/testRoute.tsx`.
- `web/src/app/fk/shell/retarget.steps.tsx`.
- `web/src/app/fk/shell/native-runtime.steps.ts`.
- `web/src/app/public/PublicSiteView.testSupport.tsx`.

This list is deliberately exact. `web/src/tables/fixtures.ts` stays covered:
`TablePage`, `ColumnEditor`, and `FormDefinitionEditor` import its values in
product code. A fixture-like name alone is not an exclusion.

Matches are case-sensitive. The coordinator approved this rule because test
changes do not change the modeled product behavior. All other tracked,
staged, and untracked paths remain subject to the strict comparison.
A source binding into an excluded path is an error, not a passing binding.
The gate reports each excluded changed path. Renames compare both old and
new paths, so renaming product code into an excluded file cannot hide its
removal. The index is checked separately from the working tree. Git listings
use null delimiters. This rule does not remove a model, invariant, temporal
property, witness, or mutant.

The [source review](source-review.md) maps the model steps to the call graph
and records the progress obligations and remaining limits. Follow
[verify-session-teardown](../../.claude/skills/verify-session-teardown/SKILL.md)
when the covered source changes. Keep a source-sync pass distinct from
runtime acceptance. [instruction]
