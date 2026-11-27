# Page comments: failure list

This list is the test contract for ADR 0017. Each item names one way the
feature can fail. An independent author turns each item into a test.

## Authority

- F01 A viewer creates a thread, replies, resolves or reopens.
- F02 A user who cannot read a restricted page reads its comments through
  the comment API, a notification or search.
- F03 A user edits or deletes another user's comment without being a page
  administrator.
- F04 A page administrator cannot delete another user's comment.
- F05 An API token without write scope creates or changes a comment.
- F06 A comment request for a page in another space succeeds through a
  mismatched space and page id.

## Anchors

- F07 A thread on a text range points to the wrong text after other users
  insert or delete text before the range.
- F08 A thread loses its anchor after a server restart, although the text
  still exists.
- F09 A thread disappears, or shows at a wrong range, after its text is
  deleted, or after Source mode or Git sync replaces the page text. Expected:
  it is detached and shows its quoted text.
- F10 An anchor or a marker appears in the page Markdown, an export, the Git
  sync output or the public site.

## Threads

- F11 A reply to a resolved thread, or a resolve of a deleted thread, leaves
  the thread in an inconsistent state.
- F12 Deleting the first comment of a thread leaves orphan replies that no
  user can see or delete.
- F13 An empty or whitespace-only comment is stored.
- F14 A comment body above the size limit is stored or truncated without an
  error.
- F15 A comment body renders HTML or script from its Markdown.

## Notifications

- F16 A reply does not notify an earlier participant of the thread.
- F17 A user is notified about their own comment or reply.
- F18 An `@` mention notifies a user who cannot read the page.
- F19 A notification of a deleted comment opens an error page or exposes
  the deleted text.

## Lifecycle

- F20 Comments of a trashed page stay readable through the comment API.
- F21 Restoring a page from trash loses its comments.
- F22 Permanent page deletion leaves comment rows.
- F23 User removal deletes a removed user's comments, fails on the comment
  foreign key, or still shows the removed user's name.

## Client

- F24 The page does not show a new comment of another user after window
  focus or reopen.
- F25 Two quick replies from one user create a duplicate or lose one.

## Commenter role and page-level threads (ADR 0021)

The kernel `Comment` action decides who may comment. Write each test against
the kernel role, not against the UI role name.

### Authority

- F26 A user with the commenter role on a page cannot create a thread,
  reply, or edit or delete their own comment.
- F27 A user with the commenter role resolves or reopens a thread.
- F28 A user with only the viewer role on a page creates a thread or
  replies. Expected: 403, and no row is stored.
- F29 A commenter role granted on a space does not reach its pages, or
  reaches a restricted folder or page below it that has no grant of its
  own.
- F30 A commenter role granted to the `everyone` group does not let an
  active user comment, or lets a disabled or removed user comment.
- F31 A commenter edits or deletes another user's comment.
- F32 `canComment` or `canResolve` in the thread list disagrees with what
  the write routes then allow, for a viewer, a commenter, an editor and a
  page administrator.
- F33 An API token without write scope, held by a commenter, creates or
  changes a comment.
- F34 An agent token whose ceiling is viewer, held by a commenter or an
  editor, creates a comment.
- F35 A share-link visitor or a public-site visitor creates a comment.
- F36 After a manager lowers a user from commenter to viewer, the next
  comment write of that user succeeds.

### Page-level threads

- F37 A page-level thread is stored with only one of anchor start, anchor
  end and quote, or with a quote but no anchor.
- F38 A page-level thread shows as detached, or moves onto text in the page.
- F39 A page-level thread is lost or changes after the page text is
  replaced by Source mode or Git sync.
- F40 A request that sends an anchor without a quote, or a quote without an
  anchor, is stored instead of refused with 400.
- F41 A page-level thread does not follow its page through trash, restore,
  permanent deletion and user removal (F20 to F23).
- F42 A reply or a mention on a page-level thread does not notify like a
  reply on an anchored thread.

### Client

- F43 In Reading mode, a user who may comment selects text and gets no
  **Comment** action.
- F44 In Reading mode, a viewer gets a **Comment** action.
- F45 The **Comment** action in Reading mode makes a thread whose anchor
  points to other text than the selection, or to text in a heading, table
  or embed that the user did not select.
- F46 The **New comment** button of the panel is missing for a user who
  may comment, or shown to a viewer.
- F47 A commenter sees **Resolve** or **Reopen** controls.
- F48 Selecting text in Reading mode to copy it opens a draft, or a
  **Comment** action blocks copying.

## Fixes after the manual UI test (2026-10-29)

- F49 A reply refused because the thread was resolved meanwhile shows only a
  generic conflict text, or the thread still offers Reply.
- F50 A comment notice opens the page without the comments panel at its
  thread, or leaves the bell open.
- F51 Escape does not cancel the editing of a comment.
