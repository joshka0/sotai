import { query, queryOne } from './db/pool.js';

const CONFLUENCE_MAP_FILE = '.confluence-map.json';

export async function readConfluenceMap(spaceSlug: string): Promise<Record<string, string>> {
  try {
    const row = await queryOne<{content:string}>('SELECT content FROM space_settings WHERE space_slug=$1 AND name=$2',[spaceSlug,CONFLUENCE_MAP_FILE]);

    if (!row) return {};
    const raw = row.content;
    const parsed: unknown = JSON.parse(raw);

    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return Object.fromEntries(Object.entries(parsed as Record<string, unknown>).filter(([, v]) => typeof v === 'string')) as Record<string, string>;
    }
  } catch {
    /* no map yet, or unreadable — same as empty */
  }

  return {};
}

export async function mergeConfluenceMap(spaceSlug: string, entries: Record<string, string>): Promise<void> {
  if (Object.keys(entries).length === 0) return;
  const current = await readConfluenceMap(spaceSlug);
  const merged = { ...current, ...entries };
  const sorted = Object.fromEntries(Object.entries(merged).sort(([a], [b]) => a.localeCompare(b)));
  await query(`INSERT INTO space_settings(space_slug,name,content) VALUES($1,$2,$3) ON CONFLICT(space_slug,name) DO UPDATE SET content=EXCLUDED.content`,[spaceSlug,CONFLUENCE_MAP_FILE,JSON.stringify(sorted,null,1)+'\n']);
}

