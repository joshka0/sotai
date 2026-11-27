/**
 * Sync user writes (INTENT rules 95 to 104), without a transport. A new Entra
 * object id with the work email of a local account converts that account
 * (rules 96, 99, 100); otherwise it provisions a new synced user (rule 95).
 * The first Microsoft sign-in with that object id then opens the same account
 * (rule 98): Better Auth finds the Entra account row written here.
 *
 * Every write runs as the kernel actor `Sync`. Callers: the SCIM routes
 * (scimUsers.ts) and the Graph reconciler (server/entraSync).
 */
import { snapshot } from '../authz/replay.js';
import { flag } from '../authz/facts.js';
import { active as isActive } from '../authz/subjects.js';
import { ENTRA_PROVIDER_ID } from '../auth/config.js';
import { endAllSessions, endBrowserSessions } from '../auth/accounts.js';
import * as users from '../auth/store.js';
import type { User } from '../../shared/contracts.js';
import { query, queryOne } from '../db/pool.js';
import { removeUser, removeUserWrites, type Removal } from './removeUser.js';
import { updateUser } from './routes.js';
import * as S from './store.js';
import { SyncConflict, syncAudit, type Via } from './syncCommon.js';

/** A person as the directory describes them: the Entra object id, the work email (lower case), a display name. */
export interface SyncIdentity { oid: string; email: string; name: string; active: boolean }

async function bindEntraAccount(userId: string, oid: string): Promise<void> {
  const row = await queryOne<{ id: string }>(
    `INSERT INTO accounts (account_id, provider_id, user_id, created_at, updated_at) VALUES ($1, $2, $3, now(), now())
     ON CONFLICT (provider_id, account_id) DO NOTHING RETURNING id`, [oid, ENTRA_PROVIDER_ID, userId]);

  if (!row) throw new SyncConflict('A user with this externalId already exists.');
}

/** The Sotai user id bound to an Entra object id, if any. */
export async function userIdOfOid(oid: string): Promise<string | undefined> {
  return (await queryOne<{ user_id: string }>('SELECT user_id FROM accounts WHERE provider_id = $1 AND account_id = $2', [ENTRA_PROVIDER_ID, oid]))?.user_id;
}

/** Rule 95: a new synced user with the identity's name and email, bound to its object id. Runs inside an authorization transaction. */
export async function provisionUser(who: SyncIdentity): Promise<string> {
  const user = await users.createUser({ email: who.email, name: who.name, isAdmin: false });
  const nat = await S.allocate('user', user.id);
  await S.apply({ $: 'Sync' }, { $: 'ProvisionUser', user: nat, active: who.active });
  await users.updateUser(user.id, { disabled: !isActive(snapshot((await S.current()).state), nat) });
  await bindEntraAccount(user.id, who.oid);

  return user.id;
}

/** Rules 96, 100, 101: the account keeps its id, grants and history; its password and browser sessions end. */
export async function convertUser(user: User, oid: string, active: boolean, via: Via): Promise<string> {
  const nat = await S.id('user', user.id);

  if (flag(snapshot((await S.current()).state), { $: 'SyncedUser' }, nat)) {
    throw new SyncConflict('A synced user with this work email already exists under another externalId.');
  }

  await S.apply({ $: 'Sync' }, { $: 'ConvertUser', user: nat });

  if (!active) await S.apply({ $: 'Sync' }, { $: 'DisableUser', user: nat });
  await query(`DELETE FROM accounts WHERE user_id = $1 AND provider_id = 'credential'`, [user.id]);
  // A locally disabled account stays disabled: conversion does not enable it.
  await query('UPDATE users SET password_hash = NULL, disabled = $2, updated_at = now() WHERE id = $1', [user.id, !isActive(snapshot((await S.current()).state), nat)]);
  await bindEntraAccount(user.id, oid);
  await query(`INSERT INTO audit_log (actor_id, action, target, meta) VALUES (NULL, 'user.converted', $1, $2)`, [user.id, syncAudit(via, { externalId: oid })]);
  const disabled = !isActive(snapshot((await S.current()).state), nat);
  S.afterCommit(() => { void (disabled ? endAllSessions(user.id) : endBrowserSessions(user.id)); });

  return user.id;
}

/** Converts the local account that holds the work email, or provisions a new user. A bound object id is a conflict. */
export async function joinUser(who: SyncIdentity, via: Via): Promise<string> {
  return S.transaction(async () => {
    const existing = await users.findUserByEmail(who.email);

    return existing ? convertUser(existing, who.oid, who.active, via) : provisionUser(who);
  });
}

export type Joined = { userId: string; how: 'provisioned' | 'converted' | 'bound' };

/**
 * `joinUser` for a caller that may race the first sign-in of the same object
 * id (spec F): under the authorization lock, an account already bound to the
 * object id is the winner's user and is reused, not created again.
 */
export async function ensureUser(who: SyncIdentity, via: Via): Promise<Joined> {
  return S.transaction(async () => {
    const bound = await userIdOfOid(who.oid);

    if (bound) return { userId: bound, how: 'bound' as const };
    const existing = await users.findUserByEmail(who.email);

    if (!existing) return { userId: await provisionUser(who), how: 'provisioned' as const };
    // The directory's name and email apply in the same run, so a second run has nothing left to update.
    const userId = await convertUser(existing, who.oid, who.active, via);
    await updateProfile(userId, { name: who.name !== existing.name ? who.name : undefined, email: who.email !== existing.email ? who.email : undefined });

    return { userId, how: 'converted' as const };
  });
}

/** Enable (`active`) or disable a user; the kernel also ends the sessions of a disabled one. */
export async function setActive(userId: string, active: boolean): Promise<void> {
  await updateUser({ $: 'Sync' }, userId, { disabled: !active });
}

/** Sync changes profile fields of synced users only, as the kernel limits its other commands. Runs inside an authorization transaction. */
export async function updateProfile(userId: string, patch: { name?: string; email?: string }): Promise<void> {
  if ((patch.name !== undefined || patch.email !== undefined) && !(await isSyncedUser(userId))) S.invalid();

  if (patch.name !== undefined) await users.updateUser(userId, { name: patch.name });

  if (patch.email !== undefined) {
    const holder = await users.findUserByEmail(patch.email);

    if (holder && holder.id !== userId) throw new SyncConflict('Another account has this work email.');
    await query('UPDATE users SET email = $2, updated_at = now() WHERE id = $1', [userId, patch.email]);
  }
}

async function isSyncedUser(userId: string): Promise<boolean> {
  const nat = await S.id('user', userId);

  if (nat === S.UNKNOWN) return false;
  const facts = snapshot((await S.current()).state);

  return flag(facts, { $: 'SyncedUser' }, nat) && !flag(facts, { $: 'UserDeleted' }, nat);
}

export async function deleteUser(userId: string, via: Via): Promise<void> {
  await removeUser({ $: 'Sync' }, userId, false, via);
}

/** `deleteUser` for a caller with an authorization transaction open: await `cleanup` after the commit (removeUser.ts). */
export function deleteUserWrites(userId: string, via: Via): Promise<Removal> {
  return removeUserWrites({ $: 'Sync' }, userId, false, via);
}
