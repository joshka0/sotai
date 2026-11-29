/** Credential guards and the UI's role names over the authorization kernel. */
import type { FastifyRequest } from 'fastify';
import type { SpaceAccessRole, SpaceRole, User } from '../../shared/contracts.js';
import * as storage from '../storage.js';
import type { PageIndexEntry } from '../storage.js';
import { forbidden } from '../errors.js';
import * as K from '../authz/kernel.js';
import { snapshot } from '../authz/replay.js';
import { admin } from '../authz/subjects.js';
import * as authorization from '../authorization/store.js';
import { requestFor } from '../authorization/identity.js';
import { isPublicPage } from '../publicSites.js';
import { isAgentPath, ownsAgentFolder } from '../agentPath.js';
import { PUBLIC_VISITOR_USER_ID } from './store.js';
import { guestSpaceSlugs } from '../authorization/guestSpaces.pure.js';

const rank: Record<SpaceRole, number> = { viewer: 1, editor: 3, admin: 4 };

export function roleAtLeast(role: SpaceRole | undefined, min: SpaceRole): boolean {
  return role !== undefined && rank[role] >= rank[min];
}

export function isSystemUser(user: Pick<User, 'id' | 'isSystem'>): boolean {
  return user.isSystem === true || user.id === PUBLIC_VISITOR_USER_ID;
}

function uiRole(n: number): SpaceRole | undefined {
  return n >= 4 ? 'admin' : n >= 3 ? 'editor' : n >= 1 ? 'viewer' : undefined;
}

export async function effectiveRole(user: User, space: string): Promise<SpaceRole | undefined> {
  if (user.disabled) return undefined;

  return uiRole(K.recheck((await authorization.current()).state, await requestFor(isSystemUser(user) ? null : user), await authorization.id('node', space)));
}

/**
 * The role on a page, from one read of the authorization state; the index entry only names the page by id. A move
 * commits the index and then publishes the authorization state, so the two can name different paths for a moment:
 * a path never decides a page role (F07).
 */
export async function effectivePageRole(user: User, entry: Pick<PageIndexEntry, 'id'>): Promise<SpaceRole | undefined> {
  if (user.disabled) return undefined;
  const { state, nodes } = await authorization.current();
  const node = nodes.find((n) => n.id === entry.id);

  if (!node || node.deleted) return undefined;

  if (isSystemUser(user) && !(await isPublicPage(entry))) return undefined;

  // `.agent/**` is for administrators of the space only, whatever the kernel grants on the page (the assistant's own
  // context loading reads it through assistantPageRole, which this does not touch). The node's path decides, from the
  // same read of the authorization state (F07).
  if (isAgentPath(node.path) && !(node.space && (await canAdministerSpace(user, node.space)))) return undefined;

  return uiRole(K.recheck(state, await requestFor(isSystemUser(user) ? null : user), await authorization.id('node', entry.id)));
}

/** Whether the caller may comment on the page: the kernel `Comment` action, commenter and above (ADR 0021). */
export async function mayCommentOnPage(user: User, entry: PageIndexEntry): Promise<boolean> {
  if (user.disabled || isSystemUser(user)) return false;
  const node = await authorization.node(entry.id);

  if (!node || node.deleted || node.space !== entry.space || node.path !== entry.relPath) return false;

  return K.check((await authorization.current()).state, await requestFor(user), { $: 'Comment' }, await authorization.id('node', entry.id));
}

export async function membershipsFor(user: User): Promise<Record<string, SpaceAccessRole>> {
  if (user.disabled) return {};

  const { state, nodes } = await authorization.current(),
    req = await requestFor(isSystemUser(user) ? null : user);

  const answer = K.lookup(state, req, { $: 'Read' }, { $: 'SpaceType' }, { $: 'None' });

  if (answer.$ !== 'Results') return {};

  const roles: Record<string, SpaceAccessRole> = Object.fromEntries(
    await Promise.all(answer.resources.map(async (n) => [await authorization.external('node', n), uiRole(K.recheck(state, req, n))!])),
  );

  if (req.subject.$ !== 'User') return roles;
  const pages = K.lookup(state, req, { $: 'Read' }, { $: 'PageType' }, { $: 'None' });
  const folders = K.lookup(state, req, { $: 'Read' }, { $: 'FolderType' }, { $: 'None' });

  const ids = await Promise.all(
    [...(pages.$ === 'Results' ? pages.resources : []), ...(folders.$ === 'Results' ? folders.resources : [])].map((n) => authorization.external('node', n)),
  );

  for (const space of guestSpaceSlugs(nodes, new Set(ids))) if (!roles[space]) roles[space] = 'guest';

  return roles;
}

export async function requireReadableSpace(request: FastifyRequest, space: string): Promise<SpaceAccessRole> {
  const role = (await membershipsFor(request.authUser!))[space];

  if (!role) authorization.missing();

  return role;
}

export async function visibleSpaceSlugs(user: User): Promise<Set<string>> {
  return new Set(Object.keys(await membershipsFor(user)));
}

export async function canAdministerSpace(user: User, space: string): Promise<boolean> {
  if (user.disabled || isSystemUser(user)) return false;

  const { state } = await authorization.current(),
    req = await requestFor(user);

  return req.subject.$ === 'User' && (admin(snapshot(state), req.subject.id) || K.check(state, req, { $: 'Manage' }, await authorization.id('node', space)));
}

export function requireInstanceAdmin(request: FastifyRequest): User {
  const user = request.authUser!;

  if (!user.isAdmin || user.disabled) throw forbidden('requires instance admin');

  return user;
}

export async function requireGrantedSpaceRead(request: FastifyRequest, space: string): Promise<void> {
  const user = request.authUser!;

  if (user.disabled) authorization.missing();
  const req = await requestFor(isSystemUser(user) ? null : user);

  if (K.readAnswer((await authorization.current()).state, req, await authorization.id('node', space)).$ !== 'Found') authorization.missing();
}

export async function requireSpaceRole(request: FastifyRequest, space: string, min: SpaceRole): Promise<SpaceRole> {
  const actual = await effectiveRole(request.authUser!, space);

  if (!actual) authorization.missing();

  if (!roleAtLeast(actual, min)) throw new authorization.AuthorizationError(403, 'forbidden');

  return actual;
}

export async function requirePageRole(request: FastifyRequest, id: string, min: SpaceRole): Promise<PageIndexEntry> {
  const entry = await storage.getEntry(id);

  if (!entry) authorization.missing();
  const actual = await effectivePageRole(request.authUser!, entry);

  if (!actual) authorization.missing();

  if (!roleAtLeast(actual, min)) throw new authorization.AuthorizationError(403, 'forbidden');

  // Changing the page that owns the `.agent` folder (delete, move, rename) takes the folder along: administrators only.
  // The refusal is the plain one: it must not tell that `.agent` exists.
  if (min !== 'viewer' && ownsAgentFolder(entry.relPath) && !(await canAdministerSpace(request.authUser!, entry.space)))
    throw new authorization.AuthorizationError(403, 'forbidden');

  return entry;
}

/** The pages of `space` (by the index) that the user may read (by one read of the authorization state), matched by id. */
export async function readablePageIds(user: User, space: string): Promise<Set<string>> {
  const { state, nodes } = await authorization.current(),
    req = await requestFor(isSystemUser(user) ? null : user);

  const answer = K.lookup(state, req, { $: 'Read' }, { $: 'PageType' }, { $: 'None' });

  if (answer.$ !== 'Results') return new Set();
  const ids = await Promise.all(answer.resources.map((n) => authorization.external('node', n)));

  const entries = new Set((await storage.listEntries(space)).map((entry) => entry.id)),
    granted = new Set(ids);

  const readable = nodes.filter((node) => !node.deleted && entries.has(node.id) && granted.has(node.id));
  // `.agent/**` only for an administrator of the space (asked once, and only when the space has such a page).
  const agentOk = readable.some((node) => isAgentPath(node.path)) ? await canAdministerSpace(user, space) : true;

  return new Set(readable.filter((node) => agentOk || !isAgentPath(node.path)).map((node) => node.id));
}

export async function requireAgentWriteAllowed(user: User, space: string, target: string): Promise<void> {
  if (isAgentPath(target) && !(await canAdministerSpace(user, space))) throw forbidden('.agent is admin-only');
}

export function requireCookieAuth(request: FastifyRequest): void {
  if (request.tokenScopes !== undefined) throw forbidden('not available via API token');
}

export function requireWriteScope(request: FastifyRequest): void {
  if (request.tokenScopes !== undefined && !request.tokenScopes.includes('write')) throw forbidden('this action requires a token with write scope');
}

export async function readableFolderIds(user: User, space: string): Promise<Set<string>> {
  const { readableFoldersFor } = await import('../authorization/visibility.js');

  return readableFoldersFor(isSystemUser(user) ? null : user, space);
}
