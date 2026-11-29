# 0043: Entra group memberships at first sign-in

Date: 2026-11-11. Status: accepted. Topic: `effect-folio-scim-provisioning`. Extends ADR 0028.

## Context

ADR 0028 syncs the users and groups assigned to the wiki's enterprise app from Microsoft Graph, one run every 15
minutes. A synced group can hold space roles. A person whose first Microsoft sign-in comes before a run that
includes them gets an account bound to their Entra object id, but no synced-group membership, so none of the space
roles of their groups until the next run. On an instance where groups hold the space roles, that first visit shows
an almost empty wiki.

## Options

1. Group claims in the ID token. Rejected in ADR 0028: a large group list does not fit in the token.
2. Start a full run at each first sign-in. Rejected: a run reads the whole scope, takes the run lock and can be
   held by the safety stop; a sign-in must not wait for it.
3. Read the signed-in person's group memberships from Graph after the sign-in commits, and add them to the synced
   groups. Chosen.

## Choice

Coordinator decisions (operator away), 2026-11-11.

- **When.** After the authorization transaction that created a person's account from a plain first Microsoft
  sign-in commits: one the kernel marks as a synced user (no invitation). Not on a later sign-in. An invited
  person's first Microsoft sign-in and a Microsoft link to an existing account create no synced user, and the
  kernel refuses a `Sync` `AddMember` for a user that is not synced, so those accounts skip the step (no Graph read)
  and wait for the run's convert and `setMembers`. (The coordinator first chose to include links; that choice was
  replaced on 2026-11-11 because of this kernel rule.) Only
  when Entra is configured and the sync schedule is on (`ENTRA_SYNC_INTERVAL_MINUTES` > 0): without runs, nothing
  would remove a membership that goes stale.
- **Read.** `GET /users/{oid}/transitiveMemberOf/microsoft.graph.group?$select=id` (members of nested groups are
  members of the assigned group, as in ADR 0028), with one 3-second budget and no retry, outside every transaction
  and lock, as the sign-in email proof does.
- **Write.** Only adds: for each id that is the key of a live synced group and does not yet have the person as a
  member, one authorization transaction applies `AddMember` as kernel actor `Sync`. Audit
  `{actor: 'sync', via: 'signin'}`, ids only. The sign-in never creates, renames or deletes a group and never
  removes a member: the run keeps those.
- **Fence.** The step reads the run generation (ADR 0028) before it reads Graph. Each write checks, inside its
  transaction, that the generation is unchanged. A run that started after the sign-in's Graph read has a newer view,
  so the step stops and writes nothing more.
- **Failure.** A Graph error, timeout, malformed answer, kernel refusal or database error stops the step. The
  sign-in response is unchanged. The next run heals the memberships. The step logs one line with counts.

## Consequences

- A run still owns every membership. A run that started before the sign-in's Graph read and applies afterwards can
  remove a membership the sign-in added; the next run adds it again (a delay, never a stale grant).
- The verify-entra-sync TLA+ model gains synced groups, membership commands of a run, and the sign-in step, with a
  property that no sign-in write applies after a newer run started and a mutant without the fence.
- `Via` in `server/authorization/syncCommon.ts` gains `signin`.
- The same server change lands on `main` and the legacy React build.
- An independent gate on the fake Graph (`gate:entra`) owns the acceptance tests (failure list C1-C14).
