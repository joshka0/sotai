import type { FastifyInstance } from 'fastify';
import type { SearchHit } from '../shared/contracts.js';
import * as storage from './storage.js';
import * as session from './auth/session.js';
import { clampSearchLimit, clampSearchOffset, searchPages } from './search.js';
import { badRequest } from './errors.js';
import { queryString } from './validate.js';

export function registerSearchRoutes(app: FastifyInstance): void {
  // --- Search / resolve ---------------------------------------------------

  app.get('/api/search', async (request) => {
    const user = request.authUser!;
    const q = queryString(request.query, 'q');
    const spaceParam = queryString(request.query, 'space');

    if (spaceParam) await session.requireReadableSpace(request, spaceParam);

    const hits: SearchHit[] = await searchPages(q, {
      userId: user.id,
      principal: user,
      space: spaceParam || undefined,
      isInstanceAdmin: user.isAdmin,
      limit: clampSearchLimit(queryString(request.query, 'limit')),
      offset: clampSearchOffset(queryString(request.query, 'offset')),
    });

    return { hits };
  });

  app.get('/api/resolve', async (request) => {
    const space = queryString(request.query, 'space');
    const path = queryString(request.query, 'path');

    // QA-3: an EMPTY path means "the root of this space" and is a legitimate ask —
    // storage.resolve normalizes it to '' and then walks index.md -> README.md,
    // which is exactly what a caller who doesn't know the root page's name needs.
    // Only `space` is genuinely required.
    if (!space) throw badRequest('space is required');
    await session.requireReadableSpace(request, space);
    const resolved = await storage.resolve(space, path);

    if (resolved) await session.requirePageRole(request, resolved.id, 'viewer');

    return resolved;
  });
}
