import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { AdminActivityResponse } from '../../shared/adminActivity.js';
import { recordAudit } from '../audit.js';
import { badRequest, forbidden } from '../errors.js';
import { mayReadActivity, parseActivityQuery } from './rules.pure.js';
import { activityCsv, readActivity } from './store.js';

function input(request: FastifyRequest, exporting = false) {
  if (!mayReadActivity(request.authUser, request.tokenScopes !== undefined)) throw forbidden('Activity requires an instance admin cookie session');

  try { return parseActivityQuery(request.query, exporting); }
  catch { throw badRequest('Invalid Activity filters'); }
}

export function registerActivityRoutes(app: FastifyInstance): void {
  app.get('/api/admin/activity', async (request, reply): Promise<AdminActivityResponse> => {
    const filters = input(request);
    const response = await readActivity(filters);
    recordAudit(request.authUser!.id, 'activity.viewed', 'instance', { mode: 'list' });
    reply.header('Cache-Control', 'no-store');

    return response;
  });
  app.get('/api/admin/activity.csv', async (request, reply) => {
    const filters = input(request, true);
    const response = activityCsv((await readActivity(filters, true)).items);
    recordAudit(request.authUser!.id, 'activity.viewed', 'instance', { mode: 'export' });

    return reply.header('Cache-Control', 'no-store').header('Content-Disposition', 'attachment; filename="activity.csv"')
      .type('text/csv; charset=utf-8').send(response);
  });
}
