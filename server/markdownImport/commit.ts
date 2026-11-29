/**
 * Publications of a Markdown import job. Each one is its own authorization
 * transaction that first resolves the initiating credential again and checks
 * editor authority on the destination: a revoked token or an ended session
 * stops the job, and a token never becomes its owner. A page writes its
 * attachment objects first, outside the queue and under the job deadline.
 * It then commits the attachment metadata, content, initial version, kernel
 * event, index rows, report entry and source-to-page map entry together,
 * after the kernel admitted CreatePage on its exact parent; a refusal there
 * stops the job. A refused page leaves its objects without metadata rows,
 * unreachable by /a (ADR 0007). The job follows its root folder by id and
 * never recreates it.
 */
import * as path from 'node:path';
import { ulid } from 'ulidx';
import type { Identity } from '../auth/identity.js';
import * as session from '../auth/session.js';
import { assetMetadata, publishAssetMetadata, storeAsset, type PreparedAsset } from '../assetPublish.js';
import { actorFor } from '../authorization/identity.js';
import { createFolder, parentFor } from '../authorization/resources.js';
import type * as T from '../authz/types.js';
import * as store from '../authorization/store.js';
import { normalizeFileStem } from '../content/naming.js';
import { indexNewTextPages } from '../content/newTextPages.js';
import { uniqueRelPath } from '../content/pagePath.js';
import { getPool, query, queryOne } from '../db/pool.js';
import { withSpaceLock } from '../db/redis.js';
import { mergeFrontmatter } from '../frontmatter.js';
import { setJob, type StoredImportJob } from '../importJobs.js';
import * as storage from '../storage.js';
import type { UploadAssetResponse } from '../../shared/contracts.js';
import { destinationNode } from './destination.js';
import { destinationPath } from './manifest.js';
import { PageFailure } from './text.js';

/** The initiating actor of a job, kept in memory only; `reauthenticate` resolves the original request's credential again. */
export interface ImportCaller { userId: string; kind: Identity['kind']; credentialId: string; reauthenticate: () => Promise<Identity | null> }

/** The initiating actor lost the right to publish: the job stops with `forbidden`. */
export class AuthorityLost extends Error {}

/** The import root was deleted or left its space: the job stops and never recreates it. */
export class DestinationLost extends Error {}

/** Kernel refusals of the actor's own commands stop the job; other errors keep their meaning. */
export async function asImporter<A>(work: () => Promise<A>): Promise<A> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof store.AuthorizationError) throw new AuthorityLost();
    throw error;
  }
}

/** The initiating caller, authenticated again: the same credential, with write scope and the editor role on the space. */
export async function importer(caller: ImportCaller, space: string): Promise<Identity> {
  const identity = await caller.reauthenticate();

  if (!identity || identity.user.id !== caller.userId || identity.kind !== caller.kind || identity.credentialId !== caller.credentialId) throw new AuthorityLost();

  if (identity.scopes !== undefined && !identity.scopes.includes('write')) throw new AuthorityLost();

  if (!session.roleAtLeast(await session.effectiveRole(identity.user, space), 'editor')) throw new AuthorityLost();

  return identity;
}

/** The job deadline: its signal and the time it fires. */
export interface Deadline { signal: AbortSignal; at: number }

/**
 * An authorization transaction that the job deadline bounds as a whole. Each
 * statement gets the time left, and when the deadline fires the running
 * statement is cancelled. The cancel is awaited before the transaction ends,
 * so it cannot reach the next user of this connection. The work checks the
 * signal between its steps.
 */
async function withinDeadline<A>(deadline: Deadline, work: () => Promise<A>): Promise<A> {
  return store.transaction(async () => {
    deadline.signal.throwIfAborted();
    await query(`SET LOCAL statement_timeout = ${Math.max(1, Math.ceil(deadline.at - Date.now()))}`);
    const { pid } = (await queryOne<{ pid: number }>('SELECT pg_backend_pid() AS pid'))!;
    let cancelling: Promise<unknown> = Promise.resolve();
    const cancel = () => { cancelling = getPool().query('SELECT pg_cancel_backend($1)', [pid]).catch(() => undefined); };

    deadline.signal.addEventListener('abort', cancel, { once: true });

    try {
      return await work();
    } finally {
      deadline.signal.removeEventListener('abort', cancel);
      await cancelling;
    }
  });
}

/** The fresh folder every import creates, under the space root or a folder; its path never collides. Returns its id. */
export async function createImportRoot(caller: ImportCaller, space: string, targetPath: string, name: string, deadline: Deadline): Promise<string> {
  return withinDeadline(deadline, async () => {
    const identity = await importer(caller, space);
    const actor = await actorFor(identity.user);
    const parent = await destinationNode(actor, space, targetPath);

    if (!parent) throw new DestinationLost();

    return (await asImporter(() => createFolder(actor, parent.id, name))).id;
  });
}

/** The job's root by identity: it follows a move inside the space. */
async function liveRoot(rootId: string, space: string): Promise<store.Node> {
  const root = await store.node(rootId);

  if (!root || root.deleted || root.space !== space || root.type !== 'folder') throw new DestinationLost();

  return root;
}

/**
 * One imported page. `attachments` holds the hashed bytes of the attachments
 * it needs that no earlier page published; `render` receives every result.
 */
export interface PageCommit {
  source: string; title: string; frontMatter?: string; cover?: string;
  attachments: Map<string, { asset: PreparedAsset; source?: string }>;
  render: (assets: (key: string) => UploadAssetResponse) => string;
}

/**
 * Creates one imported page with its new attachments and records it in the
 * job. `published` gains the new attachments only after the commit. The
 * deadline stops the object writes and bounds the whole transaction
 * (withinDeadline); the index writer indexes the page after the commit.
 */
export async function commitPage(caller: ImportCaller, job: StoredImportJob, space: string, rootId: string, page: PageCommit, published: Map<string, UploadAssetResponse>, deadline: Deadline): Promise<string> {
  const destination = destinationPath(page.source);
  let stem: string;

  try {
    stem = normalizeFileStem(path.posix.basename(destination).replace(/\.md$/i, ''));
  } catch {
    throw new PageFailure('invalid_name', 'the file name cannot be a page name');
  }

  const dir = path.posix.dirname(destination);

  for (const { asset } of page.attachments.values()) {
    try {
      await storeAsset(asset, deadline.signal);
    } catch (error) {
      if (deadline.signal.aborted) throw error;
      throw new PageFailure('attachment_failed', 'an attachment of this page could not be stored');
    }
  }

  let pushed: string | undefined;
  const added = new Map<string, UploadAssetResponse>();
  let attachments = 0, bytes = 0;
  const step = () => deadline.signal.throwIfAborted();

  return withinDeadline(deadline, async () => {
    const identity = await importer(caller, space);
    const actor: T.Actor = await actorFor(identity.user);
    const rootPath = (await liveRoot(rootId, space)).path;
    const parentPath = dir === '.' ? rootPath : `${rootPath}/${dir}`;
    let nat = 0;

    const parent = await asImporter(async () => {
      // parentFor may create folders; the page takes the next free node id after them.
      const found = await parentFor({ space, parentPath }, actor);
      nat = await store.fresh('node');
      await store.apply(actor, { $: 'CreatePage', parent: await store.id('node', found.id) });

      return found;
    });

    step();
    // Mode changes take the queue too (setSpaceAssetMode), so this mode holds until the commit.
    const mode = (await storage.getSpaceInfo(space))?.assetMode ?? 'store';

    for (const [key, { asset, source }] of page.attachments) {
      step();
      added.set(key, await publishAssetMetadata({ space, asset: assetMetadata(asset), mode, createdBy: identity.user.id }));

      if (source) { attachments += 1; bytes += asset.bytes.length; }
    }

    const assets = (key: string) => published.get(key) ?? added.get(key)!;
    const id = ulid();
    step();

    const relPath = await withSpaceLock(space, async () => {
      step();
      const rel = await uniqueRelPath(space, parentPath, stem, '.md');
      const text = mergeFrontmatter(page.frontMatter, { id, ...(page.cover ? { cover: assets(page.cover).url } : {}) }, page.render(assets));
      step();
      await indexNewTextPages(space, [{ id, relPath: rel, text, title: page.title }]);

      return rel;
    });

    step();
    await store.bind('node', id, nat);
    await store.saveNode({ id, parent: parent.id, type: 'page', space, path: relPath, name: page.title, deleted: false });
    job.report.imported.push({ id, title: page.title, url: `/s/${space}/p/${id}` });
    pushed = id;
    await setJob(job.id, { report: job.report, done: job.report.imported.length + job.report.failed.length, attachments: job.attachments + attachments, bytes: job.bytes + bytes });
    await query("UPDATE import_jobs SET state = jsonb_set(state, '{pages}', COALESCE(state->'pages', '{}') || jsonb_build_object($2::text, $3::text)) WHERE id = $1", [job.id, page.source, id]);
    step();

    return id;
  }).then((id) => {
    for (const [key, result] of added) published.set(key, result);
    job.attachments += attachments;
    job.bytes += bytes;

    return id;
  }, (error: unknown) => {
    // The transaction rolled back: the in-memory report must not keep the entry.
    if (pushed && job.report.imported.at(-1)?.id === pushed) job.report.imported.pop();
    throw error;
  });
}
