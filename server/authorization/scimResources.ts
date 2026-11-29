/**
 * The SCIM resources that Sync manages, as the Entra provisioning service
 * reads them: synced users (`SyncedUser`, never local accounts) and synced
 * groups. A user's SCIM `id` is the Sotai user id; its `externalId` is the
 * Entra object id (`oid`) of its Microsoft account. A group's `id` and
 * `externalId` are the key that Entra created it with.
 */
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import { snapshot } from '../authz/replay.js';
import { flag } from '../authz/facts.js';
import { active } from '../authz/subjects.js';
import { members } from '../authz/group-views.js';
import { groupExists } from '../authz/subjects.js';
import { ENTRA_PROVIDER_ID } from '../auth/config.js';
import { query } from '../db/pool.js';
import { HttpError } from '../errors.js';
import * as S from './store.js';

export const SCHEMA = {
  user: 'urn:ietf:params:scim:schemas:core:2.0:User',
  group: 'urn:ietf:params:scim:schemas:core:2.0:Group',
  list: 'urn:ietf:params:scim:api:messages:2.0:ListResponse',
  error: 'urn:ietf:params:scim:api:messages:2.0:Error',
};

export interface ScimUser { schemas: string[]; id: string; externalId?: string; userName: string; displayName: string; active: boolean; emails: { value: string; type: 'work'; primary: true }[]; meta: { resourceType: 'User'; created: string } }

export interface ScimGroup { schemas: string[]; id: string; externalId: string; displayName: string; members: { value: string; type: 'User' | 'Group' }[]; meta: { resourceType: 'Group' } }

export class ScimError extends HttpError {
  constructor(status: number, readonly scimType: string | undefined, detail: string) { super(status, detail); }
}

export function params(r: FastifyRequest): Record<string, string> { return r.params as Record<string, string>; }

export function parse<A>(schema: z.ZodType<A>, value: unknown): A {
  const result = schema.safeParse(value);

  if (!result.success) throw new ScimError(400, 'invalidValue', result.error.issues.map(i => `${i.path.join('.') || 'body'}: ${i.message}`).join('; '));

  return result.data;
}

/** Entra sends PATCH `op` as Add, Replace and Remove (RFC 7644 makes it case-insensitive). */
export const op = z.string().transform(s => s.toLowerCase()).pipe(z.enum(['add', 'replace', 'remove']));

/** Entra sends `active` as a boolean, or without the aadOptscim062020 flag as the string "True" or "False". */
export const bool = z.union([z.boolean(), z.enum(['True', 'False', 'true', 'false']).transform(s => s.toLowerCase() === 'true')]);

export async function syncedUsers(): Promise<ScimUser[]> {
  const { state, ids } = await S.current(), facts = snapshot(state);

  const rows = await query<{ id: string; email: string; name: string; created_at: Date; oid: string | null }>(
    `SELECT u.id, u.email, u.name, u.created_at, a.account_id AS oid
       FROM users u LEFT JOIN accounts a ON a.user_id = u.id AND a.provider_id = $1
      WHERE NOT u.is_system ORDER BY u.created_at, u.id`, [ENTRA_PROVIDER_ID]);

  const nats = new Map(ids.filter(i => i.kind === 'user').map(i => [i.id, i.nat]));

  return rows.flatMap(row => {
    const nat = nats.get(row.id);

    if (nat === undefined || !flag(facts, { $: 'SyncedUser' }, nat) || flag(facts, { $: 'UserDeleted' }, nat)) return [];

    return [{
      schemas: [SCHEMA.user], id: row.id, ...(row.oid ? { externalId: row.oid } : {}),
      userName: row.email, displayName: row.name, active: active(facts, nat),
      emails: [{ value: row.email, type: 'work', primary: true }],
      meta: { resourceType: 'User', created: new Date(row.created_at).toISOString() },
    }];
  });
}

export async function syncedUser(id: string): Promise<ScimUser> {
  const user = (await syncedUsers()).find(u => u.id === id);

  if (!user) throw new ScimError(404, undefined, 'User not found.');

  return user;
}

/**
 * On /scim/v2 an unknown or removed target answers 404, which Entra treats as
 * already gone (operator decision 2026-10-29). An existing local account or
 * group still reaches the kernel, which refuses it as Invalid.
 */
export async function assertUserExists(id: string): Promise<void> {
  const nat = await S.id('user', id), facts = snapshot((await S.current()).state);

  if (nat === S.UNKNOWN || !flag(facts, { $: 'KnownUser' }, nat) || flag(facts, { $: 'UserDeleted' }, nat)) throw new ScimError(404, undefined, 'User not found.');
}

export async function assertGroupExists(key: string): Promise<void> {
  const nat = await S.id('group', key);

  if (nat === S.UNKNOWN || !groupExists(snapshot((await S.current()).state), nat)) throw new ScimError(404, undefined, 'Group not found.');
}

export async function syncedGroups(): Promise<ScimGroup[]> {
  const { state, ids } = await S.current(), facts = snapshot(state);
  const external = (kind: 'user' | 'group', nat: number) => ids.find(i => i.kind === kind && i.nat === nat)?.id;

  return ids.filter(i => i.kind === 'group' && flag(facts, { $: 'SyncedGroup' }, i.nat)).sort((a, b) => a.nat - b.nat).map(i => ({
    schemas: [SCHEMA.group], id: i.id, externalId: i.id,
    displayName: typeof i.metadata.displayName === 'string' ? i.metadata.displayName : i.id,
    members: members(facts, facts, i.nat).flatMap(m => {
      const type = m.relation.$ === 'MemberGroup' ? 'Group' as const : 'User' as const;
      const value = external(type === 'Group' ? 'group' : 'user', m.subject);

      return value === undefined ? [] : [{ value, type }];
    }),
    meta: { resourceType: 'Group' },
  }));
}

/** RFC 7644 3.4.2.5: Entra asks for groups with `excludedAttributes=members`. */
export function withoutMembers(group: ScimGroup): Omit<ScimGroup, 'members'> {
  const { members: _, ...rest } = group;

  return rest;
}

export async function syncedGroup(key: string): Promise<ScimGroup> {
  const group = (await syncedGroups()).find(g => g.id === key);

  if (!group) throw new ScimError(404, undefined, 'Group not found.');

  return group;
}
