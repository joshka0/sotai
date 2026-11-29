import { actorFrom } from '../authorization/identity.js';
import { createFormFromTable } from '../authorization/resources.js';
import type { FastifyInstance } from 'fastify';
import { submitFormBodySchema, type SubmitFormResponse } from '../../shared/contracts.js';
import { badRequest, notFound } from '../errors.js';
import * as storage from '../storage.js';
import * as session from '../auth/session.js';
import { parseBody } from '../validate.js';
import { FormValidationError, resolvePairedTableId, submitForm } from './service.js';
import * as authorization from '../authorization/store.js';

/** "Create a form" on an existing table page (spec: fields derived from its columns). Editor+ — this writes a new file next to the table. */
export function registerFormRoutes(app: FastifyInstance): void {
  app.post('/api/pages/:id/create-form', async (request, reply) => {
    const { id } = request.params as { id: string };
    const entry = await session.requirePageRole(request, id, 'editor');
    session.requireWriteScope(request);

    if (entry.kind !== 'table') throw badRequest('page is not a data table');
    const meta = await createFormFromTable(await actorFrom(request), id);
    reply.status(201);

    return meta;
  });

  /**
   * Bugfix (owner repro, 22.09.2026): the paired table's page id used to be
   * resolved CLIENT-side, from the form's `table` frontmatter path, via the
   * generic `GET /api/resolve?path=...` — which 404s the instant that path
   * has gone stale (see storage.resolvePairedTableEntry's doc comment for
   * why nothing ever kept it fresh) and, with the query's own `retry:
   * false`, stayed broken forever with a "try again" message that lied.
   * Resolving it HERE instead — where resolvePairedTableId's tree-position
   * fallback and self-heal actually live — fixes both: a stale path now
   * resolves anyway, and a genuine failure reports why.
   */
  app.get('/api/forms/:id/table', async (request) => {
    const { id } = request.params as { id: string };
    const entry = await session.requirePageRole(request, id, 'editor');

    if (entry.kind !== 'form') throw badRequest('page is not a form');
    const form = await storage.readFreshFormDoc(id);
    const paired = await storage.resolvePairedTableEntry(entry, form.table);

    if (!paired) throw notFound('table');
    await session.requirePageRole(request, paired.id, 'viewer');
    const tableId = await resolvePairedTableId(entry, form.table);
    const tableEntry = await storage.requireEntry(tableId);
    const canSubmit = session.roleAtLeast(await session.effectivePageRole(request.authUser!, tableEntry), 'editor');

    return { id: tableId, canSubmit };
  });

  app.post('/api/forms/:id/submit', async (request, reply) => authorization.transaction(async () => {
    const { id } = request.params as { id: string };
    const body = parseBody(submitFormBodySchema, request.body);
    const entry = await session.requirePageRole(request, id, 'editor');
    session.requireWriteScope(request);

    if (entry.kind !== 'form') throw badRequest('page is not a form');
    const form = await storage.readFreshFormDoc(id);
    const paired = await storage.resolvePairedTableEntry(entry, form.table);

    if (!paired) throw notFound('table');
    await session.requirePageRole(request, paired.id, 'editor');
    const authed = request.authUser!;

    try {
      const result = await submitForm(entry, authed.name, body.values);
      reply.status(201);

      return { ok: true, rowId: result.rowId } satisfies SubmitFormResponse;
    } catch (err) {
      if (err instanceof FormValidationError) {
        reply.status(400);

        return { error: 'validation failed', fields: err.errors };
      }

      throw err;
    }
  }));
}
