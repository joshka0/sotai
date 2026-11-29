# Expected-principal ordering

This model checks ADR 0021 and EP-42/44/46–65. A captured action must never borrow a replacement user's authority.

Run `bash tla/expected-principal-writes/check.sh`. The registered verify skill is
`.claude/skills/verify-expected-principal-writes/SKILL.md`.

The model checks capture, cookie replacement, credential resolution, admission,
refusal, old auth responses, collab/events reconnect, peer-channel bypass and Reload.
A refusal occurs outside the started-write protocol. Gate closure is synchronous.
React projection withdraws the private subtree in a separate step. A socket's accepted actor
stays fixed. Reload starts a new document; old auth cannot reopen a retired document.

The HTTP instance has two users, anonymous, one operation, two cookie changes
and one Reload. The socket instance has collab and events, one cookie change,
and one reconnect per provider. It permits any old auth result at any step.
These are bounded safety checks. Storage, permission checks, same-user session
revocation, fairness and exactly-once execution belong to separate contracts.

`binding.ts` uses the installed Oxc parser to read wire values, storage names,
namespace shape, Origin call order and `disableBc`
from actual TypeScript syntax. `render-config.ts` places those values in each
TLC config. The source hash guard compares covered files with the sync commit,
including dirty and untracked working-tree content. It returns 2 for drift.
A hash match does not prove the step abstraction. The skill records the source
review each new sync commit requires.

| Mutant | Expected invariant |
|---|---|
| Skip admission | `IntentMatchesActor` |
| Capture after an await | `IntentMatchesActor` |
| Rebind reconnect | `IntentMatchesActor` |
| Refusal keeps admission open | `RefusalClosesGate` |
| Late auth reopens the document | `RefusalClosesGate` |
| Replace a user without Reload | `NoReplacementBinding` |
| Retarget an accepted socket | `SocketIdentityStable` |
| Count refusal as a started write | `RefusalOutsideStartedProtocol` |
| Resolve a second time | `IntentMatchesActor` |
| Send a late callback | `NoLateSend` |
| Allow BroadcastChannel | `NoPeerBypass` |
| Retain the private subtree after projection | `PrivateUIClosed` |
| Recapture a record owner | `RecordOwnerAdmitted` |
| Load another owner's record | `OnlyOwnerLoads` |
| Delete legacy work | `LegacyRetained` |
| Clean up under the current cookie | `CleanupKeepsOwner` |
| Omit owner from the namespace key | `NamespacesSeparate` |
| Resolve identity before Origin admission | `NoCrossOriginLookup` |

A mutant counts as caught only on TLC's property-failure exit 12 and its named
invariant. Parse errors, timeouts and missing tools never count as kills.
The checker uses the existing digest-pinned TLC 1.7.4 jar and one worker.
Each invocation has a 45-second process bound. Logs and source hashes stay in `.run/`.

The shared equality decision has generated runtime property tests. The brief
explicitly requires no Bend for that decision. The older contract wording does
not add a proof claim. The ownership instance checks one pending record, two owners, original and assigned
IDs, one cookie change and owner-preserving copy and cleanup. The Origin instance
checks both trust values and both comparison results. IndexedDB upgrade atomicity,
storage durability, and actual browser recovery require runtime/browser evidence.


## Foldkit generation instance

`FoldkitGenerations.cfg` keeps two users, two operations and at most two generations.
Three new mutants check stale sends, stale refusals and re-entry before release.
The React instances remain unchanged. This additional instance is design evidence only.
Its fresh formalization review and source binding remain pending in the Draft merge request.
