# Content route audit inventory

This is a source inventory. The independent gate must verify the behavior.
An admin-read entry is written only when `readAnswer` returns
`FoundByAdminRead`. A failed read writes no entry.

| Route | Verdict |
| --- | --- |
| `GET /api/pages/:id` | Records the page. |
| `GET /api/pages/:id/file` | Records the page. |
| `GET /api/pages/:id/properties` | Records the page. |
| `GET /api/pages/:id/meta` | Records the page when returning headings and block metadata. |
| `GET /api/pages/:id/comment-threads` | Records the page when returning comments and quoted page text. |
| `GET /api/notifications` | Omits comment notices when only admin read permits the page; it writes no admin-read entry. The socket sends refresh notices without comment text. |
| `GET /api/spaces/:space/changes` | Lists the person’s own history under granted read; it writes no admin-read entry. Deleted-page history keeps its existing behavior. |
| `GET /api/pages/:id/embed` | Records the embedded page. |
| `GET /api/pages/:id/history/:rev` | Records the page when the version exists. |
| `GET /api/pages/:id/history/:rev/file` | Records the page when the file version exists. |
| `GET /api/pages/:id/history` | Lists version metadata; it does not open a version. |
| `GET /api/tables/:pageId`, `/rows`, `/export` | Record the table page. |
| `GET /api/pages/:id/base`, `/base/source` | Record the base page. |
| `POST /api/spaces/:space/base/preview` | Evaluates supplied source and lists query results; it does not open a stored page body. |
| `GET /api/pages/:id/export.md`, `.pdf`, `.docx`, `.yaml` | Record each page included in the result. |
| `GET /api/pages/:id/print` | Records each included page for inline output. Ticket issuance writes nothing. |
| `GET /api/export/print/:ticket` | Consumes the ticket, rechecks all included pages and records admin-only reads. |
| `GET /api/admin/spaces/:space/export.zip` | Records the space and its included pages. |
| `GET /files/:space/*` | Records one space entry with the path for an admin-only file read. Share-link reads write nothing. |
| `WS /collab/:id` | Records the page on a successful authorization before upgrade. Refreshes write nothing. |
| `GET /api/public/spaces/:slug/pages/:id`, `/embed`, `/export.md`, `/export.pdf`, `/export.docx` | Use public policy; they write no admin-read entry. This includes the public site preview. |
| `GET /api/share/:token`, `/share/:token.md` | Use share-link policy; they write no admin-read entry. |
| `GET /api/nodes/:id` | Returns authorization metadata; it is not an open. |
| Tree, search, backlinks, graph, subtree, space file lists and counts | List metadata; they do not open content. |

The inventory does not establish runtime acceptance. The new audit entries,
print-ticket revocation, file-reference rules and batch behavior need the
independent access-matrix gate.
