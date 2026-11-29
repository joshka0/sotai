# ADR 0003: Admit file changes before the database commit

- Date: 2026-10-20
- Status: accepted
- Topic: effect-folio-auth

## Context

Git files hold content. PostgreSQL holds the derived index and authorization
log. A filesystem rename and a PostgreSQL commit cannot form one atomic write.
Imports, moves, copies, and restores must use the kernel's current authority.

## Options

1. Commit the database first and then write files.
2. Write files first and commit the database last.

## Choice

The operator chose option 2. The kernel accepts commands in the domain
transaction. File writes finish before PostgreSQL commits.

Git import and external Git moves are parked. The operator chose a later
migration of page content to PostgreSQL and S3 on branch `feat/content-store`.
That branch records its decision as ADR 0002. This branch does not implement
Git admission or a startup report for files without nodes.

Copies create fresh nodes under the destination. The operator chose inherited
destination access. Source grants, restrictions, and ownership are not copied.
A copy excludes source content that its caller cannot read.

On 2026-10-20, the operator chose retained restrictions and grants on restore.
A restore creates fresh nodes through current destination authority. It records
source restrictions and User, Group and Agent grants before deletion, then
re-applies them with kernel commands by the restoring admin in the registration
transaction. A rejected policy command fails the restore. It cannot commit an
open restored node. Earlier trash rows recover policy from the authoritative
delete-event prefix; if that policy is unavailable, restoration fails closed.
Deleted ids stay deleted. Historical readers control trash metadata only.
A restored space has a fresh slug and remains private. Publication and revoked
share links are not restored. Restriction-origin markers are not copied:
source grants are explicit new Grant commands, subject to current validity.

User deletion disables the retained user record and writes the kernel's
user tombstone. It does not physically delete the record.

## Consequences

A failed or interrupted file operation can leave orphan files. Read paths
require the indexed path to match its admitted node. The server does not
repair an orphan or reuse a deleted id.

A reader of the destination may read content copied there. The copy dialog
states this before the user copies content.
