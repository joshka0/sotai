/** The synced users and groups in the kernel, as plan.ts reads them. */
import { query } from '../db/pool.js';
import { ENTRA_PROVIDER_ID } from '../auth/config.js';
import { syncedGroups, syncedUsers } from '../authorization/scimResources.js';
import * as S from '../authorization/store.js';
import { snapshot } from '../authz/replay.js';
import { flag } from '../authz/facts.js';
import type { Directory } from './directory.js';
import type { Known, KnownGroup, KnownUser } from './plan.js';

/**
 * Reads under the authorization lock, in one transaction: the kernel facts are the committed ones (a transaction
 * reloads a stale replica cache before it runs), and the SQL identities come from the same point in time. A run that
 * reads the cache of its own replica would miss a user that another pod provisioned (review R2).
 */
export const loadKnown = (directory: Directory): Promise<Known> => S.transaction(() => read(directory));

async function read(directory: Directory): Promise<Known> {
  const [users, groups] = await Promise.all([syncedUsers(), syncedGroups()]);
  // The two disable causes are independent (authz/users.ts): the sync reads and writes only its own.
  const { state, ids } = await S.current(), facts = snapshot(state);
  const nats = new Map(ids.filter(i => i.kind === 'user').map(i => [i.id, i.nat]));

  const known: KnownUser[] = users.map(u => ({
    id: u.id, oid: u.externalId?.toLowerCase() ?? null, email: u.userName, name: u.displayName,
    syncDisabled: flag(facts, { $: 'SyncDisabled' }, nats.get(u.id)!),
  }));

  const oidOf = new Map(known.map(u => [u.id, u.oid]));

  const knownGroups: KnownGroup[] = groups.map(g => ({
    key: g.id, name: g.displayName,
    members: new Set(g.members.map(m => m.type === 'Group' ? `group:${m.value}` : oidOf.get(m.value) ?? `user:${m.value}`)),
  }));

  const emails = [...new Set([...directory.users.values()].map(u => u.email).filter(Boolean))];

  const owners = emails.length
    ? await query<{ id: string; email: string }>('SELECT id, lower(email) AS email FROM users WHERE lower(email) = ANY($1::text[])', [emails])
    : [];

  // A Microsoft link binds an object id to a local account that is not a synced user (ADR 0028, linked accounts).
  const bound = await query<{ user_id: string; oid: string }>(
    'SELECT a.user_id, lower(a.account_id) AS oid FROM accounts a JOIN users u ON u.id = a.user_id WHERE a.provider_id = $1 AND NOT u.is_system', [ENTRA_PROVIDER_ID]);

  const linked = new Set(bound.flatMap(b => {
    const nat = nats.get(b.user_id);

    return nat !== undefined && !flag(facts, { $: 'SyncedUser' }, nat) && !flag(facts, { $: 'UserDeleted' }, nat) ? [b.oid] : [];
  }));

  return { users: known, groups: knownGroups, emailOwners: new Map(owners.map(o => [o.email, o.id])), linked };
}
