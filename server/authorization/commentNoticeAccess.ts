import type { User } from '../../shared/contracts.js';
import type { PageIndexEntry } from '../storage.js';
import { isSystemUser } from '../auth/session.js';
import { readAnswer } from '../authz/kernel.js';
import { requestFor } from './identity.js';
import * as store from './store.js';

export async function canReceiveCommentNotice(user: User, entry: PageIndexEntry): Promise<boolean> {
  if (user.disabled || isSystemUser(user)) return false;
  const node = await store.node(entry.id);

  if (!node || node.deleted || node.space !== entry.space || node.path !== entry.relPath) return false;
  const request = await requestFor(user);

  return readAnswer((await store.current()).state, request, await store.id('node', entry.id)).$ === 'Found';
}
