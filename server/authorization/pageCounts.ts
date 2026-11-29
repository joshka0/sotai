import type { User } from '../../shared/contracts.js';
import { query } from '../db/pool.js';
import { isAgentPath } from '../agentPath.js';
import { canAdministerSpace, isSystemUser } from '../auth/session.js';
import { lookup } from '../authz/kernel.js';
import { requestFor } from './identity.js';
import { current, external } from './store.js';

/** Batch the ID-based readablePageIds rule (F07), including its per-space .agent gate. No retained cache. */
export async function readablePageCounts(user: User, spaces: readonly string[]): Promise<Map<string, number>> {
  if (!spaces.length) return new Map();
  const { state, nodes } = await current();
  const req = await requestFor(isSystemUser(user) ? null : user);
  const answer = lookup(state, req, { $: 'Read' }, { $: 'PageType' }, { $: 'None' });

  if (answer.$ !== 'Results') return new Map();
  const granted = new Set(await Promise.all(answer.resources.map(n => external('node', n))));
  const readable = nodes.filter(node => !node.deleted && granted.has(node.id));
  const ordinary = readable.filter(node => !isAgentPath(node.path)).map(node => node.id);
  const agent = readable.filter(node => isAgentPath(node.path)).map(node => node.id);

  const administered = agent.length
    ? (await Promise.all(spaces.map(async space => await canAdministerSpace(user, space) ? space : undefined))).filter(space => space !== undefined)
    : [];

  const rows = await query<{ space_slug: string; count: string }>(
    `SELECT p.space_slug, count(*) AS count FROM pages_index p
     WHERE p.space_slug=ANY($1::text[]) AND
       (p.id=ANY($2::text[]) OR (p.id=ANY($3::text[]) AND p.space_slug=ANY($4::text[])))
     GROUP BY p.space_slug`, [spaces, ordinary, agent, administered]);

  return new Map(rows.map(row => [row.space_slug, Number(row.count)]));
}
