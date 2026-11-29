# Viewer refusal failure list

Status: ready for independent test authorship; product implementation has not started.
Contract: [ADR 0034](../../docs/adr/0034-collab-viewer-refusal.md).
Topic: [[effect-folio-offline-viewer-refusal]]

The independent author owns the gating tests. The implementer must not write
or weaken those tests. Check externally visible outcomes; a mocked filter or
a passing typecheck cannot prove retention through a real reconnect.

## Required evidence

- Record both source commits, build names, exact commands, exit codes and fixture cleanup.
- Reproduce VF-01 against the old product before the fix. Capture the server body and the lost local deletion.
- Run the applicable cases on the legacy React build and Foldkit `main` with the same wire fixtures.
- Use a disposable database, neutral users and neutral page text. Keep credentials and personal content out of artifacts.
- Exercise the real app, real collab WebSocket, IndexedDB and actual owner-bound offline stores.
- Capture a browser recording, trace or screenshots for the visible refusal and retained-work state in each build.
- Check runtime-dependent dispatch in the built container. Save a repeatable report under this directory.
- Derive Quint ordering checks independently. Use TLC, replay real functions and prove planted bugs are detected.
- Classify setup, fixture and comparator failures as harness failures. Do not turn them into product failures or successes.

## Main regression and retention

| ID | Failure to prevent | Observable requirement |
| --- | --- | --- |
| VF-01 | Offline editor deletes text, becomes viewer, reconnects; delete looks saved and local data disappears. | Server keeps its old text. Client receives refusal, remains unconfirmed, retains the deleted version and shows the read-only reason. |
| VF-02 | Refused insertion or replacement is treated differently from a pure delete. | Pure insertion, pure deletion, mixed replacement and delete-all retain their exact local work after refusal. |
| VF-03 | A closed offline page loses work during a headless flush. | Reconnect while another page is open. The real engine gets refusal; dirty metadata and persisted Yjs state remain. |
| VF-04 | A restored disk snapshot is considered confirmed before its refused updates reach the server. | Load the snapshot before creating the tracker and after creating it. Both remain unconfirmed and recoverable. |
| VF-05 | Navigation or editor disposal deletes refused work. | After refusal, navigate away and return. Recover the same local change; server content remains unchanged. |
| VF-06 | Reload erases the refusal or prevents recovery. | With functioning IndexedDB, reload as the same owner. The snapshot, dirty entry and read-only reason survive. |
| VF-07 | Connected-but-refused edits never enter the dirty list. | Refuse an update while the socket stays open. The open session registers the retained copy before disposal. |
| VF-08 | A failed local-to-server ID handoff deletes its source copy. | Refuse edits during room handoff. Preserve the recovery snapshot and owner under the existing ID handoff contract. |
| VF-09 | Controlled retirement recovery acknowledges refused work. | Where the build exposes recovery, refuse its collab updates. Recovery remains unsuccessful and retains its snapshot. |
| VF-10 | Storage failure is reported as durable recovery. | With IndexedDB unavailable or failing, keep the in-tab copy and existing storage warning. Do not claim survival after tab close. |
| VF-11 | An asynchronous cleanup scheduled before refusal still deletes pending work. | Hold dirty-store readiness and cleanup boundaries. Deliver refusal before cleanup admission; unconfirmed work remains. |

## Server dispatch and permission changes

| ID | Failure to prevent | Observable requirement |
| --- | --- | --- |
| VF-12 | Read-only admission sends sync before the refusal. | A viewer receives `[4,2,0,0]` before initial Yjs sync frames. The socket remains readable. |
| VF-13 | A viewer can mutate through sync-step-2. | Send a real changed Yjs step-2 payload. Receive refusal; live room, persisted body and another reader stay unchanged. |
| VF-14 | A viewer can mutate through an update frame. | Send a real Yjs update payload. Receive refusal; the update is neither applied nor broadcast. |
| VF-15 | Live demotion bypasses refusal because only the upgrade role is checked. | Demote an existing editor connection. Updates admitted after the watcher observes demotion are refused. |
| VF-16 | A checkpoint is accepted while the connection is read-only. | Request ID `7` receives exactly `[4,2,7,0]`; it receives no accepted response. |
| VF-17 | Duplicate wrapped listeners send conflicting or duplicate checkpoint replies. | One valid request yields one control response. Custom control never reaches the reference Yjs handler. |
| VF-18 | Editor or administrator updates regress. | A writable connection applies updates and returns matching checkpoint acceptance with the actual room vector. |
| VF-19 | Comment access silently grants body edit access. | A commenter receives the same read-only refusal as a viewer for body mutations. Existing comment rights stay intact. |
| VF-20 | Share viewers bypass refusal or the read filter. | Read-only share connections receive refusal for mutations and retain their existing read limits. |
| VF-21 | Public visitors leak presence through the new dispatcher. | Public readers receive allowed content and read-only control only. No inbound or outbound awareness passes. |
| VF-22 | Denied resources gain readable sockets. | Access-ended and hidden-resource cases retain existing rejection behavior. No checkpoint loads or reveals a denied room. |
| VF-23 | A read-only refusal is confused with changed identity. | Refusal does not retire the principal, replace its owner, trigger Reload or alter the `4409` mismatch contract. |
| VF-24 | A valid accepted update is cancelled by a later demotion or sign-out. | Previously admitted updates keep the existing room persistence contract. Later refused updates do not land. |
| VF-25 | A missing room or failed dispatch fabricates acceptance. | The server produces no accepted checkpoint for a missing room or an earlier dispatch failure. Local work remains pending. |

## Confirmation ordering

| ID | Failure to prevent | Observable requirement |
| --- | --- | --- |
| VF-26 | An unrelated sync reply confirms a refused delete before refusal arrives. | Hold a resync reply generated before the delete. Send delete and checkpoint; deliver the old reply first. Confirmation never becomes true. |
| VF-27 | Initial sync or `synced: true` is treated as acceptance. | Ordinary sync-step-1, sync-step-2, status and awareness events cannot confirm pending local work. |
| VF-28 | A checkpoint precedes the initial client diff. | Call confirmation while first sync is incomplete. No checkpoint can confirm disk-loaded deletes before their initial diff is sent. |
| VF-29 | Acceptance is inferred without the insertion history. | A matching accepted response with an insufficient state vector cannot confirm missing local insertions. |
| VF-30 | An old checkpoint confirms newer local changes. | Send a checkpoint, then another insertion, deletion or mixed update. Its reply confirms at most work captured by that checkpoint. |
| VF-31 | A duplicate or unsolicited acceptance retires checkpoints. | Unknown IDs, duplicate IDs and ID `0` acceptances cannot confirm work. |
| VF-32 | A closed socket's response confirms work on a new connection. | Disconnect with a checkpoint pending, reconnect, then deliver the stale reply. Keep work pending until the new socket confirms. |
| VF-33 | A later acceptance erases refusal on the same socket. | After valid refusal, send ordinary sync and matching acceptance. Refused work and its notice remain. |
| VF-34 | Regaining edit access falsely confirms an update that was dropped earlier. | Restore edit access. Only a fresh socket, a resent diff and matching acceptance permit cleanup and remove the refusal reason. |
| VF-35 | Reconnect alone clears refusal and local persistence. | Reconnect as viewer repeatedly. Each attempt remains unsuccessful; the snapshot and refusal remain visible. |
| VF-36 | A confirmation wait reports success after refusal, abort or disposal. | Pending waits settle unsuccessfully on refusal and disposal, and on abort where supported. No late success or leaked timer remains. |
| VF-37 | Checkpoints stop during continuous typing. | Writable steady edits still receive bounded confirmation progress. Newer work does not reset the oldest unconfirmed time. |
| VF-38 | Server-origin updates create false unsaved work. | Another editor's ordinary edits do not mark an untouched reader dirty or show a refusal warning. |
| VF-39 | Socket send failure creates a checkpoint that can later be accepted. | A request whose send fails cannot retire local work. A later healthy connection can recover it. |

## Wire validation and privacy

| ID | Failure to prevent | Observable requirement |
| --- | --- | --- |
| VF-40 | The two builds encode different contracts. | Independently encode and decode each ADR frame against both servers and clients. Require the exact same bytes and outcomes. |
| VF-41 | Truncated or invalid frames escape listeners or confirm work. | Check truncation, invalid varuint, invalid vector, unknown operation or reason, zero request ID and unsafe IDs. No acceptance or cleanup occurs. |
| VF-42 | A client-supplied acceptance or refusal changes server state. | Inbound server-only control operations cannot mutate the room, change rank or grant confirmation authority. |
| VF-43 | An older server silently enables the old delete heuristic. | With no control reply, pending work times out and stays retained. Ordinary Yjs replies do not substitute for acceptance. |
| VF-44 | Refusal leaks another user's retained work. | Switch owners through each build's existing lifecycle. Do not load, send, erase or display another owner's content or refusal details. |
| VF-45 | Refusal breaks legacy unowned retention. | Unowned metadata and legacy Yjs databases remain unopened and undeleted by normal recovery. |
| VF-46 | Refusal payloads leak account or page content. | Control frames contain only the specified opcode, request ID, reason or state vector. No user IDs, titles or text enter refusal payloads. |

## User-visible behavior and recovery

| ID | Failure to prevent | Observable requirement |
| --- | --- | --- |
| VF-47 | An open editor shows Saved or only a connection error after refusal. | Its existing save indicator shows that the work was not saved because the user can only view. The retained-work message is visible. |
| VF-48 | Background refusal is invisible outside the editor. | The existing offline panel shows the read-only reason for retained dirty work after headless refusal and after reload. |
| VF-49 | A plain viewer read produces a false data-loss warning. | With no pending local work, opening and closing a viewer page creates no refused dirty entry or unsaved-work warning. |
| VF-50 | Recovery reports success before retained work reaches the server. | Restore edit rights, start a fresh connection and confirm the resent diff. Only then remove dirty metadata and local recovery data. |
| VF-51 | A successful recovery duplicates text or resurrects deleted text. | After recovery and another reload, both browser and server contain the intended deletion or insertion exactly once. |
| VF-52 | One page's refusal blocks another page's save. | Refuse page A, accept page B. Keep A's snapshot; confirm B normally. Scope refusal state by owner and page. |
| VF-53 | The reason disappears when a retry fails for a different transport reason. | After read-only refusal, fail a later connection or probe. Keep the known refusal until successful confirmation or supported owner discard. |
| VF-54 | The notice fails outside English or with assistive technology. | Use both builds' translation system. Check English text, supported bundle keys and an accessible visible status or notice. |

## Limits and decisions for the coordinator

- This list defines planned checks. No test, container run, browser run or formal proof has run at this stage.
- ADR 0034's approved contract includes numbered acceptance because an uncorrelated sync reply can confirm a delete too early.
- An independent author writes the gating tests. Product implementation waits for failing tests and the coordinator's GO.
- The coordinator assigns independent formal authorship before product implementation starts.
- Preserve build-specific session lifetimes. Do not port Foldkit retirement code into React or introduce new React components.
- Keep existing formal models and report stale source bindings separately. Do not weaken a model to accept the implementation.
