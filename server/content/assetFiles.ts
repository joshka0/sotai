import type { SpaceAssetMode } from '../../shared/contracts.js';
import * as authorization from '../authorization/store.js';
import { query } from '../db/pool.js';
import { notFound } from '../errors.js';

/**
 * Where NEW uploads of a space go; server/assetPublish.ts publishes in either
 * mode. The change takes the authorization queue, as every publication does,
 * so a publication that read the mode in its transaction commits in that mode
 * before the change, or reads the new mode after it.
 */
export async function setSpaceAssetMode(space: string, assetMode: SpaceAssetMode): Promise<void> {
  const rows = await authorization.transaction(() => query<{ slug: string }>('UPDATE spaces SET asset_mode = $2 WHERE slug = $1 RETURNING slug', [space, assetMode]));

  if (rows.length === 0) throw notFound('space');
}
