// Which kernel cases have an HTTP form (CONTRACT.md). The generator drops
// candidates without one; the report counts closed cases without one.

import type { Value } from '../authz/encoding.ts';
import type { Facts, Obj } from './model.ts';

// A case that HTTP cannot express. The gate counts it and moves on.
export class NotExpressible extends Error {}

const SCIM_COMMANDS = new Set(['CreateGroup', 'RenameGroup', 'DeleteGroup', 'SetMembers', 'AddMember', 'RemoveMember', 'EnableUser', 'DisableUser', 'DeleteUser', 'ProvisionUser', 'ConvertUser']);

const SYNC_ONLY_COMMANDS = ['ProvisionUser', 'ConvertUser'];

const isRole = (n: Value) => typeof n === 'number' && n >= 1 && n <= 4;

// Why a kernel command attempt has no HTTP form, or undefined if it has one.
// The generator drops these candidates; closed cases with them are counted.
export function inexpressible(args: Value[], facts: Facts): string | undefined {
  const [, actor, cmd] = args as [Value, Obj, Obj];

  if (cmd.$ === 'FirstSignIn') {
    if (actor.$ !== 'SignIn') return 'a first sign-in by an actor other than the sign-in system';

    if (cmd.user === 0) return 'a first sign-in of user 0';
    const invitation = cmd.invitation as Obj;

    if (facts.flag('UserDeleted', cmd.user as number)) return 'a first sign-in of a deleted id, local or Entra (the server picks the id of a new account, and a removed user frees its email, so the same request makes a new user)';

    if (cmd.synced === true) {
      if (invitation.$ === 'Some') return 'an Entra first sign-in with an invitation';

      if (facts.known(cmd.user as number)) return 'an Entra sign-in of an existing user (a normal sign-in over HTTP)';

      return undefined;
    }

    if (invitation.$ === 'Some') {
      const inv = invitation.value as Obj;

      if (!facts.admin(inv.inviter as number)) return 'an invitation from someone who is not an active instance admin';

      if ((inv.grants as Obj[]).some((g) => !isRole(g.role))) return 'an invitation grant with a role outside 1-4';
    }

    return undefined;
  }

  if (actor.$ === 'SignIn') return 'a command by the sign-in system';

  if (SYNC_ONLY_COMMANDS.includes(cmd.$) && actor.$ !== 'Sync') return 'a person, agent or sign-in actor running a sync identity command (POST /scim/v2/Users takes only the SCIM token)';

  if (cmd.$ === 'ProvisionUser' && (typeof cmd.user !== 'number' || cmd.user <= 0 || facts.known(cmd.user) || facts.flag('UserDeleted', cmd.user))) {
    return 'a provisioning of a zero, known or deleted id (the server picks the id of a new user, so the request cannot name it)';
  }

  if (cmd.$ === 'ConvertUser') {
    const u = cmd.user as number;

    if (!facts.known(u)) return 'a conversion of an unknown or deleted user (a work email without a local account is a provisioning request, rule 99)';

    if (facts.synced(u)) return 'a conversion of a synced user (a work email that a synced user holds answers SCIM 409 uniqueness, a refusal of the SCIM layer, not a kernel decision)';
  }

  if (cmd.$ === 'EnableUser' && actor.$ === 'Sync' && facts.known(cmd.user as number) && !facts.flag('Active', cmd.user as number)) {
    return 'a sync enable of a user who was never active (the kernel makes it active; HTTP realizes it as an account that an admin disabled, and the sync cannot clear that, CONTRACT.md decision 5)';
  }

  if (cmd.$ === 'AdminBatch') {
    // Person, token and sync all reach POST /api/admin/access/batch (the sync only to be refused).
    const grants = (cmd.changes as Obj[]).filter((c) => c.$ === 'SpaceGrant');

    if (grants.some((c) => !isRole(c.role))) return 'a batch change that grants a role outside 1-4 (the wire has no name for it: none is a revoke, an unknown name fails the whole body)';

    return undefined;
  }

  if (actor.$ === 'Sync' && !SCIM_COMMANDS.has(cmd.$)) return 'a sync command that SCIM does not carry';

  if (cmd.$ === 'CreateGroup' && (actor.$ === 'Sync') !== (cmd.synced === true)) return actor.$ === 'Sync' ? 'a local group created by the sync' : 'a synced group created by a person or agent';

  if (cmd.$ === 'Grant' && !isRole(cmd.role)) return 'a grant role outside 1-4';

  if ((cmd.$ === 'CreateAgent' || cmd.$ === 'EditAgent') && !isRole(cmd.maximum)) return 'an agent maximum outside 1-4';

  return undefined;
}
