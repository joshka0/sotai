import type { FastifyInstance } from 'fastify';
import { htmlArtifactSettingsSchema, type HtmlArtifactSettings } from '../shared/htmlArtifacts.js';
import { artifactDelivery, artifactHeaders, isArtifactRoute } from './htmlArtifacts.pure.js';
import * as session from './auth/session.js';
import { recordAudit } from './audit.js';
import { requestFrom } from './authorization/identity.js';
import { recordContentRead } from './authorization/readAudit.js';
import { readArtifactBytes } from './htmlArtifactStore.js';
import { headersFor } from './safeServe.js';
import path from 'node:path';
import { queryOne } from './db/pool.js';
import { htmlArtifactsEnabled } from './htmlArtifactSettings.js';
import { assertNotDemo } from './demo.js';
import { badRequest, notFound } from './errors.js';
import { parseBody } from './validate.js';

/** Registered at the root so identity errors, method errors and HEAD retain the policy too. */
export function registerArtifactSecurity(app: FastifyInstance, appOrigin: string): void {
  app.addHook('onSend', async (request, reply, payload) => {
    if (isArtifactRoute(request.url)) {
      reply.headers(artifactHeaders(appOrigin));
      reply.removeHeader('Set-Cookie');
      reply.removeHeader('Access-Control-Allow-Origin');
      reply.removeHeader('Access-Control-Allow-Credentials');
    } else if (String(reply.getHeader('Content-Type') ?? '').startsWith('text/html')) {
      const csp = reply.getHeader('Content-Security-Policy');
      reply.header('Content-Security-Policy', csp ? `${csp}; frame-ancestors 'self'` : "frame-ancestors 'self'");
    }

    return payload;
  });
}

/** These routes live inside the existing requireIdentity scope. */
export function registerHtmlArtifactRoutes(app: FastifyInstance): void {
  app.get('/api/html-artifacts', async (): Promise<HtmlArtifactSettings> => ({ enabled: await htmlArtifactsEnabled() }));
  app.put('/api/admin/html-artifacts', async (request): Promise<HtmlArtifactSettings> => {
    assertNotDemo('Changing HTML artifact execution');
    session.requireCookieAuth(request);
    const user = session.requireInstanceAdmin(request);
    const body = parseBody(htmlArtifactSettingsSchema, request.body);
    await queryOne('UPDATE instance_settings SET html_artifacts_enabled=$1 WHERE id=1 RETURNING id', [body.enabled]);
    recordAudit(user.id, 'instance.html_artifacts', 'instance', body);

    return body;
  });
  app.get<{ Params: { id: string }; Querystring: { download?: string; rev?: string } }>('/a/:id', async (request, reply) => {
    const { id } = request.params;
    const entry = await session.requirePageRole(request, id, 'viewer');
    // requirePageRole is the authority decision. The pure transport decision receives its result.
    const delivery = artifactDelivery({ hasRead: true, kind: entry.kind, enabled: await htmlArtifactsEnabled() });

    if (delivery === 'refuse') throw notFound('artifact');
    const download = delivery === 'download' || request.query.download === '1';
    const revision = request.query.rev === undefined ? undefined : Number(request.query.rev);

    if (revision !== undefined && (!download || !Number.isSafeInteger(revision) || revision <= 0)) throw badRequest('a revision requires a valid historical download');
    const bytes = await readArtifactBytes(id, revision);
    await recordContentRead(await requestFrom(request), [id]);

    if (download) return reply.headers(headersFor({ contentType: 'application/octet-stream', inline: false, sandbox: true }, path.posix.basename(entry.relPath))).send(bytes);

    return reply.type('text/html; charset=utf-8').send(bytes);
  });
}
