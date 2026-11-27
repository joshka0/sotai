import type { FastifyInstance } from 'fastify';
import type { ManagedShareLinksResponse } from '../shared/managedShareLink.js';
import * as session from './auth/session.js';
import { requestOrigin } from './requestOrigin.js';
import { listRevocableShares } from './shares.js';

/** `GET /api/me/share-links`: the **Shared links** page. Cookie-only, like `GET /api/pages/:id/shares`: each row carries a live link URL. */
export function registerShareLinkListRoutes(app: FastifyInstance): void {
  app.get('/api/me/share-links', async (request): Promise<ManagedShareLinksResponse> => {
    session.requireCookieAuth(request);

    return { shares: await listRevocableShares(request.authUser!, requestOrigin(request)) };
  });
}
