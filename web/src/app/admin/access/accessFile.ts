import { load } from 'js-yaml';
import type { AccessBatchChange, AccessMatrix } from '@shared/accessBatch';

export const fileRoles = ['viewer', 'commenter', 'editor', 'manager'] as const;

export type FileRole = typeof fileRoles[number];

/** One group role that the file changes on one space. `from` or `to` is null for an add or a removal. */
export interface AccessFileChange {
  space: string;
  spaceName: string;
  group: string;
  groupName: string;
  from: FileRole | null;
  to: FileRole | null;
}

export type AccessFilePlan = { errors: string[]; changes: AccessFileChange[] };

/**
 * Reads an access file and plans the group role changes it asks for. The file is the full truth for every
 * group it names, and only for those: a named group loses its role on each space the file does not list it
 * under. Groups the file does not name, users and agents are never changed. Group names match exactly.
 */
export function planAccessFile(text: string, matrix: AccessMatrix): AccessFilePlan {
  const errors: string[] = [];
  let doc: unknown;

  try { doc = load(text); }
  catch (e) { return { errors: [`The file is not valid YAML: ${e instanceof Error ? e.message.split('\n')[0] : String(e)}`], changes: [] }; }

  if (!isMap(doc) || Object.keys(doc).length !== 1 || !('spaces' in doc)) return { errors: ['The file must have one top-level key: spaces.'], changes: [] };
  const spaces = doc.spaces ?? {};

  if (!isMap(spaces)) return { errors: ['spaces must map space ids to roles.'], changes: [] };

  const groupsByName = new Map<string, string[]>();

  for (const g of matrix.groups) groupsByName.set(g.name, [...(groupsByName.get(g.name) ?? []), g.id]);
  const wanted = new Map<string, Map<string, FileRole>>(); // group id -> space id -> role
  const named = new Map<string, string>(); // group id -> name

  for (const [spaceId, roleMap] of Object.entries(spaces)) {
    if (!matrix.spaces.some(s => s.id === spaceId)) { errors.push(`spaces.${spaceId}: no space has this id.`); continue; }

    if (!isMap(roleMap)) { errors.push(`spaces.${spaceId}: must map roles to lists of group names.`); continue; }

    const seen = new Map<string, FileRole>();

    for (const [roleName, list] of Object.entries(roleMap)) {
      const where = `spaces.${spaceId}.${roleName}`;

      if (!(fileRoles as readonly string[]).includes(roleName)) { errors.push(`${where}: unknown role (use ${fileRoles.join(', ')}).`); continue; }

      if (!Array.isArray(list) || !list.every(n => typeof n === 'string')) { errors.push(`${where}: must be a list of group names.`); continue; }

      for (const name of list as string[]) {
        const ids = groupsByName.get(name) ?? [];

        if (ids.length === 0) { errors.push(`${where}: no group is named "${name}".`); continue; }

        if (ids.length > 1) { errors.push(`${where}: ${ids.length} groups are named "${name}".`); continue; }

        const earlier = seen.get(name);

        if (earlier && earlier !== roleName) { errors.push(`spaces.${spaceId}: "${name}" is under both ${earlier} and ${roleName}.`); continue; }

        seen.set(name, roleName as FileRole);
        named.set(ids[0], name);
        const bySpace = wanted.get(ids[0]) ?? new Map<string, FileRole>();
        bySpace.set(spaceId, roleName as FileRole);
        wanted.set(ids[0], bySpace);
      }
    }
  }

  if (errors.length > 0) return { errors, changes: [] };

  const changes: AccessFileChange[] = [];

  for (const space of matrix.spaces) {
    for (const [group, groupName] of named) {
      const from = space.grants.find(g => g.type === 'group' && g.id === group)?.role ?? null;
      const to = wanted.get(group)?.get(space.id) ?? null;

      if (from !== to) changes.push({ space: space.id, spaceName: space.name, group, groupName, from, to });
    }
  }

  return { errors, changes };
}

/** The batch the access page sends for a plan: one change per row, role `none` for a removal. */
export function batchOf(changes: AccessFileChange[]): AccessBatchChange[] {
  return changes.map(c => ({ space: c.space, subject: { type: 'group', id: c.group }, role: c.to ?? 'none' }));
}

function isMap(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
