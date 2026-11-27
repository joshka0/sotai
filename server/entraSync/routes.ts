/**
 * /api/admin/entra-sync, for instance admins with a browser session only (like
 * every admin endpoint, never an API token). Without Entra configuration the
 * answer is 404.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { authConfig } from '../auth/config.js';
import * as session from '../auth/session.js';
import { assertNotDemo } from '../demo.js';
import { HttpError } from '../errors.js';
import { parseBody } from '../validate.js';
import { runSyncBodySchema } from '../../shared/entraSync.js';
import { runSync } from './run.js';
import { status } from './runStore.js';

function requireEntraAdmin(request: FastifyRequest): void {
  session.requireCookieAuth(request);
  session.requireInstanceAdmin(request);

  if (!authConfig().entra) throw new HttpError(404, 'Entra sign-in is not configured.');
}

export function registerEntraSyncRoutes(app: FastifyInstance): void {
  app.get('/api/admin/entra-sync', async request => {
    requireEntraAdmin(request);

    return status();
  });
  app.post('/api/admin/entra-sync', async request => {
    requireEntraAdmin(request);
    assertNotDemo('Syncing the directory');
    const body = parseBody(runSyncBodySchema, request.body ?? {});

    return runSync({ trigger: 'manual', applyHeld: body.applyHeld });
  });
}
