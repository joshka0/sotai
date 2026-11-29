/** The page_text_backups retention writer, moved out of the room module. */
import { query } from '../db/pool.js';

/** How many backups one page keeps, and for how long (page_text_backups). */
const BACKUPS_PER_PAGE = 50;

const BACKUP_RETENTION = '30 days';

/**
 * Keeps `body` — a room's whole text, right before the server replaces all of
 * it — in page_text_backups. Never throws: a failed backup is logged, and the
 * caller's own operation goes on as it did before backups existed. Empty text
 * is not kept (nothing to lose).
 */
export async function backupRoomText(pageId: string, reason: string, body: string): Promise<void> {
  if (!body.trim()) return;

  try {
    await query('INSERT INTO page_text_backups (page_id, reason, body) VALUES ($1, $2, $3)', [pageId, reason, body]);
    await query(
      `DELETE FROM page_text_backups
        WHERE page_id = $1
          AND (created_at < now() - $2::interval
               OR id NOT IN (SELECT id FROM page_text_backups WHERE page_id = $1 ORDER BY created_at DESC, id DESC LIMIT $3))`,
      [pageId, BACKUP_RETENTION, BACKUPS_PER_PAGE],
    );
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error(`[collab] failed to back up the text of page ${pageId} before "${reason}":`, err);
  }
}


/** Deletes every page_text_backups row older than the retention period. Never throws. */
export async function pruneTextBackups(): Promise<void> {
  try {
    await query('DELETE FROM page_text_backups WHERE created_at < now() - $1::interval', [BACKUP_RETENTION]);
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[collab] failed to prune old page text backups:', err);
  }
}
