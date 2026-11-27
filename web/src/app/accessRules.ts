import { resourceRoles, type NodeInfo, type ResourceRole } from './authorization';

/** The decisions of the access dialog of a space, folder or page. The React dialog of a folder and the native dialog of the header both take them from here. */
export type GrantKind = 'user' | 'group' | 'agent';

export type Person = Readonly<{ id: string; name: string; email: string }>;

export const ROLE_LABEL: Readonly<Record<ResourceRole, string>> = { viewer: 'Viewer', commenter: 'Commenter', editor: 'Editor', manager: 'Manager' };

export const ROLE_EFFECT: Readonly<Record<ResourceRole, string>> = { viewer: 'Reads pages, cannot edit', commenter: 'Reads and comments', editor: 'Edits every page', manager: 'Changes members and settings' };

/** A long member list shows this many rows until the rest is asked for. */
export const FIRST_ROWS = 5;

/** The search lists this many people at most. */
export const MAX_MATCHES = 8;

export const grantKind = (grant: { readonly relation: { readonly $: string } }): GrantKind => grant.relation.$ === 'GrantGroup' ? 'group' : grant.relation.$ === 'GrantAgent' ? 'agent' : 'user';

/** A manager of the node, or an instance admin who can see it, changes its members. */
export const canManageNode = (info: { readonly can: Readonly<Record<string, boolean>> } | undefined, isAdmin: boolean): boolean => info?.can.manage === true || (isAdmin && info !== undefined);

/** The people whose name or email holds what was typed, leaving out those who already have a role. Nothing once a person is picked. */
export function searchMatches(users: ReadonlyArray<Person>, grants: ReadonlyArray<{ readonly relation: { readonly $: string }; readonly subject: string }>, query: string, picked: string | null): ReadonlyArray<Person> {
  const typed = query.trim().toLowerCase();

  return typed && !picked
    ? users.filter(user => `${user.name} ${user.email}`.toLowerCase().includes(typed) && !grants.some(grant => grantKind(grant) === 'user' && grant.subject === user.id)).slice(0, MAX_MATCHES)
    : [];
}

/** An address nobody has yet becomes an email invitation (instance admins only). */
export const invitesByEmail = (isAdmin: boolean, picked: string | null, query: string, matchCount: number): boolean =>
  isAdmin && !picked && /^[^\s@]+@[^\s@]+$/.test(query.trim().toLowerCase()) && matchCount === 0;

/** The footer of a space: how many people, managers and editors it has. */
export function spaceSummary(space: NodeInfo['space'], grants: ReadonlyArray<{ readonly value: number }>): string {
  if (!space) return '';
  const managers = grants.filter(grant => grant.value === resourceRoles.indexOf('manager') + 1).length;
  const editors = space.editors - managers;

  return `${space.people} people · ${managers} ${managers === 1 ? 'manager' : 'managers'} · ${editors} ${editors === 1 ? 'editor' : 'editors'}`;
}
