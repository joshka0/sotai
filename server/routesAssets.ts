/** The space asset routes: where NEW attachments are stored, and the upload itself. */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { ATTACHMENT_MAX_BYTES, INGEST_ID_RE, updateSpaceAssetModeBodySchema, type UploadAssetResponse } from '../shared/contracts.js';
import { prepareAsset, publishAsset, safeAttachmentName } from './assetPublish.js';
import { credentialHolds } from './auth/identity.js';
import * as session from './auth/session.js';
import * as authorization from './authorization/store.js';
import { recordAudit } from './audit.js';
import { setSpaceAssetMode } from './content/assetFiles.js';
import { assertNotDemo, demoMaxUploadBytes } from './demo.js';
import { badRequest, HttpError } from './errors.js';
import * as storage from './storage.js';
import { parseBody } from './validate.js';

/**
 * Page context of an upload: a live page of `space` that the caller may edit.
 * A hidden page, a page of another space and a missing id give the same 404.
 */
async function requireUploadPage(request: FastifyRequest, space: string, pageId: string): Promise<void> {
  const entry = await session.requirePageRole(request, pageId, 'editor');

  if (entry.space !== space) authorization.missing();
}

async function requireUploadAuthority(request: FastifyRequest, space: string, pageId: string | undefined): Promise<void> {
  await session.requireSpaceRole(request, space, 'editor');

  if (pageId !== undefined) await requireUploadPage(request, space, pageId);
}

export function registerAssetRoutes(app: FastifyInstance): void {
  /**
   * "Store images in the repository" (space setting, store | repo). Admin of the
   * SPACE ITSELF, same gate as export-settings: switching to 'repo' makes every
   * later image upload write into the space's repository (a content decision),
   * so it is not instance-admin-only. Existing images stay where they are — the
   * mode only decides where NEW uploads go.
   */
  app.put('/api/spaces/:space/asset-mode', async (request) => {
    assertNotDemo('Changing where images are stored');
    const { space } = request.params as { space: string };
    await session.requireSpaceRole(request, space, 'admin');
    session.requireWriteScope(request);
    const body = parseBody(updateSpaceAssetModeBodySchema, request.body);
    await setSpaceAssetMode(space, body.assetMode);
    recordAudit(request.authUser!.id, 'space.asset_mode', space, { assetMode: body.assetMode });

    return { slug: space, assetMode: body.assetMode };
  });

  /**
   * One multipart `file`, optionally after one `pageId` field. Authority is
   * checked before the bytes are read and again, under the authorization queue,
   * before the attachment is published. The bytes are counted as they arrive.
   */
  app.post('/api/spaces/:space/assets', async (request, reply): Promise<UploadAssetResponse> => {
    const { space } = request.params as { space: string };
    session.requireWriteScope(request);
    await requireUploadAuthority(request, space, undefined);
    const limit = Math.min(ATTACHMENT_MAX_BYTES, demoMaxUploadBytes() ?? ATTACHMENT_MAX_BYTES);
    let pageId: string | undefined;
    let file: { filename: string; bytes: Buffer } | undefined;

    for await (const part of request.parts({ limits: { fileSize: limit, files: 2, fields: 2, fieldSize: 256 } })) {
      if (file) throw badRequest('expected one multipart field "file" after the optional "pageId"');

      if (part.type === 'field') {
        if (part.fieldname !== 'pageId' || pageId !== undefined || part.valueTruncated) throw badRequest('unknown or repeated multipart field');
        const value = String(part.value);

        if (!INGEST_ID_RE.test(value)) throw badRequest('pageId is malformed');
        await requireUploadPage(request, space, value);
        pageId = value;
      } else {
        if (part.fieldname !== 'file') throw badRequest('unknown multipart file field');
        file = { filename: part.filename, bytes: await part.toBuffer() };
      }
    }

    if (!file) throw badRequest('no file uploaded (expected multipart field "file")');
    const asset = prepareAsset(file.bytes, safeAttachmentName(file.filename));

    const result = await authorization.transaction(async () => {
      // The session may have ended, or the token expired, while the body arrived.
      if (!(await credentialHolds(request.headers, request.identity!, 'write'))) throw new HttpError(401, 'authentication required');
      await requireUploadAuthority(request, space, pageId);
      // Mode changes take the queue too, so this mode holds until the commit.
      const mode = (await storage.getSpaceInfo(space))?.assetMode ?? 'store';

      return publishAsset({ space, asset, mode, createdBy: request.authUser!.id });
    });

    reply.status(201);

    return result;
  });
}
