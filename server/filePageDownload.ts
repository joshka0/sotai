import { recordContentRead } from './authorization/readAudit.js';
import { requestFrom as auditRequest } from './authorization/identity.js';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { officeFormat } from '../shared/contracts.js';
import { badRequest } from './errors.js';
import * as session from './auth/session.js';
import { sendBytes } from './content/sendBytes.js';
import * as binaryPages from './content/binaryPages.js';

export function registerFilePageDownload(app: FastifyInstance): void {
  /** Content-Type for a pdf/office page's bytes — see officeFormat's own doc comment for the extension-to-format mapping. */
  const OFFICE_CONTENT_TYPES: Record<string, string> = {
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  };

  app.get<{ Params: { id: string }; Querystring: { download?: string } }>('/api/pages/:id/file', async (request, reply) => {
    const { id } = request.params;
    const entry = await session.requirePageRole(request, id, 'viewer');

    if (entry.kind === 'artifact') {
      return reply.header('Cache-Control', 'no-store').redirect(`/a/${encodeURIComponent(id)}?download=1`);
    }

    if (entry.kind !== 'pdf' && entry.kind !== 'office') throw badRequest('page is not a pdf/office file');
    const ext = entry.kind === 'pdf' ? 'pdf' : (officeFormat(entry.relPath) ?? 'pdf');
    const contentType = entry.kind === 'pdf' ? 'application/pdf' : OFFICE_CONTENT_TYPES[ext];
    const download = request.query.download === '1';
    const filename = path.posix.basename(entry.relPath);
    const asciiName = filename.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '') || `document.${ext}`;
    const encodedName = encodeURIComponent(filename);
    reply.header('Content-Type', contentType);
    reply.header('Cache-Control', 'private');
    reply.header(
      'Content-Disposition',
      `${download ? 'attachment' : 'inline'}; filename="${asciiName}"; filename*=UTF-8''${encodedName}`,
    );
    const bytes = await binaryPages.readFilePageBytes(id);
    await recordContentRead(await auditRequest(request), [id]);

    return sendBytes(request,reply,bytes);
  });

}
