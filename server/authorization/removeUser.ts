import { z } from 'zod';
import { cancelRemovedUserRuns } from '../assistant/runs.js';
import type { Actor } from '../authz/types.js';
import { snapshot } from '../authz/replay.js';
import { flag } from '../authz/facts.js';
import { admin } from '../authz/subjects.js';
import { query, queryOne } from '../db/pool.js';
import { closeUserConnections } from '../auth/liveConnections.js';
import { assertNotDemo } from '../demo.js';
import { refreshRemovedUserTimers } from '../pageTimerRoutes.js';
import * as S from './store.js';
import { syncAudit, type Via } from './syncCommon.js';

/**
 * Removes the user and waits until the user's assistant work has stopped, or fails with the bounded shutdown error
 * (503 after 10 seconds). `via` names the transport of a `Sync` removal for its audit row; a person's removal has none.
 */
export async function removeUser(actor: Actor, userId: string, confirmSelfRemoval = false, via?: Via): Promise<void> {
  if (S.transactionClient()) throw new Error('removeUser opens its own transaction. Inside one, call removeUserWrites and await its cleanup after the commit.');
  const { cleanup } = await S.transaction(() => removeUserWrites(actor, userId, confirmSelfRemoval, via));
  await cleanup;
}

/** `cleanup` is wrapped, not returned bare: an async function would wait for it before the transaction could commit. */
export interface Removal { cleanup: Promise<void> }

/**
 * The writes of a removal, for a caller that has an authorization transaction open (a Graph run checks its generation
 * in the same one). The returned cleanup starts when that transaction commits: it settles when the user's assistant
 * work has stopped and rejects with the shutdown error. Await it after the commit, never inside the transaction.
 */
export async function removeUserWrites(actor: Actor, userId: string, confirmSelfRemoval = false, via?: Via): Promise<Removal> {
  assertNotDemo('Removing users');

  if (actor.$ === 'Sync' && !via) throw new Error('A Sync removal needs the transport that ran it.');
  const facts = snapshot((await S.current()).state);

  if (actor.$ !== 'Sync' && (actor.$ !== 'Person' || !admin(facts, actor.id))) {
    throw new S.AuthorizationError(403, 'forbidden');
  }

  if (!z.uuid().safeParse(userId).success) S.invalid();

  const user = await queryOne<{ id: string; email: string; is_system: boolean }>(
    'SELECT id,email,is_system FROM users WHERE id::text=$1 FOR UPDATE', [userId],
  );

  if (!user || user.is_system) S.missing();
  const nat = await S.id('user', user.id);

  if (flag(facts, { $: 'UserDeleted' }, nat)) return { cleanup: Promise.resolve() };

  if (actor.$ === 'Person' && actor.id === nat && !confirmSelfRemoval) {
    throw new S.AuthorizationError(409, 'confirm_self_removal');
  }

  await S.apply(actor, { $: 'DeleteUser', user: nat });
  await deletePersonalData(user.id, user.email);
  await query(`UPDATE users SET name='Former member',email='removed-' || id::text || '@invalid',
    username=NULL,image=NULL,password_hash=NULL,google_sub=NULL,lang=NULL,dismissed_hints='{}',
    disabled=true,is_admin=false,email_verified=false,updated_at=now() WHERE id=$1`, [user.id]);
  await query('INSERT INTO audit_log(actor_id,action,target,meta) VALUES ($1,\'user.removed\',$2,$3)', [
    actor.$ === 'Person' ? await S.external('user', actor.id) : null,
    user.id, actor.$ === 'Sync' ? syncAudit(via!) : null,
  ]);

  const cleanup = new Promise<void>((resolve, reject) => S.afterCommit(() => {
    cancelRemovedUserRuns(user.id).then(resolve, reject);
    closeUserConnections(user.id);
    void refreshRemovedUserTimers(user.id);
  }));

  // The caller awaits the cleanup; this only keeps a rejection that comes before that await from being unhandled.
  cleanup.catch(() => {});

  return { cleanup };
}

async function deletePersonalData(userId: string, email: string): Promise<void> {
  // Better Auth stores reset tokens as a user id and OAuth codes as JSON with userId.
  await query(`DELETE FROM verifications WHERE lower(identifier)=lower($2) OR value=$1
    OR CASE WHEN pg_input_is_valid(value,'jsonb') THEN
      value::jsonb->>'userId'=$1 OR lower(value::jsonb->>'email')=lower($2)
      ELSE false END`, [userId, email]);
  await query('DELETE FROM api_keys WHERE reference_id=$1', [userId]);
  // Transfer lock order (ADR 0019): the user's reservation row before their session rows.
  await query('DELETE FROM asset_upload_reservations WHERE scope=$1', [`user:${userId}`]);

  // Conversation messages and OAuth client resources cascade from their parent.
  for (const table of [
    'sessions', 'accounts', 'oauth_access_tokens', 'oauth_refresh_tokens', 'oauth_consents', 'oauth_clients',
    'ai_message_feedback', 'ai_conversation_surveys', 'ai_unanswered_questions', 'ai_runs', 'ai_conversations',
    'git_credentials', 'confluence_credentials', 'user_assistant_settings', 'notifications',
    'stars', 'saved_searches', 'page_access_grants', 'space_members',
    // MCP transfer staging: private bytes and the credential binding. Chunks cascade; completed attachments stay.
    'asset_upload_sessions',
  ]) await query(`DELETE FROM ${table} WHERE user_id=$1`, [userId]);
  await query('DELETE FROM access_requests WHERE requester_user_id=$1', [userId]);
  await query('DELETE FROM share_links WHERE created_by=$1', [userId]);
  await query('DELETE FROM invites WHERE created_by=$1', [userId]);
}
