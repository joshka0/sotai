# 0012: User removal

Date: 2026-10-26. Status: accepted. Topic: `effect-folio-user-lifecycle`.

## Context

An admin can disable a user (`users.disabled`, which also ends all sessions), and SCIM `PATCH /scim/v2/Users/:id` with `active` does the same. Nothing removes a user's personal data, which a privacy erasure request needs. Many tables reference `users(id)`; several cascade on delete (`page_change_history`, `page_access`, `space_members`, `sessions`, `accounts`, and others), so a hard `DELETE FROM users` would also delete page history and access rows that belong to the team.

## Options

1. Hard delete the user row. Rejected: cascades delete team history and access rules.
2. Tombstone: keep the user row as an anonymous "Former member", delete the personal data around it. Chosen.
3. Disable only. Rejected: it keeps personal data.

## Choice

The operator chose on 2026-10-26 to add user removal; disabling stays the default when someone leaves.

- An admin action **Remove user**, and SCIM `DELETE /scim/v2/Users/:id`, run the same removal.
- `DELETE /api/users/:id` accepts a session cookie. It refuses every bearer credential with 403 before the kernel. A malformed user id returns 400; a well-formed unknown UUID returns 404. The operator resolved these transport statuses on 2026-10-26.
- Self-removal requires `confirmSelfRemoval: true`; otherwise it returns 409. Removing the last enabled admin also returns 409.
- Removal keeps the `users` row and its `id`, so history, audit and authorship rows keep their reference. It sets: name "Former member", email `removed-<id>@invalid`, `username`, `image`, `password_hash`, `google_sub`, `lang` to null, `disabled` true, `is_admin` false.
- It deletes the user's sessions, linked sign-in accounts, OAuth tokens, consents and clients, credentials (Git, Confluence), personal assistant settings and conversations, notifications, stars, saved searches, share links they created, invites they created, space memberships and page access grants.
- Page ownership (`page_access.owner_id`) and created spaces stay; an admin reassigns them later.
- Content that users wrote (page text, mentions of the name inside pages) is team content and stays.
- Removal is final and audited (actor, time, target id; no personal data in the audit row).

## Consequences

- Every place that shows a user's name (history, versions, comments, presence, admin lists, API, MCP) shows "Former member" for a removed user.
- A removed user cannot sign in again with the same identity; a new sign-in creates a new user.
- Later (not started): reassigning page ownership in bulk.
