import { queryOne } from './db/pool.js';
import { badRequest } from './errors.js';

export async function htmlArtifactsEnabled(): Promise<boolean> {
  const row = await queryOne<{ html_artifacts_enabled: boolean }>('SELECT html_artifacts_enabled FROM instance_settings WHERE id=1');

  if (!row) throw new Error('instance_settings has no row: run the database migrations.');

  return row.html_artifacts_enabled;
}

export async function requireHtmlArtifactsEnabled(): Promise<void> {
  if (!await htmlArtifactsEnabled()) throw badRequest('HTML artifacts are disabled');
}

export async function artifactLastEditor(id: string): Promise<string | null> {
  const row = await queryOne<{ name: string | null }>(
    `SELECT u.name FROM page_versions v LEFT JOIN users u ON u.id=v.author_id
     WHERE v.page_id=$1 ORDER BY v.rev DESC LIMIT 1`, [id]);

  return row?.name ?? null;
}
