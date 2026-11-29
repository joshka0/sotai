# ADR 0017: Page comment threads

Status: Accepted for comments layer 1, 2026-10-28.
Topic: [[effect-folio-page-comments]]

## Context

Folio has no discussion on pages. `%%comments%%` are hidden Markdown text,
not threads. Pages are Markdown in Postgres with a stored Yjs state per page.
Git sync, Source mode and server rewrites can replace the whole page text.

## Options

- Anchor: a text range (Yjs relative positions and the quoted text), page
  level only, or an anchor marker inside the Markdown.
- Writers: users with the edit right, or a new comment right for viewers.

## Choice

A thread anchors to a text range of a document page. The thread stores the
Yjs relative positions of the range start and end, and the quoted text. No
marker goes into the Markdown, so exports and Git sync do not change.

When the range no longer resolves, or resolves to empty text, the thread is
detached. A detached thread stays on the page and shows its quoted text.

A user with the edit right on the page creates threads, replies, resolves
and reopens threads. A user with the read right reads them. No new right
enters the authorization kernel. An author edits and deletes only their own
comments. A page administrator can delete any comment.

A reply notifies the earlier participants of the thread. An `@` mention
notifies the mentioned user only if that user can read the page. Nobody is
notified about their own action.

Comments follow their page: page trash hides them, restore shows them, and
permanent page deletion deletes them. User removal keeps a removed user's
comments and shows the author as a removed user.

## Consequences

The `notifications.kind` check gets the kinds `comment_reply` and
`comment_mention`, with a nullable comment reference. The user-removal gate
lists the new author columns as retained.

Layer 1 does not push comment changes live to other open clients. A client
reads comments again on page open, on window focus, after its own action and
on a comment notification. Live push, comments on boards, tables and files,
and assistant or MCP comment tools are future work.

## Amendment 1, 2026-10-28: rules the first text did not state

Added after a review of the layer 1 code. The choices above are unchanged.

- A reply to a resolved thread is refused with 409. The user reopens the thread first.
- An author who deletes their own comment leaves a tombstone: the text is erased and the
  other authors' replies stay. A thread with no live comment left is deleted. Only a
  page administrator who deletes another author's first comment deletes the whole
  thread. That deletion is written to the audit log.
- A reply notifies every earlier author of the thread, also an author who deleted
  their comment.
- The server writes the notification rows in the same transaction as the comment. If a
  row cannot be written, the comment is not stored. After the commit the server sends
  only a content-free `refresh` over the `/events` socket. The client reads the feed
  over HTTP. The feed applies the page right at read time and drops notices of deleted
  comments and trashed pages. A notice never leaves the server before that check.
- A thread references the page content row by a foreign key. Every comment write locks
  that row while the page is live. Restoring a page from trash moves its threads to the
  new page id; purging it deletes them.
