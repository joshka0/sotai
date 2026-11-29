import type { Stars } from '../../shared/contracts.js';
import { query } from '../db/pool.js';
import { withPersonalDataWrite } from './personalData.js';

export async function getStars(userId: string): Promise<Stars> {
  // ORDER BY created_at, then a plain .filter() per kind below — .filter() preserves
  // the relative order of whatever passes it, so each of the three arrays comes out
  // in the user's own insertion order (matters for emojis: it's a personal, ordered
  // favorites bar, not a set).
  const rows = await query<{ kind: 'space' | 'page' | 'emoji'; key: string }>('SELECT kind, key FROM stars WHERE user_id = $1 ORDER BY created_at', [
    userId,
  ]);

  return {
    spaces: rows.filter((r) => r.kind === 'space').map((r) => r.key),
    pages: rows.filter((r) => r.kind === 'page').map((r) => r.key),
    emojis: rows.filter((r) => r.kind === 'emoji').map((r) => r.key),
  };
}

async function setStar(userId: string, kind: 'space' | 'page' | 'emoji', key: string, starred: boolean): Promise<Stars> {
  return withPersonalDataWrite(userId, async () => {
    if (starred) {
      await query('INSERT INTO stars (user_id, kind, key) VALUES ($1, $2, $3) ON CONFLICT (user_id, kind, key) DO NOTHING', [userId, kind, key]);
    } else {
      await query('DELETE FROM stars WHERE user_id = $1 AND kind = $2 AND key = $3', [userId, kind, key]);
    }

    return getStars(userId);
  });
}

export function setSpaceStar(userId: string, slug: string, starred: boolean): Promise<Stars> {
  return setStar(userId, 'space', slug, starred);
}

export function setPageStar(userId: string, pageId: string, starred: boolean): Promise<Stars> {
  return setStar(userId, 'page', pageId, starred);
}

export function setEmojiStar(userId: string, emoji: string, starred: boolean): Promise<Stars> {
  return setStar(userId, 'emoji', emoji, starred);
}

