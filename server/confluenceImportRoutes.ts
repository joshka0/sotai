import type { FastifyInstance } from 'fastify';
import * as confluenceImport from './confluenceImport.js';
import * as session from './auth/session.js';
import * as storage from './storage.js';
import { assertNotDemo } from './demo.js';
import { parseBody } from './validate.js';
import { notFound } from './errors.js';
import { recordAudit } from './audit.js';
import { resolveTextLanguage } from './serverText.js';
import { resolveIdentity } from './auth/identity.js';
import type { ImportCaller } from './markdownImport/commit.js';

export function registerImportRoutes(app: FastifyInstance): void {
  // --- Confluence import (round 12) ---------------------------------------

  app.post('/api/import/confluence', async (request, reply) => {
    assertNotDemo('Importing from Confluence');
    session.requireWriteScope(request);
    const user = request.authUser!;
    const body = parseBody(confluenceImport.confluenceImportBodySchema, request.body);

    const auth = await confluenceImport.resolveImportAuth(user.id, body.pageUrl, {
      credentialId: body.credentialId,
      auth: body.auth,
      save: body.save,
    });

    confluenceImport.resolveImportTarget(body.pageUrl, auth);

    let targetSpace = body.targetSpace;

    if (targetSpace) {
      const resolved = await confluenceImport.resolveOrCreateTargetSpace(targetSpace, user.id);

      if (!resolved.isNew) await session.requireSpaceRole(request, resolved.slug, 'editor');
      targetSpace = resolved.slug;
    }

    // Imported text under `.agent/**` would ride into the assistant's prompt: the folder is for the space's administrators.
    if (targetSpace) await session.requireAgentWriteAllowed(user, targetSpace, storage.normalizeDirParam(body.targetPath));

    const headers = { ...request.headers };
    const caller: ImportCaller = { userId: user.id, kind: request.identity!.kind, credentialId: request.identity!.credentialId, reauthenticate: () => resolveIdentity(headers, 'rest') };

    const job = await confluenceImport.startImportJob(
      { pageUrl: body.pageUrl, auth, targetSpace, targetPath: body.targetPath, includeChildren: body.includeChildren },
      caller,
      { name: user.name, email: user.email, lang: resolveTextLanguage(user.lang, request.headers['accept-language']) },
    );

    recordAudit(user.id, 'import.confluence.started', job.id, {
      pageUrl: body.pageUrl,
      targetSpace: targetSpace ?? null,
      usedSavedCredential: Boolean(body.credentialId),
    });
    reply.status(201);

    return job;
  });

  app.get('/api/import/jobs/:id', async (request) => {
    const { id } = request.params as { id: string };
    const user = request.authUser!;
    // Only the creator and instance admins read a report; anyone else learns nothing, not even that it exists.
    const owner = await confluenceImport.getJobOwner(id);

    if (owner === undefined || (owner !== user.id && !user.isAdmin)) throw notFound('import job');

    return confluenceImport.getJob(id);
  });

}
