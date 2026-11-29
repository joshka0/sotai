# Viewer refusal gate

Run: 2026-11-09T13:23:10.543Z

Source under test: `dad08647e18cee862b24a7fc2c69f8c1b57d21e8` on `fix/viewer-refusal-main` with uncommitted changes: `M server/content/collabUpgrade.ts`, `M shared/contracts.ts`, `M web/src/app/collabAck.ts`, `M web/src/app/collabOffline.ts`, `M web/src/app/header/native/message.ts`, `M web/src/app/header/native/model.ts`, `M web/src/app/header/native/observers.ts`, `M web/src/app/header/native/update.ts`, `M web/src/app/header/native/view.ts`, `M web/src/app/i18n/de.json`, `M web/src/app/i18n/en.json`, `M web/src/app/i18n/es.json`, `M web/src/app/i18n/et.json`, `M web/src/app/i18n/fr.json`, `M web/src/app/i18n/it.json`, `M web/src/app/i18n/ja.json`, `M web/src/app/i18n/pt.json`, `M web/src/app/i18n/ru.json`, `M web/src/app/i18n/sv.json`, `M web/src/app/i18n/uk.json`, `M web/src/app/i18n/zh.json`, `M web/src/app/offline/dirtyDocs.ts`, `M web/src/app/offline/retirementRecovery.ts`, `M web/src/app/offline/syncEngine.ts`, `M web/src/app/offline/ydocPersistence.ts`, `M web/src/editor/collab.ts`, `M web/src/editor/connection-badge.tsx`, `M web/src/editor/editor-chrome.css`, `?? shared/collabControl.pure.ts`, `?? web/src/app/collabAck.pure.ts`.

Client build stamp: `none` (reused).

Reproduce: `npm run gate:viewer-refusal -- --phase=server`

Exit codes: vitest 0. Cases: 18. Passed: 18. Failed: 0.

Browser cases keep a Playwright trace and screenshots under `artifacts/test-results/`; open one with `npx playwright show-trace <path>/trace.zip`. The server log is `artifacts/server.log`.

| Case | Phase | Title | Result | First failure |
|---|---|---|---|---|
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
| VF-40 | server | the server speaks the exact ADR bytes: [4,2,0,0], [4,2,1,0] and the canonical acceptance | PASS |  |
| VF-41 | server | malformed or invalid control frames from a client produce no acceptance and leave the server and other sockets working | PASS |  |
| VF-42 | server | server-only control frames sent by a client change no state, rank or confirmation authority | PASS |  |
| VF-46 | server | control frames hold only the opcode, id, reason or state vector: no user, title or text | PASS |  |
