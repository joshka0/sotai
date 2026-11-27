# Folder creator and content audit

Rules 137 to 140. ADR 0047 records the policy; revision 16 holds the definitions. Not frozen and not proved.

## The creator record

`CreateFolder` by a person writes `FolderCreator(folder, person)`. A token, the sync and a sign-in write none: a
token's owner is not the creator. The record stays through moves, grants, restricts and unrestricts, and while
the person is disabled, enabled or converted. It goes with the folder when the folder or anything above it is
deleted, and it goes when the person is deleted. Replay is one function over the log, so a folder made before
this revision has a creator too.

Nothing reads the record except the `Restrict` decision. `creator_gives_no_access` says so for current access:
take every creator record out of a reachable snapshot, and `can` (so `check`), the granted role and the admin
read are the same. It does not speak about `apply`, which must differ, or about audits.

Deleting a person: the unchanged law `deleted_user_has_no_authority_records` now counts a creator record that
names the deleted person as stale, through its predicate `stale_user_fact`; every other creator record stays.

`folder_creator_exact` reads the creator from the log instead: walk the events; the folder's own `CreateFolder`
sets the creator to the acting person, or to none for another actor; deleting that person, or deleting the
folder or an ancestor, clears it; no other event changes it. The recorded value equals that, for every folder
id, in every reachable state.

## Restrict

A person's `Restrict` is valid on a live folder or page, as before. It is permitted when the person manages the
resource, as before, or when all of this holds:

- the resource is a folder;
- the person is its recorded creator;
- it is not restricted;
- it has no live folder or page directly below it, visible or not;
- the person can Create in the folder's current parent.

Replay is unchanged: the folder becomes restricted and the person gets the manager grant of rule 22, with its
origin recorded for rule 60. `restrictor_keeps_manager` keeps its text and now also covers the creator.

`policy_needs_manager` is the other side. For a person without Manage: Unrestrict, Publish and Unpublish fail,
and Restrict fails unless the clause holds. The clause in the law is `Creator.may_restrict`, written apart from
the kernel's `creator_restricts`: it takes the creator from the log and has its own child scan.

`creator_restricts_empty_folder` is progress: a kernel that never lets a creator restrict fails it.

A creator who is not a manager cannot repeat a restrict on a restricted folder. Rule 63 lets an authorized
person repeat; it gives no authority.

## Audit

`space_entry` decides, on the snapshot before an event, whether the event enters the audit of a space. A Grant
or Revoke entered only for a token or an instance admin. Now a Grant, Revoke, Restrict or Unrestrict by any
person enters when its resource is a folder or page beneath the space. The entry is the actor and the command;
one event gives one entry. A person's Grant on the space itself is as before: recorded for an admin only.
Publish and Unpublish are not recorded.

Readers are unchanged: Audit on the space needs manager of the space, and an instance admin reads the audit of a
deleted space. A manager of a folder gets nothing: every condition needs the audited node to be a space.

`space_audit_contents_are_exact` keeps its text; its independent projection `required_entry` takes the same
change. `person_access_change_is_audited` is progress: after such an accepted change, the space's events are the
new entry followed by the events before.

The audit is a view of the log. Changes made before this revision appear in it.

## Closed cases

`laws/folder-creator-cases.bend`, on the world of the progress cases (admin 1 and manager 2 manage space 1,
user 3 edits it, user 4 has no role):

| Case | Checks |
|---|---|
| `creator_restricts_case` | Editor 3 restricts the empty folder they made, becomes its manager, shares it with user 4 who has no role in the space; a reader of the space loses the folder; manager 2 keeps it. |
| `other_creator_and_page_case` | 3 cannot restrict a folder that 2 made, nor a page that 3 made; 2 can restrict their own. |
| `child_case` | A page inside blocks 3 and not manager 2; after the page is deleted 3 can; a restricted child that 3 cannot read blocks too. |
| `lost_create_case` | Lowered to viewer of the space, 3 keeps the record and is refused. |
| `repeat_case` | On a folder that 2 restricted and that 3 edits, 3's restrict is refused and 2's repeat is accepted. |
| `unrestrict_case` | 3 unrestricts: the manager grant goes, editor access returns, the record stays, and 3 can restrict again. |
| `lifetime_case` | The record is gone after the person or the folder is deleted; a token's folder has none; disable and enable keep it; recorded equals log-read in each state. |
| `move_case` | After 3 moves the folder into folder 2 the record stays and 3 can restrict. With folder 2 restricted and 3 only its viewer, 3 is refused. With editor in folder 2 and only viewer of the space, 3 can restrict. |
| `deletion_law_case` | Admin 1 deletes user 3: the record of 3 goes, the record of 2 stays, and the conclusion of `deleted_user_has_no_authority_records` holds for both facts. |
| `audit_case` | The restrict and the grant each add one entry for manager 2; 2's grant on the space adds none; folder manager 3 reads no entries, for the space or the folder. |
| `no_access_case` | With records erased, sample checks are unchanged. |
