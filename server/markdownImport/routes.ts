/**
 * POST /api/import/markdown (layers 3 and 4): one multipart request, first
 * field `manifest`, then the indexed file parts of a folder or one `archive`
 * part. Cookie or write-scoped PAT; OAuth tokens never reach REST. The target
 * is checked before any byte is read and again when the job is admitted; the
 * whole input is checked before the job exists, so a refused input creates
 * nothing. Bytes are counted as they arrive and stay in this process's memory,
 * one input at a time (capacity.ts). Admission checks the initiating
 * credential again and resolves a retry before it refuses a busy instance.
 */
import { randomUUID } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { ATTACHMENT_MAX_BYTES, MARKDOWN_IMPORT_LIMITS, markdownImportManifestSchema, type MarkdownImportManifest } from '../../shared/contracts.js';
import { credentialHolds, resolveIdentity } from '../auth/identity.js';
import { actorFor } from '../authorization/identity.js';
import * as session from '../auth/session.js';
import * as store from '../authorization/store.js';
import { recordAudit } from '../audit.js';
import { queryOne } from '../db/pool.js';
import { assertNotDemo } from '../demo.js';
import { HttpError } from '../errors.js';
import { getJob, insertJob, newJob, projectJob } from '../importJobs.js';
import { queryString } from '../validate.js';
import { reserveInput } from './capacity.js';
import type { ImportCaller } from './commit.js';
import { destinationNode, importDestinations, reservedDestination } from './destination.js';
import { runMarkdownImport } from './job.js';
import { ImportInputError, buildManifest, checkOriginalPath, invalidInput, type InputFile } from './manifest.js';
import { readZip } from './zip.js';

/** Busboy limit errors as input refusals. */
function limitError(error: unknown): never {
  const code = (error as { code?: string }).code;

  if (code === 'FST_REQ_FILE_TOO_LARGE' || code === 'FST_FILES_LIMIT' || code === 'FST_PARTS_LIMIT')
    throw invalidInput('limit_exceeded', 'the input exceeds the import transfer bounds', 413);

  if (code === 'FST_FIELDS_LIMIT' || code === 'FST_PROTO_VIOLATION' || code === 'FST_INVALID_MULTIPART_CONTENT_TYPE')
    throw invalidInput('invalid_manifest', 'the multipart request does not match the import contract');
  throw error;
}

/** The space root or a folder the caller may create pages in; a page, a hidden folder and an absent one get one answer. */
async function checkTarget(request: FastifyRequest, manifest: MarkdownImportManifest): Promise<void> {
  await session.requireSpaceRole(request, manifest.targetSpace, 'editor');
  let path = '';

  if (manifest.targetPath) {
    try {
      path = checkOriginalPath(manifest.targetPath);
    } catch {
      throw invalidInput('reserved_destination', 'the destination is not a plain folder path');
    }

    if (reservedDestination(path)) throw invalidInput('reserved_destination', 'imports cannot target hidden, template or configuration folders');
  }

  if (!(await destinationNode(await actorFor(request.authUser!), manifest.targetSpace, path))) {
    throw invalidInput('invalid_destination', 'choose the space root or a folder in which you can create pages');
  }
}

const activeImport = async () =>
  Boolean(await queryOne("SELECT 1 FROM import_jobs WHERE job->>'sourceKind' = 'markdown' AND job->>'status' IN ('queued', 'running') LIMIT 1"));

const retryActor = (request: FastifyRequest) => (request.identity!.kind === 'session' ? 'person' : `token:${request.identity!.credentialId}`);

const previousJob = async (userId: string, actor: string, key: string) =>
  (await queryOne<{ id: string }>('SELECT id FROM import_jobs WHERE user_id = $1 AND retry_actor = $2 AND retry_key = $3', [userId, actor, key]))?.id;

const busy = () => invalidInput('busy', 'another Markdown import is running; try again when it has finished', 409);

/**
 * The job this actor already started with `key`, or null when this start may
 * go on; busy while another import runs. A job is committed before it can be
 * seen running, so the lookup after a busy answer finds a same-key job that
 * was admitted between the two reads. No queue wait: a held page commit must
 * not stall a start.
 */
async function sameKeyOrIdle(userId: string, actor: string, key: string): Promise<string | null> {
  const existing = await previousJob(userId, actor, key);

  if (existing) return existing;

  if (!(await activeImport())) return null;
  const admitted = await previousJob(userId, actor, key);

  if (admitted) return admitted;
  throw busy();
}

export function registerMarkdownImportRoutes(app: FastifyInstance): void {
  app.get('/api/import/markdown/destinations', async (request) => {
    const space = queryString(request.query, 'space');
    await session.requireSpaceRole(request, space, 'editor');

    return { destinations: await importDestinations(await actorFor(request.authUser!), space) };
  });

  app.post('/api/import/markdown', async (request, reply) => {
    assertNotDemo('Importing Markdown');
    session.requireWriteScope(request);
    const user = request.authUser!;

    const parts = request.parts({
      limits: { fileSize: ATTACHMENT_MAX_BYTES, files: MARKDOWN_IMPORT_LIMITS.entries + 1, fields: 2, fieldSize: 4 * 1024 * 1024 },
    });

    const deadline = setTimeout(() => request.raw.destroy(), MARKDOWN_IMPORT_LIMITS.transferMs);
    let release = () => {};

    let admitted = () => {};

    try {
      let manifest: MarkdownImportManifest | undefined;
      const files: InputFile[] = [];
      let archive: Buffer | undefined;
      const seen = new Set<string>();
      let received = 0;

      try {
        for await (const part of parts) {
          if (!manifest) {
            if (part.type !== 'field' || part.fieldname !== 'manifest' || part.valueTruncated)
              throw invalidInput('invalid_manifest', 'the first multipart field must be the manifest');
            let parsed: unknown;

            try {
              parsed = JSON.parse(String(part.value));
            } catch {
              throw invalidInput('invalid_manifest', 'the manifest is not JSON');
            }

            const checked = markdownImportManifestSchema.safeParse(parsed);

            if (!checked.success) throw invalidInput('invalid_manifest', 'the manifest does not match the import contract');
            manifest = checked.data;
            await checkTarget(request, manifest);

            if (manifest.kind === 'folder' && new Set(manifest.files.map((f) => f.field)).size !== manifest.files.length)
              throw invalidInput('invalid_manifest', 'the manifest repeats a file field');

            // A same-key start in this process waits for that holder's admission, then looks again.
            for (;;) {
              const previous = await sameKeyOrIdle(user.id, retryActor(request), manifest.retryKey);

              if (previous) {
                reply.status(201);

                return await getJob(previous);
              }

              const slot = reserveInput(`${user.id}\n${retryActor(request)}\n${manifest.retryKey}`);

              if (slot.kind === 'busy') throw busy();

              if (slot.kind === 'sameStart') {
                await slot.admitted;
                continue;
              }

              ({ release, admitted } = slot.reservation);
              break;
            }

            continue;
          }

          if (part.type === 'field') throw invalidInput('invalid_manifest', 'the request repeats a field');
          const bytes = await part.toBuffer();
          received += bytes.length;

          if (received > (manifest.kind === 'zip' ? MARKDOWN_IMPORT_LIMITS.zipBytes : MARKDOWN_IMPORT_LIMITS.inputBytes))
            throw invalidInput('limit_exceeded', 'the input exceeds the import transfer bounds', 413);

          if (manifest.kind === 'zip') {
            if (part.fieldname !== 'archive' || archive) throw invalidInput('invalid_manifest', 'zip input has exactly one archive part');
            archive = bytes;
          } else {
            const listed = manifest.files.find((f) => f.field === part.fieldname);

            if (!listed || seen.has(part.fieldname) || listed.size !== bytes.length)
              throw invalidInput('invalid_manifest', 'a file part is unknown, repeated or of another size than listed');
            seen.add(part.fieldname);
            files.push({ path: listed.path, bytes });
          }
        }
      } catch (error) {
        if (error instanceof ImportInputError) throw error;
        limitError(error);
      }

      if (!manifest) throw invalidInput('invalid_manifest', 'the manifest is missing');

      if (manifest.kind === 'folder' && seen.size !== manifest.files.length) throw invalidInput('invalid_manifest', 'a listed file part is missing');

      if (manifest.kind === 'zip' && !archive) throw invalidInput('invalid_manifest', 'the archive part is missing');
      const input = manifest.kind === 'zip' ? await readZip(archive!) : { files, directories: [] };
      const entries = buildManifest(input.files, input.directories);
      const job = newJob(randomUUID(), 'markdown', manifest.targetSpace);
      const actor = retryActor(request);
      const accepted = manifest;

      const previous = await store.transaction(async () => {
        // The session may have ended, or the token expired, while the input arrived.
        if (!(await credentialHolds(request.headers, request.identity!, 'write'))) throw new HttpError(401, 'authentication required');
        await checkTarget(request, accepted);
        // Another process may have admitted this retry key since the preflight lookup.
        const existing = await previousJob(user.id, actor, accepted.retryKey);

        if (existing) return existing;

        if (await activeImport()) throw busy();
        await insertJob(job, user.id, { actor, key: accepted.retryKey });

        return null;
      });

      // Same-key waiters can now find the job; the input stays reserved until the worker ends.
      admitted();

      if (previous) {
        reply.status(201);

        return await getJob(previous);
      }

      const headers = { ...request.headers };

      const caller: ImportCaller = {
        userId: user.id,
        kind: request.identity!.kind,
        credentialId: request.identity!.credentialId,
        reauthenticate: () => resolveIdentity(headers, 'rest'),
      };

      const holding = release;
      release = () => {};

      void runMarkdownImport(job.id, caller, { space: manifest.targetSpace, targetPath: manifest.targetPath, name: manifest.name }, entries).finally(holding);
      recordAudit(user.id, 'import.markdown.started', job.id, { targetSpace: manifest.targetSpace, kind: manifest.kind });
      reply.status(201);

      return projectJob(job);
    } catch (error) {
      if (error instanceof ImportInputError) return reply.status(error.status).send({ error: error.message, reasonCode: error.reasonCode });
      throw error;
    } finally {
      clearTimeout(deadline);
      release();
    }
  });
}
