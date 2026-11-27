// Shared fixture for the share-node tests: attaches to the server that global-setup.ts started and
// offers the small helpers every file needs. Nothing here decides what the feature must do.
import { inject } from 'vitest';
import { Pool } from 'pg';
import { World, type Person, type Role, type Wire } from './world.ts';

export const ROLE_NUMBER: Record<Role | 'none', number> = { none: 0, viewer: 1, commenter: 2, editor: 3, manager: 4 };

export const ALL_ROLES: Role[] = ['viewer', 'commenter', 'editor', 'manager'];

let cached: World | undefined;

/** The world of this test file: the shared server, and a pool on its database. */
export function world(): World {
  if (cached) return cached;
  const { base, databaseUrl, admin } = inject('shareNode');
  const w = new World({ base, databaseUrl, pool: new Pool({ connectionString: databaseUrl, max: 4 }), stop: async () => undefined });
  w.admin = admin;
  cached = w;

  return w;
}

export interface Kit {
  w: World;
  space: string;
  /** Manages the whole space (cookie), holds a write token. */
  mgr: Person;
  /** The space as a second, unrelated space of the same manager. */
  otherSpace: string;
}

let kitPromise: Promise<Kit> | undefined;

export function kit(): Promise<Kit> {
  kitPromise ??= (async () => {
    const w = world();
    const mgr = await w.person('Manager');
    const space = await w.space(w.admin, 'Share space');
    await w.grant(space, 'user', mgr.id, 'manager');
    const otherSpace = await w.space(w.admin, 'Other space');

    return { w, space, mgr, otherSpace };
  })();

  return kitPromise;
}

/** The id and type of the stored node at `path` in `space`, from the server's own node table. */
export async function nodeAt(w: World, space: string, path: string): Promise<{ id: string; type: string } | undefined> {
  const row = (await w.pool.query('SELECT id, type FROM authorization_nodes WHERE space=$1 AND path=$2 AND NOT deleted', [space, path])).rows[0];

  return row;
}

/** A page for a test, in the space, under the given parent path ('' = space root). */
export async function newPage(k: Kit, title: string, parentPath = '') {
  return k.w.page(k.w.admin, k.space, parentPath, `${title} ${k.w.unique('')}`);
}

export const person = (email: string) => ({ email });

export const named = (username: string) => ({ username });

export const body = (node: { id: string } | { space: string; path: string }, people: unknown[], role: Role | 'none' | string) => ({ node, people, role });

/** What a request-level refusal looks like on REST: no per-person results, whatever the status. */
export function hasResults(wire: Wire): boolean { return Array.isArray(wire.body?.results); }

/** The role of each person on a node, through the real access check. */
export async function roleOf(w: World, who: Person, node: string): Promise<string> {
  const a = await w.access(who, node);

  return a.status === 200 ? String(a.role) : `status ${a.status}`;
}

/** The direct user grants on a node, as `external user id -> role number`. */
export async function directUserGrants(w: World, node: string): Promise<Record<string, number>> {
  const out: Record<string, number> = {};

  for (const g of await w.grantsOn(node)) if (g.relation?.$ === 'GrantUser') out[g.subject] = g.value;

  return out;
}

export async function directGrantFacts(w: World, node: string): Promise<string[]> {
  return (await w.grantsOn(node)).map((g) => `${g.relation?.$}:${g.subject}:${g.value}`).sort();
}

/** Every string inside an audit entry. */
const strings = (value: unknown): string[] => typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(strings) : [];

/** The `<owner> via token <name>` text of an audit entry, wherever the wire puts it. */
export const labelOf = (entry: unknown, tokenName: string) => strings(entry).find((s) => s.endsWith(` via token ${tokenName}`));
