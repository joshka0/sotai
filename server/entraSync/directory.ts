/**
 * The desired state of the sync: the users and groups assigned to the wiki
 * Wiki enterprise app (the service principal of ENTRA_CLIENT_ID), directly or
 * through a group.
 *
 *  - A user assignment puts that user in scope.
 *  - A group assignment makes the group a synced group and puts its transitive
 *    user members in scope. A nested group is not a synced group: its users
 *    are members of the assigned group.
 */
import { z } from 'zod';
import { GraphError, type GraphClient } from './graphClient.js';

const USER_FIELDS = 'id,displayName,mail,userPrincipalName,accountEnabled';

const OBJECT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const servicePrincipal = z.object({ id: z.string().min(1) });

const assignment = z.object({ principalId: z.string().min(1), principalType: z.string(), principalDisplayName: z.string().nullish() });

const graphUser = z.object({
  id: z.string().min(1),
  displayName: z.string().nullish(),
  mail: z.string().nullish(),
  userPrincipalName: z.string().nullish(),
  accountEnabled: z.boolean(),
});

/** A user in scope. `email` is `mail`, or the user principal name only when `mail` is empty; lower case. */
export interface DirectoryUser { oid: string; name: string; email: string; accountEnabled: boolean }

export interface DirectoryGroup { id: string; name: string; /** Object ids of the users in scope that belong to it. */ members: Set<string> }

export interface Directory {
  users: Map<string, DirectoryUser>;
  groups: Map<string, DirectoryGroup>;
  /** How many assignments Graph reported; 0 is an empty scope. */
  assignments: number;
}

function toUser(raw: z.infer<typeof graphUser>): DirectoryUser {
  const email = (raw.mail?.trim() || raw.userPrincipalName?.trim() || '').toLowerCase();

  return { oid: raw.id.toLowerCase(), name: raw.displayName?.trim() || email, email, accountEnabled: raw.accountEnabled };
}

export async function readDirectory(graph: GraphClient, clientId: string): Promise<Directory> {
  const app = await graph.find(`/servicePrincipals(appId='${encodeURIComponent(clientId)}')?$select=id`, servicePrincipal);

  if (!app) throw new GraphError(`Graph has no service principal for ENTRA_CLIENT_ID. Check that the wiki's enterprise app exists in the tenant.`);
  const assigned = await graph.list(`/servicePrincipals/${encodeURIComponent(app.id)}/appRoleAssignedTo`, assignment);
  const directory: Directory = { users: new Map(), groups: new Map(), assignments: assigned.length };

  for (const a of assigned) {
    if (a.principalType === 'User') {
      const user = await graph.find(`/users/${encodeURIComponent(a.principalId)}?$select=${USER_FIELDS}`, graphUser);

      // An assigned user that Graph no longer knows is not in scope.
      if (user) directory.users.set(user.id.toLowerCase(), toUser(user));
    } else if (a.principalType === 'Group') {
      const id = a.principalId.toLowerCase();
      // The OData cast needs `$count=true` and `ConsistencyLevel: eventual` (Graph answers 400 Request_UnsupportedQuery without them).
      const members = await graph.list(`/groups/${encodeURIComponent(a.principalId)}/transitiveMembers/microsoft.graph.user?$count=true&$select=${USER_FIELDS}&$top=999`, graphUser, { advanced: true });

      for (const member of members) directory.users.set(member.id.toLowerCase(), toUser(member));
      directory.groups.set(id, { id, name: a.principalDisplayName?.trim() || id, members: new Set(members.map(m => m.id.toLowerCase())) });
    }
  }

  return directory;
}

/** True when Graph answers 404 for the object id: the user is deleted from the directory. An id that is not an Entra object id is never reported deleted. */
export async function isDeletedInDirectory(graph: GraphClient, oid: string): Promise<boolean> {
  if (!OBJECT_ID.test(oid)) return false;

  return (await graph.find(`/users/${encodeURIComponent(oid)}?$select=id`, servicePrincipal)) === undefined;
}
