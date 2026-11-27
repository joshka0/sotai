import * as path from 'node:path';
import type { FastifyInstance } from 'fastify';
import * as session from './auth/session.js';
import { requestFrom as auditRequest } from './authorization/identity.js';
import { recordContentRead } from './authorization/readAudit.js';
import { getAsset } from './assets.js';
import { listPageVersions, readPageVersion, readFileVersion } from './content/history.js';
import { restoreVersion } from './content/restoreVersion.js';
import { sendBytes } from './content/sendBytes.js';
import { restoreFilePageVersion } from './filePages.js';
import { serveHeaders, contentDisposition } from './safeServe.js';
import { recordAudit } from './audit.js';
import { notFound } from './errors.js';
import { queryString } from './validate.js';

/** A page's versions: the list, one version, its file, and restore. */
export function registerPageHistoryRoutes(app: FastifyInstance): void {
  app.get('/api/pages/:id/history', async (request) => {
    const { id } = request.params as { id: string };
    await session.requirePageRole(request, id, 'viewer');

    return { history: await listPageVersions(id) };
  });

  app.get('/api/pages/:id/history/:rev', async (request, reply) => {
    const { id, rev } = request.params as { id: string; rev: string };
    await session.requirePageRole(request, id, 'viewer');
    const n = Number(rev);
    const body = Number.isInteger(n) && n > 0 ? await readPageVersion(id, n) : undefined;

    // A Git SHA is not a version: the removed :sha routes answer 404 (I3).
    if (body === undefined) return reply.status(404).send({ error: 'not found' });
    const file = await readFileVersion(id, n);
    await recordContentRead(await auditRequest(request), [id]);

    return { body, ...(file ? {file: {path:file.path,ext:path.posix.extname(file.path),size:Number(file.size)}} : {}) };
  });

  app.get('/api/pages/:id/history/:rev/file', async (request, reply) => {
    const {id,rev} = request.params as {id:string;rev:string};
    await session.requirePageRole(request,id,'viewer');
    const n=Number(rev);

    if (!Number.isSafeInteger(n)||n<=0) throw notFound('revision');
    const version=await readFileVersion(id,n);

    if (version?.artifact_sha256) return reply.header('Cache-Control', 'no-store').redirect(`/a/${encodeURIComponent(id)}?rev=${n}&download=1`);
    const asset=version?.blob_sha256 ? await getAsset(version.blob_sha256) : null;

    if (!version||!asset) throw notFound('file revision');
    const name=path.posix.basename(version.path);
    reply.headers(serveHeaders(name, asset.data));

    if (queryString(request.query,'download')==='1') reply.header('Content-Disposition',contentDisposition(false,name));
    reply.header('Cache-Control','private');
    await recordContentRead(await auditRequest(request), [id]);

    return sendBytes(request,reply,asset.data);
  });

  app.post('/api/pages/:id/restore/:sha', async (request, reply) => {
    const { id, sha } = request.params as { id: string; sha: string };
    const entry = await session.requirePageRole(request, id, 'editor');
    session.requireWriteScope(request);
    const user = request.authUser!;
    // The path parameter is a revision number. A Git SHA is not one: the
    // removed :sha routes answer 404 (amendment, I3).
    const rev = Number(sha);

    if (!Number.isInteger(rev) || rev <= 0) return reply.status(404).send({ error: 'not found' });
    const whole = await readPageVersion(id, rev);

    if (whole === undefined) return reply.status(404).send({ error: 'revision not found' });

    if (entry.kind === 'pdf' || entry.kind === 'office' || entry.kind === 'artifact') {
      // Binary: the file at that commit is written back through the same path
      // as a replace (layer 2 keeps the file-page revision bytes in Git).
      const restored = await restoreFilePageVersion(id, sha, { name: user.name, email: user.email });
      recordAudit(user.id, 'page.file.restored', id, { sha, to: restored.meta.path });

      return restored.meta;
    }

    const result = await restoreVersion(id, rev);

    return result;
  });
}
