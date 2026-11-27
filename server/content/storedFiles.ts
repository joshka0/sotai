import { getAsset } from '../assets.js';
import { queryOne } from '../db/pool.js';
import { notFound } from '../errors.js';

/** Reads a page or a tree attachment after its caller has checked access. */
export async function readStoredFile(space: string, path: string): Promise<Buffer> {
  const page = await queryOne<{ body: string; blob_sha256: string | null }>(
    `SELECT c.body, c.blob_sha256 FROM page_content c JOIN pages_index p ON p.id=c.page_id
     WHERE p.space_slug=$1 AND p.path=$2 AND NOT c.deleted AND p.kind <> 'artifact'`, [space, path]);

  if (page && !page.blob_sha256) return Buffer.from(page.body);

  const file = page ?? await queryOne<{ blob_sha256: string | null }>(
    'SELECT sha256 AS blob_sha256 FROM space_files WHERE space_slug=$1 AND path=$2 AND NOT deleted', [space, path]);

  const asset = file?.blob_sha256 ? await getAsset(file.blob_sha256) : null;

  if (!asset) throw notFound('file');

  return asset.data;
}
