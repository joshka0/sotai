# ADR 0034: Collaborative update refusal and confirmation

Date: 2026-11-09.
Status: approved wire contract, confirmed by the coordinator on 2026-11-09.
Wire type `4`, correlated checkpoints and `READ_ONLY` refusal use one format
on both builds. Implementation waits for independent tests that fail against
the old behavior and the coordinator's GO.
Topic: [[effect-folio-offline-viewer-refusal]]

## Context

An editor can change a page offline after an administrator reduces the
editor's access to viewer. On reconnect, the server accepts a readable socket
but drops updates that need edit access. The server sends no refusal.

`server/content/collabUpgrade.ts` owns this filter. `server/collab.ts` installs
the upgrade handler and owns room persistence. Older comments still name
`makeReadOnly`, but the active filter reads the connection's current rank.
Commenters also lack document edit access. ADR 0017 and its commenter amendment
keep commenting separate from editing the page body.

`web/src/app/collabAck.ts` compares server state vectors to local insertions.
A pure deletion changes no state vector. The tracker treats the next server
sync-step-1 frame as the answer to its oldest probe, then confirms the delete.
An unrelated resync reply can take that probe's place. A viewer's discarded
delete can therefore appear confirmed before a later refusal arrives.

The EF01 change on `main` already tracks deletion intervals. It prevents the
state-vector-only deletion error, but does not report server refusal. Keep its
`AckState`, `transitionAck`, evidence observer and flush actor boundaries.

Both `collabOffline.ts` and the headless flush can delete a local copy
after confirmation. The retained copy and its dirty record must survive a
refusal, including a refusal during a headless flush.

## Options

- Keep silent filtering. This loses refused work without notice.
- Add refusal only. An unrelated earlier sync reply can still confirm a delete before the refusal arrives.
- Add explicit refusal and numbered confirmation checkpoints. Choose this option so confirmation refers to preceding updates.

## Choice

### Wire format

Reserve top-level message type `4` for Folio collaboration control. The
existing Yjs sync, awareness, authentication and awareness-query types stay
unchanged. Encode each field with `lib0/encoding`; decode with `lib0/decoding`.
The shared contract lives in `shared/collabControl.pure.ts` before implementation
crosses server and browser zones. Consumers import that module directly. React and Foldkit use identical bytes.

| Direction | Fields, in order | Meaning |
| --- | --- | --- |
| Client to server | `varUint(4), varUint(0), varUint(id)` | Checkpoint request. |
| Server to client | `varUint(4), varUint(1), varUint(id), varUint8Array(stateVector)` | Checkpoint accepted. |
| Server to client | `varUint(4), varUint(2), varUint(id), varUint(0)` | Updates refused because the connection can only view. |

The last field of a refusal is reason `0`, named `READ_ONLY` in the contract.
A request ID is an integer from `1` through `Number.MAX_SAFE_INTEGER`.
ID `0` identifies an unsolicited refusal; clients never request ID `0`.
For example, unsolicited refusal is the byte sequence `[4, 2, 0, 0]`.
A checkpoint with ID `1` is `[4, 0, 1]`; its refusal is `[4, 2, 1, 0]`.
The server echoes each valid requested ID. IDs never carry user or page data.
Malformed frames, invalid IDs and unknown operations cannot produce acceptance.

### Server behavior

One connection dispatcher handles control messages once, before the reference
Yjs handler. A control message never reaches `Y.applyUpdate`. The dispatcher
checks the same current rank as the existing update filter.

Send unsolicited refusal before initial Yjs sync frames when the admitted
connection lacks edit access. Send it when a live connection loses edit access,
before that connection can receive confirmation for subsequently refused work.
Also send it whenever the server drops a sync-step-2 or update frame for lack
of edit access. Do not apply or broadcast the dropped update.

Process checkpoint requests in WebSocket receive order, after all earlier
frames on that connection have completed their synchronous room dispatch.
If the current connection lacks edit access, answer with refusal and the
requested ID. Otherwise, answer with acceptance, the requested ID and the
room's state vector. A missing room or failed dispatch cannot produce acceptance.

Keep sync-step-1 and awareness behavior for signed-in viewers. Public visitors
remain silent viewers: no awareness enters or leaves their connection.
Share viewers receive the same content-free refusal. Denied page reads retain
their existing HTTP rejection or close `4403`. Principal mismatch retains
close `4409`; read-only refusal never retires the account or changes its owner.

Acceptance means that prior updates reached the live room under its existing
permission checks. It does not acknowledge a PostgreSQL commit. Room save,
retry and sign-out durability retain their existing contracts.

### Client confirmation

Remove confirmation based on pairing ordinary sync-step-1 replies with probes.
Yjs sync and periodic resync continue to exchange content; those messages alone
cannot confirm local work.

After initial Yjs sync, send a checkpoint after preceding local updates have
been sent on that socket. Track the request ID, the socket generation and the
local insertion and deletion checkpoints that the request follows. Count
deletions in mixed insert/delete updates as well as pure-delete updates.
Do not send a confirmation checkpoint before the initial client diff is sent.

Only a matching acceptance from that socket can retire its captured deletion
checkpoints. Its state vector must also cover the corresponding local
insertions. Newer local changes remain pending. IDs increase for the tracker's
lifetime; reconnect discards outstanding requests without reusing IDs.
Duplicate, unknown and old-socket responses cannot confirm anything.

On Foldkit, the checkpoint gate supplies captured insertion clocks and captured
deletion intervals to the existing EF01 kernel only after acceptance. The
response vector must cover the captured snapshot. Ordinary sync frames supply
no confirmation evidence. The flush actor still owns storage ordering. React
keeps its numbered local checkpoints; porting the EF01 kernel is separate work.

A valid refusal takes effect synchronously. Preserve every unconfirmed local
checkpoint. Resolve pending confirmation waits as unsuccessful and expose
`READ_ONLY` to the caller. Ordinary sync, awareness, status events and later
acceptance on that socket cannot erase this refusal or confirm refused work.
An untouched viewer session has no refused local work to report.

A fresh socket starts a new confirmation generation but keeps local pending
work. It must resend the Yjs diff and receive a matching accepted checkpoint
before cleanup. Regaining edit access on the old socket alone cannot confirm
previously dropped work. Reopening the page or starting a fresh flush permits
recovery after edit access returns. Reconnect alone never clears the copy.

### Retention and notice

An open session records unconfirmed refused work as dirty even when its socket
still reports connected. Retain its Yjs snapshot with the existing owner and
page key. A headless flush records the same refusal and leaves both the dirty
record and the stored document intact. A failed page-ID handoff keeps its
recovery copy. Controlled retirement recovery also keeps refused work.

Store `READ_ONLY` with the affected owned dirty record so the reason survives
page navigation, reload and a later background attempt. The optional refusal
field describes a known refusal; records without that field remain pending.
The metadata store keeps its current ownership and version. Clear the reason
only after a fresh connection confirms the work or the owner explicitly
discards the work through an existing supported action.

Use the existing save indicator and offline panel in each build. Show:
"Changes not saved because you can only view this page. Your work is kept on
this device." Show the reason for headless refusals in the offline panel too.
Use each build's translation system and existing UI components. Ordinary
viewer reads do not show an unsaved-work warning. Do not claim disk durability
when storage is unavailable; keep the existing memory-only storage warning.

The refusal is local to its owner and page. Other users see only the existing
content-free retained-work notice under ADR 0021. A read-only refusal does not
enable editing, substitute a user, overwrite the server text or reload the tab.

## Consequences

The client and server ship together on `main` and the legacy React build. There is no
fallback to the old delete-confirmation heuristic. An older server cannot
confirm this client's pending work through ordinary Yjs sync. Old open tabs
need the new client to receive this protection.

The permission filter stays authoritative. This change adds no authorization
right, database migration, parallel recovery store or React component.
The two builds keep their distinct session lifetimes from ADR 0021.

## Verification plan

The independent author owns tests from
`e2e/viewer-refusal/FAILURE-LIST.md`. Run the deletion repro against the old
behavior before implementation. Product code and gating tests have different
authors. No test or proof is claimed by this ADR.

Use Quint for socket generations, updates, permission changes, checkpoints,
refusal and cleanup ordering. Check with TLC and replay traces through the
real functions, including planted bugs. Keep existing TLA+ models and their
properties; report stale bindings separately. Put new pure decisions in the
repository's gated pure units; use Bend for any nontrivial pure decision.
The coordinator deferred independent Quint work until the React implementation
passes its acceptance gate (2026-11-09). No formal receipt is claimed.

Typecheck both builds with `npm run typecheck`. Run independent acceptance
and targeted existing suites. Verify the notice in each real browser build
and runtime-dependent socket handling in the built container. Preserve the
commands, source IDs and repeatable artifacts. Do not merge either MR here.
