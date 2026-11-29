# ADR 0022: Admin read audit and comment notices

Date: 2026-10-29. Status: accepted. Topic: `effect-folio-authz-kernel`.
Applies authorization kernel revision 15 (`kernel-proven-4`, rules 105-119)
in the application. Intent: `authz/INTENT.md` rules 120-122.

## Context

Revision 15 lets an instance admin read every resource. The kernel answers
`FoundByAdminRead` when only that rule allows a read, and the application
must write an audit entry for each such open (rules 107, 112, 114). The
kernel does not say which routes are opens, how to audit files that are not
kernel resources, or who gets comment notices now that admins read every
page.

## Options

- Opens: only the page route and live sessions; or every route that returns
  page or comment text.
- Files: no entry; one entry per using page; one entry per file on its space.
- Notices: notify admins and audit the feed; or notify by grant only.

## Choice

- Every route that returns page text or comment text to a person is an open
  (rule 120). `e2e/access-matrix/ROUTES.md` lists each route and its verdict.
- A file read that only admin read allows writes one entry on the file's
  space with the file path, with no deduplication (rule 121).
- A print ticket keeps the requesting person and the included resource ids.
  Redemption rechecks read access, refuses the whole print if any page is no
  longer readable, and writes the entries. Issuance writes nothing.
- Comment notices go only to people who read the page through a grant,
  publication or share link (rule 122). The feed applies the same check.

## Consequences

- An admin who opens a page with images writes one page entry plus one entry
  per image.
- An admin is never notified about a page they read only as an admin.
- A new route that returns page or comment text must call `read_answer` and
  audit; `ROUTES.md` and the access-matrix gate list the current routes.
