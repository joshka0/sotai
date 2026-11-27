import type { SpaceRole, User } from '../../shared/contracts.js';
import type { PageIndexEntry } from '../storage.js';
import { isSystemUser } from '../auth/session.js';
import { requestFor } from '../authorization/identity.js';
import * as store from '../authorization/store.js';
import { readAnswer } from '../authz/kernel.js';
import { snapshot } from '../authz/replay.js';
import { grantedRole } from '../authz/views.js';
import { isPublicPage } from '../publicSites.js';

export async function assistantRole(user: User, resource: string): Promise<SpaceRole | undefined> {
  if (user.disabled) return undefined;
  const { state } = await store.current();
  const req = await requestFor(isSystemUser(user) ? null : user);
  const id = await store.id('node', resource);

  if (readAnswer(state, req, id).$ !== 'Found') return undefined;
  const rank = grantedRole(snapshot(state), req, id);

  return rank >= 4 ? 'admin' : rank >= 3 ? 'editor' : rank >= 1 ? 'viewer' : undefined;
}

export async function assistantPageRole(user: User, entry: PageIndexEntry): Promise<SpaceRole | undefined> {
  const node = await store.node(entry.id);

  if (!node || node.deleted || node.space !== entry.space || node.path !== entry.relPath) return undefined;

  if (isSystemUser(user) && !(await isPublicPage({ id: entry.id }))) return undefined;

  return assistantRole(user, entry.id);
}
