# 0028: Entra sync pulls from Microsoft Graph

Date: 2026-11-01. Status: accepted. Topic: `sotai-scim-provisioning`.

## Context

Sotai has a SCIM 2.0 endpoint (`/scim/v2`) for the Entra provisioning service. It cannot go live on an internal-only deployment: the Entra provisioning service runs in Microsoft's cloud and cannot reach a cluster whose only load balancer is internal. Without a sync, a leaver keeps a Sotai account, and team groups cannot get space roles.

## Options

1. Publish the SCIM endpoint on the internet. Rejected: it exposes the kernel's `Sync` actor to the internet for one feature.
2. Read group claims from the sign-in token. Rejected: it acts only at sign-in, so it never disables a leaver who does not sign in, and a large group list does not fit in the token.
3. Sotai pulls from Microsoft Graph. Chosen.

## Choice

The operator chose Graph pull on 2026-11-01.

- **Scope.** The users and groups assigned to Sotai's enterprise app (the service principal of `ENTRA_CLIENT_ID`), directly or through a group. IT turns on **Assignment required** for the app. An assigned group becomes a synced group. Nested groups are not synced groups: their users are members of the assigned group.
- **Reconciler, not deltas.** Each run reads the full scope and compares it with the synced users and groups in the kernel. A missed run heals itself.
- **A group that comes back is a new group.** The kernel never reuses the id of a deleted group. When Entra assigns again an id that was a synced group, the run creates a new kernel group bound to that id and moves the old binding to the id kind `group-retired`, keyed by its kernel id with the old key in its metadata. No external or local group key lives in that kind, so no accepted key can collide with a retired binding, and deleting and recreating one key any number of times keeps every history. The old group stays deleted with its history, and its space roles do not return. SCIM `POST /Groups` with that `externalId` does the same. Operator decision, 2026-11-01.
- **Same kernel.** A run applies the existing `Sync` commands (`ProvisionUser`, `ConvertUser`, `EnableUser`, `DisableUser`, `DeleteUser`, `CreateGroup`, `RenameGroup`, `SetMembers`, `DeleteGroup`). The kernel and its Bend model do not change. The SCIM routes and the reconciler call one transport-free module (`server/authorization/syncUsers.ts`, `syncGroups.ts`). Audit rows carry `{actor: 'sync', via: 'scim' | 'graph'}`.
- **Credentials.** A client-credentials token from the existing app registration and `ENTRA_CLIENT_SECRET`. No new secret.
- **Schedule and manual run.** One run every 15 minutes (`ENTRA_SYNC_INTERVAL_MINUTES`, `0` turns it off). **Sync now** in the admin People tab runs it at once. One run at a time, across all pods, under a PostgreSQL advisory lock. That lock belongs to one connection and PostgreSQL frees it if the connection dies, so a fence backs it: a run adds one to a run generation under the authorization lock when it starts, and every item it applies checks inside its own authorization transaction that the generation is still its own. An overtaken run ends as `failed` (`superseded`). The last 20 runs are in `entra_sync_runs`.
- **Safety stop.** A run that would disable or remove more users than the larger of 10 and 10 % of the synced users applies nothing and ends as `held`. A run with no assignments on an instance with synced users is always held. An instance admin confirms with **Apply held changes**. The screen sends the digest of the plan it shows (a hash of the complete commands: kinds, targets, profile values, group names and sorted members). The run reads Graph again and applies only a fresh plan with exactly that digest; otherwise it applies nothing and holds again with the new plan and digest, even when the new plan is small enough to need no hold.
- **A refusal never aborts a run.** The kernel's refusal of one item (for example, converting an admin) skips that item and goes into the run result. So does every assigned group member that does not end up in the group, with its object id and a reason: `disabled_in_entra` (a disabled user with no wiki account is not provisioned), `no_work_email`, the refusal of its own conversion, or `member_not_synced`. A second run with nothing new reports the same members and writes nothing.
- **A removal waits for the user's assistant work to stop.** Removing a user cancels that user's assistant runs after the removal commits, and removal waits until they settle (10 seconds at most), as for a person's removal. The Graph run keeps its generation check and the deletion writes in one authorization transaction and awaits that cleanup after the commit. If the shutdown fails, the run ends as `failed`, not as a refusal: the removal is already committed and counted, a refusal would hide a fault of this process from the admin, and the user is not in the next plan to retry.
- **A linked Microsoft account stays local.** An object id bound to a password account through a Microsoft link (not a synced user) gets no join and no group membership: the run writes each synced group without it and reports the oid once per run with the reason `linked_local_account`. The person keeps their password, Microsoft sign-in and personal grants, and gets no group roles. Converting them would delete the password and end their sessions (rules 96, 100, 101), and a kernel change to let Sync add an unsynced member was rejected. Coordinator decision with the operator away, 2026-11-12.
- **First sign-in.** Sign-in and a run both write under the authorization lock (ADR 0019). A run reads again under that lock whether an account is bound to the object id, and reuses it.

## Consequences

- IT must grant admin consent for the application permissions `User.Read.All`, `GroupMember.Read.All` and `Application.Read.All` on the app registration, and turn on **Assignment required** on the enterprise app. Without consent every run fails and changes nothing.
- A synced user has two independent disable causes in the kernel: the Sync cause and the local cause. A run sets and clears only the Sync cause. A user that an admin disabled in Sotai stays disabled until an admin enables them, even when Entra says the user is assigned and enabled. When the user leaves the scope or Entra disables the account, the run sets the Sync cause too, so a later admin enable does not turn the user on while Entra still excludes them. Operator decision, 2026-11-01.
- Layer 1 keeps SCIM over HTTP. Layer 2 moves the authz-http, onboarding, access-matrix and page-comments gates from SCIM requests to a fake Graph plus **Sync now**. Layer 3 (planned, not started) deletes SCIM over HTTP, its gate and the filter parser, and updates ADR 0012 and the intent rules 95 to 104 for the new transport.
