import type { AdminActivityItem } from '../../shared/adminActivity.js';
import { query } from '../db/pool.js';
import { activityCursor, activityCsvCell, SPACE_TARGET_ACTIONS, type ActivityQuery } from './rules.pure.js';

export async function readActivity(input: ActivityQuery, exporting = false) {
  const values: unknown[] = [];

  const bind = (value: unknown) => {
    values.push(value);

    return `$${values.length}`;
  };

  const clauses: string[] = [];

  if (input.actorId) clauses.push(`a.actor_id = ${bind(input.actorId)}`);

  if (input.action) clauses.push(`a.action = ${bind(input.action)}`);

  if (input.pageId) clauses.push(`a.target = ${bind(input.pageId)}`);

  if (input.space) {
    const space = bind(input.space);
    clauses.push(`((a.target = ${space} AND (a.action LIKE 'space.%' OR a.action = ANY(${bind(SPACE_TARGET_ACTIONS)}::text[]))) OR EXISTS
      (SELECT 1 FROM pages_index p WHERE p.id = a.target AND p.space_slug = ${space}))`);
  }

  if (input.from) clauses.push(`a.at >= ${bind(input.from)}::timestamptz`);

  if (input.toExclusive) clauses.push(`a.at < ${bind(input.toExclusive)}::timestamptz`);

  if (input.before) clauses.push(`(a.at, a.id) < (${bind(input.before.at)}::timestamptz, ${bind(input.before.id)}::bigint)`);

  const rows = await query<{
    id: string;
    at: string;
    actor_id: string | null;
    name: string | null;
    email: string | null;
    action: string;
    target: string | null;
    meta: Record<string, unknown> | null;
  }>(
    `SELECT a.id::text, to_char(a.at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS at,
      u.id AS actor_id, u.name, u.email, a.action, a.target, a.meta
    FROM audit_log a LEFT JOIN users u ON u.id = a.actor_id
    ${clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''}
    ORDER BY a.at DESC, a.id DESC ${exporting ? '' : `LIMIT ${bind(input.limit + 1)}`}`,
    values,
  );

  const more = !exporting && rows.length > input.limit;
  const selected = more ? rows.slice(0, input.limit) : rows;

  const items: AdminActivityItem[] = selected.map((row) => ({
    id: row.id,
    at: row.at,
    actor: row.actor_id ? { id: row.actor_id, name: row.name ?? '', email: row.email ?? '' } : null,
    action: row.action,
    target: row.target,
    meta: row.meta,
  }));

  const last = items.at(-1);

  return { items, nextCursor: more && last ? activityCursor(last.at, last.id) : null };
}

export function activityCsv(items: AdminActivityItem[]): string {
  return (
    [
      'id,at,actorId,actorName,actorEmail,action,target,meta',
      ...items.map((item) =>
        [
          item.id,
          item.at,
          item.actor?.id ?? '',
          item.actor?.name ?? '',
          item.actor?.email ?? '',
          item.action,
          item.target ?? '',
          item.meta === null ? '' : JSON.stringify(item.meta),
        ]
          .map(activityCsvCell)
          .join(','),
      ),
    ].join('\r\n') + '\r\n'
  );
}
