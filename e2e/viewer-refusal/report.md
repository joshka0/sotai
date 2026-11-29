# Viewer refusal gate

Run: 2026-11-09T21:10:08.182Z

Source under test: `59f90711b0e466ce631d9b4658f87ab277d3da43` on `fix/viewer-refusal-main` (clean web, server and shared).

Client build stamp: `dfc8f4329c1ed29a381281ce39e3bb84396a66d306bc45abea8fbd23f19d3781` (rebuilt for this run).

Reproduce: `npm run gate:viewer-refusal`

Exit codes: vitest 0, playwright 0. Cases: 59. Passed: 59. Failed: 0.

Browser cases keep a Playwright trace and screenshots under `artifacts/test-results/`; open one with `npx playwright show-trace <path>/trace.zip`. The server log is `artifacts/server.log`.

| Case | Phase | Title | Result | First failure |
|---|---|---|---|---|
| VF-01 | browser | an offline deletion refused after a demotion is kept, shown as refused, and the server keeps its text | PASS |  |
| VF-02 | browser | a refused deletion keeps its exact local work | PASS |  |
| VF-02 | browser | a refused insertion keeps its exact local work | PASS |  |
| VF-02 | browser | a refused replacement keeps its exact local work | PASS |  |
| VF-02 | browser | a refused delete-all keeps its exact local work | PASS |  |
| VF-03 | browser | a headless flush that is refused leaves the dirty record and the stored document | PASS |  |
| VF-04 | client | a restored disk snapshot stays unconfirmed and recoverable, loaded before or after the tracker exists | PASS |  |
| VF-05 | browser | navigating away and back after a refusal keeps the same local change | PASS |  |
| VF-06 | browser | a reload as the same owner keeps the snapshot, the dirty entry and the read-only reason | PASS |  |
| VF-07 | browser | a refused edit with the socket still open registers the retained copy before the editor closes | PASS |  |
| VF-08 | browser | a refused deletion typed during the page-id handoff keeps the recovery copy under its owner | PASS |  |
| VF-09 | client | retirement recovery keeps the retained snapshot and dirty record when the server refuses its updates | PASS |  |
| VF-09 | client | control: retirement recovery cleans the retained snapshot once the server accepts the checkpoint | PASS |  |
| VF-10 | browser | with storage failing, the in-tab copy and the storage warning stay and no durability is claimed | PASS |  |
| VF-12 | server | a read-only admission sends the refusal [4,2,0,0] before any Yjs sync frame and stays readable | PASS |  |
| VF-13 | server | a viewer sync step 2 with a real change is refused and reaches neither the room, a reader nor the page row | PASS |  |
| VF-14 | server | a viewer update frame with a real change is refused and neither applied nor broadcast | PASS |  |
| VF-15 | server | an editor demoted while connected is told, and its later updates are refused and not applied | PASS |  |
| VF-16 | server | a checkpoint request from a read-only connection gets exactly [4,2,7,0] and no acceptance | PASS |  |
| VF-17 | server | one valid checkpoint request yields exactly one control response, for editors, viewers and share viewers alike | PASS |  |
| VF-18 | server | editors and administrators apply updates and get a matching acceptance with the actual room vector | PASS |  |
| VF-19 | server | a commenter gets the same read-only refusal for body updates and still comments | PASS |  |
| VF-20 | server | a read-only share connection gets the refusal, cannot mutate, and cannot read a sibling page | PASS |  |
| VF-21 | server | a public visitor gets the refusal and page content only: no awareness passes in either direction | PASS |  |
| VF-22 | server | access-ended, hidden and unknown rooms keep their rejection and never answer a checkpoint | PASS |  |
| VF-23 | server | a read-only refusal keeps the connection and principal; the 4409 mismatch close stays and carries no control frame | PASS |  |
| VF-24 | server | an update admitted before a demotion persists; one sent after it is refused and does not land | PASS |  |
| VF-25 | server | no acceptance for a missing room or after a failed dispatch; a healthy connection is accepted | PASS |  |
| VF-26 | client | a resync reply generated before a delete cannot confirm it; refusal then ends the wait | PASS |  |
| VF-27 | client | initial sync, synced, resync and awareness frames cannot confirm pending local work | PASS |  |
| VF-28 | client | no checkpoint leaves before the initial client diff, and one follows it | PASS |  |
| VF-29 | client | a matching acceptance with an insufficient vector cannot confirm missing insertions | PASS |  |
| VF-30 | client | a checkpoint reply confirms only work captured by that checkpoint, never newer insertions, deletions or mixed updates | PASS |  |
| VF-31 | client | unknown, duplicate and zero-id acceptances confirm nothing | PASS |  |
| VF-32 | client | a closed socket's late reply cannot confirm work on its successor; ids are not reused | PASS |  |
| VF-33 | client | after a valid refusal, ordinary sync and a matching acceptance neither erase it nor confirm the work | PASS |  |
| VF-34 | client | regained edit access on the old socket cannot confirm dropped work; a fresh socket, resent diff and acceptance can | PASS |  |
| VF-35 | client | reconnecting as a viewer repeatedly never confirms the retained work | PASS |  |
| VF-36 | client | pending waits settle unsuccessfully on refusal and on disposal, and leave no timer behind | PASS |  |
| VF-37 | client | steady typing on a writable socket keeps getting bounded confirmation and the oldest pending time advances | PASS |  |
| VF-38 | client | another editor's edits, and an untouched viewer session, create no pending work | PASS |  |
| VF-39 | client | a request whose send fails cannot be accepted later; a healthy request recovers the work | PASS |  |
| VF-40 | client | the client decodes hand-assembled ADR frames: acceptance [4,1,id,len,vector...] and refusal [4,2,id,0] | PASS |  |
| VF-40 | server | the server speaks the exact ADR bytes: [4,2,0,0], [4,2,1,0] and the canonical acceptance | PASS |  |
| VF-41 | client | truncated or invalid control frames from the server confirm nothing and do not break the socket | PASS |  |
| VF-41 | server | malformed or invalid control frames from a client produce no acceptance and leave the server and other sockets working | PASS |  |
| VF-42 | server | server-only control frames sent by a client change no state, rank or confirmation authority | PASS |  |
| VF-43 | client | an older server that never answers control frames leaves pending work pending after a timeout | PASS |  |
| VF-44 | browser | a second owner on the same browser never loads, sends, erases or sees the first owner's refused work | PASS |  |
| VF-45 | browser | unowned metadata and legacy Yjs databases stay unopened and undeleted by a refusal | PASS |  |
| VF-46 | server | control frames hold only the opcode, id, reason or state vector: no user, title or text | PASS |  |
| VF-47 | browser | an open editor whose edit was refused says so instead of Saved | PASS |  |
| VF-48 | browser | the offline panel shows the read-only reason after a headless refusal and after a reload | PASS |  |
| VF-49 | browser | opening and closing a viewer page with no local work creates no dirty entry and no warning | PASS |  |
| VF-50 | browser | recovery cleans only after a fresh connection resends the diff and the checkpoint is accepted | PASS |  |
| VF-51 | browser | a recovered replacement appears exactly once in the browser and on the server after reloads | PASS |  |
| VF-52 | browser | a refused page keeps its snapshot while another page saves normally | PASS |  |
| VF-53 | browser | the known refusal survives a later connection failure for another reason | PASS |  |
| VF-54 | browser | the notice is translated in every language bundle and announced to assistive technology | PASS |  |
