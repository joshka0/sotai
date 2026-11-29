# Live-session and share-link gate

Run: 2026-10-22T17:20:44.378Z. Source under test: `911e525c1995090afbe92d8318eeb2217db355af`.

Command: `npm run gate:authz-sockets`

Exit code: 0. Cases: 25. Passed: 25. Failed: 0.

Server start: 7.3 s. Ports: server 4990, PostgreSQL 5590, Redis 6490.

| Item | Case | Result | First failure |
|---|---|---|---|
| A1 | an agent with a viewer ceiling cannot create a share link | PASS |  |
| A2 | a link created by an agent belongs to the owning user | PASS |  |
| A3 | an agent of another editor cannot revoke a link | PASS |  |
| A4 | an agent of a space manager cannot revoke another user's link | PASS |  |
| A5 | a share-link create with an unknown body field answers 400 (contract decision 12) | PASS |  |
| A6 | an agent may revoke its owner's link within its ceiling (contract decision 13) | PASS |  |
| L1 | a view link cannot write; an editor in the same room can | PASS |  |
| L2 | a link for page A cannot open sibling page B | PASS |  |
| L3 | a link for folder plan cannot open a page in folder plan-b | PASS |  |
| L4 | a link for page plan cannot open a child of page plan-b | PASS |  |
| L5 | a link for a folder cannot open a restricted page below it | PASS |  |
| L6 | a revoked link closes the open socket and refuses a new one | PASS |  |
| L7 | an expired link closes the open socket and refuses a new one | PASS |  |
| L8 | a link stops when its creator loses editor | PASS |  |
| L9 | no token and no cookie is refused on an unpublished page | PASS |  |
| S1 | a signed-in user with no grant on a private space is refused | PASS |  |
| S2 | a viewer cannot write; an editor in the same room can | PASS |  |
| S3 | revoking the grant closes the open socket and refuses a new one | PASS |  |
| S4 | disabling the user closes the open socket and refuses a new one | PASS |  |
| S5 | restricting the page closes the open socket of a space-level reader | PASS |  |
| S6 | removing the only group that gives read closes the open socket | PASS |  |
| S7 | a downgrade from editor to viewer stops writes on the open socket | PASS |  |
| T1 | a restored page stays restricted: a space member without a grant cannot read it | PASS |  |
| T2 | a restored page keeps its grants | PASS |  |
| T3 | a restore whose policy the kernel rejects fails and exposes nothing | PASS |  |
