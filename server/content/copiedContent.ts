import type { PoolClient } from 'pg';
import type { PageIndexEntry } from '../storage.js';
import { queryOne } from '../db/pool.js';
import { notFound } from '../errors.js';
import { requireHtmlArtifactsEnabled } from '../htmlArtifactSettings.js';

interface CopyContent {
  body: string;
  ydoc: Buffer | null;
  ydoc_ahead: boolean;
  blob_sha256: string | null;
  artifact_sha256: string | null;
  properties: string;
}

export async function readCopyContent(entry: PageIndexEntry): Promise<CopyContent> {
  if (entry.kind === 'artifact') await requireHtmlArtifactsEnabled();

  const row = await queryOne<CopyContent>(
    'SELECT body,ydoc,ydoc_ahead,blob_sha256,artifact_sha256,properties FROM page_content WHERE page_id=$1 AND NOT deleted FOR UPDATE', [entry.id]);

  if (!row) throw notFound('page');

  return row;
}

export async function insertCopyContent(db: Pick<PoolClient, 'query'>, id: string, space: string, path: string, body: string, row: CopyContent): Promise<void> {
  await db.query(`INSERT INTO page_content (page_id,space_slug,path,body,rev,blob_sha256,properties,artifact_sha256) VALUES($1,$2,$3,$4,1,$5,$6,$7)`, [id,space,path,body,row.blob_sha256,row.properties,row.artifact_sha256]);
}
