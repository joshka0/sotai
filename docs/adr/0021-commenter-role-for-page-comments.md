# ADR 0021: Commenter role for page comments

Date: 2026-10-29. Status: accepted. Amends ADR 0017. Topic:
`effect-folio-page-comments`.

## Context

ADR 0017 lets only users with the edit right write comments. In a typical
deployment most readers are viewers, so they cannot give feedback on a page.

The authorization kernel already has a commenter role between viewer and
editor (`authz/INTENT.md` rule 15), and a `Comment` action that needs it
(`authz/kernel/views.bend`). The native code does not use it:

- `server/auth/session.ts` maps the kernel role to the UI roles viewer,
  editor and admin. It folds commenter into viewer.
- `server/comments/routes.ts` requires editor for every comment write.

ADR 0017 also anchors every thread to a text range, and offers the
**Comment** action only on an editable selection. A reader in Reading mode
has no way to start a thread.

## Options

- Rights: add a new kernel right, grant edit to readers, or use the existing
  kernel `Comment` action.
- What a commenter may do: post only; post, edit and delete own comments;
  also resolve threads.
- Entry: text selection only, or text selection plus a page-level thread.

## Choice

The comment routes ask the kernel the `Comment` question for the page. The
kernel, its laws and its proofs stay unchanged (`spec-frozen-3`,
`kernel-proven-2`).

A user who may comment on a page:

- starts a thread on a text selection, in Reading mode or in Edit mode;
- starts a page-level thread from the **Comments** panel;
- replies to any thread;
- edits and deletes their own comments.

Resolving and reopening a thread needs the edit right, because it closes the
discussion for everyone. A page administrator still deletes any comment.

A page-level thread has no anchor and no quote. It is never detached.

A token still needs the write scope for every comment write.

A deployment can grant the commenter role to the `everyone` group on its shared
spaces and keep sensitive spaces (for example `finance` and `security`) private.

## Consequences

- `CommentThreadsResponse` gains `canResolve`. `canComment` means the
  `Comment` action.
- `page_comment_threads.anchor_start`, `anchor_end` and `quote` become
  nullable, together or not at all (migration 062).
- The reply and mention notifications reach commenters, as they reach
  editors.
- The commenter role becomes useful in the share dialog, which already
  offers it.
- An operator grants `everyone` commenter on each shared space. An API token
  cannot grant.
