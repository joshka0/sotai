/**
 * Entra group memberships at a plain first Microsoft sign-in (ADR 0043, extends ADR 0028).
 *
 * A person whose first Microsoft sign-in comes before the run that includes them gets an account with no synced-group
 * membership. After the sign-in's authorization transaction commits, this step reads the person's groups from Graph
 * and adds them to the live synced groups among them, as kernel actor `Sync`. It only adds: the run still creates,
 * renames and deletes groups and removes members.
 *
 * Order (the TLA+ model, verify-entra-sync, SigninGen, SigninRead, SigninAdd):
 *  1. read the run generation, outside any transaction;
 *  2. read `transitiveMemberOf` from Graph under one 3-second budget, no retry, outside every transaction and lock;
 *  3. one authorization transaction per kept group: stop when the generation changed, else add the person unless
 *     they already are a member.
 * Any failure stops the step and changes nothing of the sign-in; the next run heals the memberships. One log line,
 * counts only.
 */
import { z } from 'zod';
import { authConfig } from '../auth/config.js';
import type { SignupState } from '../auth/signupState.js';
import * as S from '../authorization/store.js';
import { addMember } from '../authorization/syncGroups.js';
import { syncAudit } from '../authorization/syncCommon.js';
import { flag, has } from '../authz/facts.js';
import { snapshot } from '../authz/replay.js';
import type * as T from '../authz/types.js';
import { query } from '../db/pool.js';
import { connectGraph } from './graphClient.js';
import { assertGeneration, readGeneration, Superseded } from './runStore.js';

/** The read budget, the same as the sign-in email proof (graphEmailProofs.ts). */
export const SIGNIN_GROUPS_BUDGET_MS = 3000;

export interface FirstSignIn { userId: string; objectId: string; tenant: string }

/**
 * The person whose plain first Microsoft sign-in this request completed, when the step applies: the request created
 * a user the kernel marks synced (no invitation, no bootstrap) and signed that user in, Entra is configured, the sync
 * schedule is on, and the identity comes from the sync tenant. Not a later sign-in, an invited first sign-in or a
 * Microsoft link (ADR 0043).
 */
export function firstSignIn(signup: SignupState, status: number): FirstSignIn | undefined {
  const entra = authConfig().entra;

  if (!entra || entra.syncIntervalMinutes === 0) return undefined;
  const created = signup.createdUser;

  if (status >= 400 || !signup.microsoft || !created?.synced) return undefined;

  if (signup.signedInUser !== created.id || signup.linkedUser !== created.id) return undefined;

  if (signup.microsoft.tenant !== entra.tenantIds[0]) return undefined;

  return { userId: created.id, objectId: signup.microsoft.objectId, tenant: signup.microsoft.tenant };
}

const groupSchema = z.object({ id: z.string().min(1) });

const groupsPath = (oid: string) => `/users/${encodeURIComponent(oid)}/transitiveMemberOf/microsoft.graph.group?$count=true&$select=id`;

type Failure = 'graph' | 'timeout' | 'superseded' | 'refused' | 'database';

export interface SigninGroupsResult { added: number; skipped: number; failed?: Failure }

/** True when `key` is bound to a synced group that is not deleted. A retired binding has the kind `group-retired`. */
function liveSynced(facts: T.Fact[], nat: number): boolean {
  return nat !== S.UNKNOWN && flag(facts, { $: 'SyncedGroup' }, nat) && !flag(facts, { $: 'GroupDeleted' }, nat);
}

/** Runs after the sign-in's transaction commits. Never throws; returns what it did, and logs one line of counts. */
export async function addSigninGroups(who: FirstSignIn): Promise<SigninGroupsResult> {
  const result: SigninGroupsResult = { added: 0, skipped: 0 };

  try {
    await addInto(who, result);
  } catch (error) {
    result.failed = error instanceof Superseded ? 'superseded'
      : error instanceof S.AuthorizationError ? 'refused'
      : error instanceof Timeout ? 'timeout'
      : error instanceof GraphFailure ? 'graph'
      : 'database';
  }

  console.log(`[entra-signin-groups] added=${result.added} skipped=${result.skipped}${result.failed ? ` failed=${result.failed}` : ''}`);

  return result;
}

class Timeout extends Error {}

class GraphFailure extends Error {}

async function addInto(who: FirstSignIn, result: SigninGroupsResult): Promise<void> {
  if (S.transactionClient()) throw new Error('The sign-in membership step must run after authTransaction commits.');
  // (1) The fence: a run that starts after this read has a newer view than the Graph read below.
  const generation = await readGeneration();

  // (2) Graph, outside every transaction and lock.
  const signal = AbortSignal.timeout(SIGNIN_GROUPS_BUDGET_MS);
  let ids: string[];

  try {
    const graph = await connectGraph(authConfig().entra!, who.tenant, { signal, retry: false });
    ids = (await graph.list(groupsPath(who.objectId), groupSchema, { advanced: true })).map(g => g.id.toLowerCase());
    signal.throwIfAborted();
  } catch {
    throw signal.aborted ? new Timeout() : new GraphFailure();
  }

  // Keep the keys of live synced groups. Each transaction checks again under the lock.
  await S.refresh();
  const { state, ids: bindings } = await S.current();
  const facts = snapshot(state);
  const synced = new Map(bindings.filter(b => b.kind === 'group').map(b => [b.id, b.nat]));
  const keys = [...new Set(ids)].filter(key => liveSynced(facts, synced.get(key) ?? S.UNKNOWN)).sort();

  // (3) One authorization transaction per group, each all or nothing.
  for (const key of keys) {
    const outcome = await S.transaction(async () => {
      await assertGeneration(generation);
      const nat = await S.id('group', key), user = await S.id('user', who.userId);
      const now = snapshot((await S.current()).state);

      if (!liveSynced(now, nat) || user === S.UNKNOWN) return 'skipped' as const;

      if (has(now, { $: 'Fact', relation: { $: 'MemberUser' }, object: nat, subject: user, value: 0 })) return 'skipped' as const;
      await addMember(nat, { $: 'User', id: user });
      await query(`INSERT INTO audit_log (actor_id, action, target, meta) VALUES (NULL, 'group.member_added', $1, $2)`,
        [who.userId, syncAudit('signin', { group: key })]);

      return 'added' as const;
    });

    result[outcome]++;
  }
}
