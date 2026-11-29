/**
 * GET /api/admin/integration-health: the last outcome of each integration check (ADR 0042 preflight), for
 * instance admins with a browser session only, like every admin endpoint. It reads memory and calls no
 * external service. Without Entra configuration the list is empty.
 */
import type { FastifyInstance } from 'fastify';
import * as session from '../auth/session.js';
import { integrationHealth } from './store.js';

export function registerIntegrationHealthRoutes(app: FastifyInstance): void {
  app.get('/api/admin/integration-health', async request => {
    session.requireCookieAuth(request);
    session.requireInstanceAdmin(request);

    return integrationHealth();
  });
}
