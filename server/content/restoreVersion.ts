import { transaction, transactionDb } from '../authorization/store.js';
import { queryOne } from '../db/pool.js';
/**
 * Restore a page to an earlier `page_versions` revision (ADR 0007, rule 6). The
 * version is the WHOLE body: frontmatter, metadata and own properties included
 * (rule 19). Each kind restores it through one locked transition with an
 * explicit version, also when the result equals the committed body (finding 15),
 * and the replacement reaches a live room through the kind's own live-aware
 * write so text a PUT/restore removes never comes back from a later flush
 * (rules 8, 13). The routes call this after their own permission check.
 */
import type { SavedPageMeta } from '../../shared/contracts.js';
import { savedMeta } from './savedPage.js';
import { restoreBoardBody, restoreDocBody, restoreTableBody } from './restoreRoom.js';
import { badRequest } from '../errors.js';
import * as storage from '../storage.js';
import { readPageVersion } from './history.js';

export async function restoreVersion(id: string, rev: number): Promise<SavedPageMeta> {
  const held = await transaction(async () => {
  const entry = await storage.requireEntry(id);
  const version = await queryOne<{body:string;properties:string}>('SELECT body,properties FROM page_versions WHERE page_id=$1 AND rev=$2',[id,rev]);
  const whole = version?.body;

  if (whole === undefined) throw badRequest('revision not found');

  const db = transactionDb();

  if (entry.kind === 'base') await (await import('./derivedWrites.js')).restoreBaseWhole(db, id, whole, version!.properties);
  else if (entry.kind === 'board') await restoreBoardBody(db, id, whole, version!.properties);
  else if (entry.kind === 'table') await restoreTableBody(db, id, whole);
  else if (entry.kind === 'form') await (await import('./derivedWrites.js')).restoreFormWhole(db, id, whole);
  else await restoreDocBody(db, id, whole);

  return storage.toPageMeta(entry);
  });

  // The transaction indexed the restored page once its queue was released (ADR 0025 R6).
  return savedMeta(id, held);
}
