/** GET /api/spaces/:space/my-access: what the caller can do in a space (guest UX, ADR 0038 "Guest view"). */
import type { FastifyRequest } from 'fastify';
import type { SpaceMyAccess } from '../../shared/spaceAccess.js';
import * as K from '../authz/kernel.js';
import * as session from '../auth/session.js';
import * as storage from '../storage.js';
import * as authorization from './store.js';
import { requestFor } from './identity.js';
import { guestEntries } from './guestSpaces.pure.js';

/**
 * Reads current authorization state on every call. A caller who cannot read the space gets the 404 of an unknown
 * space (requireReadableSpace). A guest's entries are the top level of the same guest tree GET /api/spaces/:space/tree
 * builds for them, so nothing outside their own readable nodes is named. A member's token answers as the cookie does;
 * a guest's token gets the 404. `spaceRole` uses the session's role mapping (manager on the space is admin).
 */
export async function spaceMyAccess(request: FastifyRequest, space: string): Promise<SpaceMyAccess> {
  const role = await session.requireReadableSpace(request, space);

  if (role !== 'guest') return { spaceRole: role, guest: false, entries: [] };

  // The guest projection is for a browser session of a person (ADR 0038): a guest's token gets the unknown-space 404.
  if (request.tokenScopes !== undefined) authorization.missing();
  const user = request.authUser!;
  const tree = await storage.getTree(space, await session.readablePageIds(user, space), await session.readableFolderIds(user, space));
  const top = tree[0]?.children ?? [];
  const { state } = await authorization.current(), req = await requestFor(user);
  const nat = new Map(await Promise.all(top.map(async node => [node.id, await authorization.id('node', node.id)] as const)));

  return {
    spaceRole: null,
    guest: true,
    entries: guestEntries(top, id => K.recheck(state, req, nat.get(id)!), id => K.check(state, req, { $: 'Create' }, nat.get(id)!)),
  };
}
