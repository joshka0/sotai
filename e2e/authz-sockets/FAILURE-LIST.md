# Socket and share-link failure list

This list states what must fail for the live-session and share-link gate
(`npm run gate:authz-sockets`). Each item names the rules of
`authz/INTENT.md` that it comes from. The list was written before the tests.

Terms:

- **Collab socket**: a WebSocket upgrade to `/collab/<page id>`.
- **Share socket**: a collab socket with `?share=<token>` and no cookie.
- **Refused**: the upgrade does not answer 101.
- **Closed**: the server closes an open socket within 3.5 seconds.
- **Persisted**: the text is in the page's `page_content` row, and a
  manager's `GET /api/pages/:id` shows it.
- **Debounce wait**: the server commits a live document to Postgres
  `WRITE_DEBOUNCE_MS` (`server/collab.ts`) after the last change. A negative
  persistence check waits at least two debounce periods after the refused
  write, and also waits until a later accepted write from an editor is
  persisted. The accepted write is the positive control: it proves that the
  same setup persists an allowed write, so the negative check can fail.

## Collaboration socket (signed-in users)

| Id | Failure the gate must catch | Rules |
|---|---|---|
| S1 | A signed-in active user with no grant on a private space opens a collab socket on a page in it. Control: the space manager opens the same page. | 18, 40 |
| S2 | A viewer sends a Yjs update and the server persists it. Control: an editor's update in the same room is persisted. | 14, 16 |
| S3 | The manager revokes the user's grant and the open socket stays open, or a new upgrade succeeds. Control: an unrelated grant change before the revoke leaves the socket open. | 42, 43 |
| S4 | An instance admin disables the user and the open socket stays open, or a new upgrade succeeds. | 3, 43 |
| S5 | The manager restricts the page (the user's grant is on the space) and the open socket stays open, or a new upgrade succeeds. | 20, 43 |
| S6 | The user reads only through group membership. The group manager removes the user from the group and the open socket stays open, or a new upgrade succeeds. | 4, 18, 43 |
| S7 | The manager downgrades the user from editor to viewer while the socket is open, and a write sent after the downgrade is persisted. Control: a write sent before the downgrade is persisted. | 13, 43 |

## Share socket

| Id | Failure the gate must catch | Rules |
|---|---|---|
| L1 | A view link's socket sends a Yjs update and the server persists it. Control: an editor's update in the same room is persisted, and the link socket receives the page text. | 36, 39 |
| L2 | A link for page A opens a share socket on sibling page B. Control: the link opens page A. | 36, 40 |
| L3 | A link for folder `plan` opens a page in sibling folder `plan-b` (a name with the same prefix). Control: the link opens a page in `plan`. | 11, 36 |
| L4 | A link for page `plan` opens a child of sibling page `plan-b`. Control: the link opens a child of `plan`. | 36, 51 |
| L5 | A link for folder `plan` opens a restricted page below `plan`. | 20, 36 |
| L6 | The link creator revokes the link and the open share socket stays open, or a new upgrade with the token succeeds. | 38, 43, 75 |
| L7 | A link with an expiry: the open share socket stays open after the expiry, or a new upgrade with the token succeeds after it. Control: the socket opens before the expiry. | 37, 50, 58, 75 |
| L8 | The link creator loses editor on the linked resource and the open share socket stays open, or a new upgrade succeeds. | 38, 43 |
| L9 | A collab socket with no token and no cookie opens an unpublished page. | 10, 35 |

## Share links created or revoked by agents and by people

An agent is a personal access token from `POST /api/agents` with a ceiling.

| Id | Failure the gate must catch | Rules |
|---|---|---|
| A1 | An agent with a `viewer` ceiling, owned by an editor, creates a share link on `POST /api/nodes/:id/share-links`, or the refusal creates a link. Control: an agent with an `editor` ceiling of the same user creates one. | 16, 32, 47 |
| A2 | A link created by an agent does not record the owning user as its creator. | 49 |
| A3 | An agent of an editor (not the creator and not a manager) revokes a link that another user created, or the refusal stops the link. | 45, 61 |
| A4 | An agent of a space manager revokes a link that another user created. The agent's role is at most editor, so it is not a manager. | 33, 45, 47 |
| A5 | A share-link create by an editor's session with an unknown body field (`{"mode": "edit"}`, or `{"note": "x"}`) answers other than 400, or creates a link. The body is strict (contract decision 12). | 39, contract decision 12 |
| A6 | An agent with an `editor` ceiling, owned by the link's creator (an editor), cannot revoke that link; or an agent with a `viewer` ceiling of the same owner revokes it, or its refusal stops the link. | 45, 47, 49, contract decision 13 |

## Trash restore keeps the page's policy

Added 2026-10-20 by operator decision (via the coordinator): a restore keeps
the page's restriction and its grants. Setup: a space manager restricts a
page, grants `viewer` on it to user G and `editor` on it to user E, and
deletes it (`DELETE /api/nodes/:id`). Member M is a space viewer with no
grant on the page. E is also a space editor.

| Id | Failure the gate must catch | Rules |
|---|---|---|
| T1 | The manager restores the page (`POST /api/trash/:id/restore`) and M can read the restored page (`GET /api/nodes/:id` or `GET /api/pages/:id` answers other than 404). Control: the restore succeeds and the manager reads the restored page. | 20, 40, operator decision |
| T2 | After the manager's restore, G cannot read the restored page or has a role other than `viewer`, or E has a role other than `editor`. | 12, 44, operator decision |
| T3 | X restores the page. X is a second instance admin with `editor` on the space and on the page, and is not a manager. The trash lets instance admins restore, but re-applying the restriction needs a manager (rule 25), so the kernel rejects it. The restore answers 2xx, or the trash item disappears, or M or X can then read a page with the restored title. (Corrected after the first run: a plain editor such as E cannot see trash items at all, so a refusal for E never reaches the policy step.) | 25, 27, 42, operator decision |

## Outside this list

- The notification socket `/events` on sign-out and disable: the sign-in gate
  covers it (`e2e/auth`, item 32).
- A share link presented by a signed-in subject that keeps its own access
  after the link ends (rule 75): not checked.
