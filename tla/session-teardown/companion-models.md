# Companion models and earlier binding evidence

This record preserves the original companion contracts and earlier binding receipts.
The binding history at the end is historical. The current source marker and
suite totals are in [the skill](../../.claude/skills/verify-session-teardown/SKILL.md)
and [the overview](README.md).
The native extension, added bounds and cross-family review are in
[the native retirement packet](native-retirement-review-packet.md).

## Retirement progress and implementation edges

The original safety model, bounds, invariants, mutants, and witnesses remain
unchanged. Four bounded companion models add the implementation edges.
These models share the retirement contract through source review. They are
not a mechanically checked refinement of `SessionTeardown`.

| Model | Bound | Safety invariants | Temporal properties |
|---|---|---|---|
| `SessionTeardown` | Two principals, three generations, one delayed callback, two pending records | 13 | 0 |
| `RetirementProgress` | One retiring generation and successor; one editor or headless document; one optional create, discard, or retry | 8 | 3 |
| `VolatileCaches` | Each of six named caches; one key; one old completion; two generations | 2 | 0 |
| `RootRemount` | One requested logout, one disposed root, one replacement, one cleanup operation | 2 | 1 |
| `InviteRefresh` | One guest origin, two possible users, three generations, two route lifetimes | 2 | 0 |

Retry and observer-timeout cycles remain unbounded in the finite state graph.
A user can leave the failure visible forever. Neither retry nor successful
storage is assumed fair. `CHECK_DEADLOCK FALSE` allows terminal states and
stalled operations. Temporal checks still inspect their infinite stuttering
behaviors. No symmetry or state constraint removes a liveness counterexample.

### Progress and retention

`RetirementProgress` separates the physical release from its observed promise.
`ObserveTimeout` can show failure while the old release remains running.
`Retry` observes that same release. Only a settled failure permits another
physical attempt. No timeout or failure counts as successful retention.

`LoadSettles` models initial IndexedDB load success or error settlement.
`StartClose` waits for it. An early destroy disables `LoadSettles`, matching
the suppressed `synced` event in y-indexeddb. An observer timeout can show
failure but cannot repair that lost readiness event.

`CloseSettles` can reject. An editor then keeps its Y.Doc. A headless caller
runs its document finalizer while the persistence owner keeps a recovery
snapshot. Only a successful close confirms retention. The snapshot models
recoverable bytes in the current tab, not survival of a crash or reload.

A deferred widget unmount can succeed or reject after its timer fires.
A rejected widget is not marked released. Once other cleanup and retention
succeed, the failed state offers Reload. Storage failures offer Retry.
`Reload` ends the modeled old tab; it does not count as successor admission.
The logout ordering for widget reload is outside this companion model.

| Obligation | Meaning | Breaking mutant |
|---|---|---|
| `RetirementSettles` | Each observed retirement reaches completion or a visible recovery action | `swallow-failure`, `no-timeout` |
| `ReadinessSettles` | Each old readiness wait settles if initial load can settle | `early-destroy` |
| `RejectedHeadlessCloses` | A rejected close cannot skip the headless document finalizer | `skip-finally` |
| `AdmissionAfterRetention` | The successor requires confirmed retention and document disposal | `admit-on-failure` |
| `CloseKeepsRecovery` | The old document, a recovery snapshot, or confirmed storage keeps the edits | `lose-recovery` |
| `FailureOffersRecovery` | A visible failure enables Retry or Reload | `no-retry` |
| `ReleaseIsSingleFlight` | Retry cannot overlap physical releases | `overlap-retry` |
| `WidgetsJoinedBeforeAdmission` | Deferred roots finish before successor admission | `skip-widget` |
| `OfflineUIJoinedBeforeAdmission` | Originating create, discard, and manual retry settle before admission | `skip-create`, `skip-discard`, `skip-retry` |
| `CompletedReleaseJoinsCleanup` | A settled release failure cannot skip other cleanup | `fail-fast` |
| `ReloadAfterRetention` | Reload is offered only after retention and other work settle | `reload-before-retention` |

### Caches, replacement roots, and invites

`VolatileCaches` checks EmbedView, wikilinks, folioLinkIndex, mentionIndex,
page-index, and liveDocText with the same abstract ownership rule.
`ClearQuery` does not clear module data. Retirement and admission clear the
registered module cache. An old completion retains its original identity.
It can neither fill, delete, nor notify a replacement slot.

`RootRemount.RequestLogout` records the imperative request before root
unmount. The replacement may mount during cleanup. Its auth read waits for
the old cleanup and sign-out settlement, including sign-out failure.
A rejected cleanup remains failed with a retry action.

`InviteRefresh` separates invite response delivery from navigation.
A focus refresh can admit the accepted user between either step.
Both guards accept that immediate successor only for the accepted user and
same invite route. A later generation, another user, or another route cannot
consume the old destination.

| Obligation | Breaking mutant |
|---|---|
| `ModuleCachesAreCurrent` | `module-clear` |
| `ModuleCallbacksAreCurrent` | `module-fill`, `module-delete`, `module-notify` |
| `ReplacementReadAfterSignOut` | `drop-logout`, `remount-read-early` |
| `ReplacementReadAfterCleanup` | `remount-failure-open` |
| `ReplacementReleaseSettles` | `remount-hide-failure` |
| `EligibleInviteNotDropped` | `invite-drop-focus` |
| `InviteNavigationIsCurrent` | `invite-other-user`, `invite-later-generation`, `invite-effect-guard` |

### Fairness assumptions

Only weak fairness is used. A continuously enabled scheduled action must
run eventually. No finite wall-clock deadline is proved.

| Scope | Assumption |
|---|---|
| Retirement | Parent unmount and the scheduled widget timer eventually execute. The timer can reject. |
| Retirement | Enabled close startup, document finalizers, release completion, and observer delivery eventually execute. |
| Retirement | A pending observer timer eventually fires unless completion disables it. A permanently blocked event loop is excluded. |
| Readiness only | `WF_vars(LoadSettles)` assumes initial storage load eventually succeeds or reports an error while the store remains open. |
| Replacement root | Cleanup eventually resolves or rejects; sign-out starts and settles; barrier results and the failure view are eventually delivered. |
| Caches and invites | No fairness assumption; these models check safety only. |

Retirement visibility does not assume eventual socket, offline work, or
storage settlement. Readiness does need its stated initial-load assumption.
The replacement-root progress property is conditional on cleanup and
sign-out settlement. It does not yet model that path's observer timeout.

### New reachability witnesses

The seven added witnesses require real paths to these states:

- A failed retirement retries and admits the successor after retention.
- A storage failure leaves the editor document and recovery snapshot alive.
- An old cache completion arrives after a new cache entry exists.
- A replacement root reads auth after requested sign-out settles.
- A focus refresh wins the race and the invite destination still applies.
- A pending release exposes Retry while physical work remains running.
- A failed widget offers Reload after storage retention succeeds.

Each witness violates one named negated reachability invariant. All eight
new safety obligations in `RetirementProgress`, the six other new safety
obligations, and all four temporal properties have named mutants.
Temporal mutants must exit 13 and report a temporal violation. Each temporal
mutant config names exactly one property. Safety mutants and witnesses must
exit 12 and report their exact invariant. Parser errors and deadlocks never
count as caught.


## Historical board-portability binding

The historical binding is `fb0d969383b87ff1d1d46a099d0f76160aa77246`. The
[board room review](board-room-review.md) covers all six changed product
paths since `a7a94286`. Two new anchors bind the extracted room owner and
its React caller; all 51 earlier anchors remain unchanged. The
[portability follow-up](board-portability-review.md) adds one offline React
subscription anchor after reviewing its unchanged stores and consumers. The
[Stage 3B fix review](stage3b-fix-review.md) follows the native frame owner
through hidden creation, guarded reveal, synchronous withdrawal, and stale
lease cleanup. The title guards cover synchronous withdrawal and a queued
view of the retired model. Deferred islands remain in the generation-keyed
React tree. All 54 sites are bound; none remains TODO.

The [initial Stage 3B review](stage3b-review.md) records 38 drifted product
paths and the original F01 counterexample at `2e9f89a7`. That evidence remains
preserved. The fix promotes five moved anchors and adds four frame/title
sites. The deferred-import review adds two more sites. The bridge diagnostic retains the original failure condition and
passes 16 checks. It does not run the full application or browser paint.

The earlier [merge review](merge-review.md) and [gate RED review](gate-reds-review.md)
remain part of the binding history. Every product coverage path and the
approved test exclusions remain. The five models, 27 invariants, four temporal
properties, ten witnesses, and 42 mutants are unchanged.

The binding does not prove the full shell, import, or attachment protocols.
It excludes memory-only server recovery and explicit discard internals
(S3A2-130 through S3A2-140), widget-reload logout ordering (S3A2-129), actual
browser visibility, and storage contents. These limits do not remove a
model property or mutant.
