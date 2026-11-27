import { randomUUID } from 'node:crypto';
import { authConfig } from '../auth/config.js';
import { currentSignupState } from '../auth/signupState.js';
import * as store from './store.js';
import type * as T from '../authz/types.js';

export async function admit(user: { id?: string; email: string }): Promise<string> {
  const grant = currentSignupState()?.grant;
  if (grant?.via === 'bootstrap') {
    const bootstrap = (await store.current()).ids.find(i => i.kind === 'user' && i.metadata.bootstrap === true);
    if (!bootstrap || user.email.toLowerCase() !== authConfig().bootstrapAdminEmail) store.invalid();
    return bootstrap.id;
  }
  const userId = user.id ?? randomUUID();
  const nat = await store.allocate('user', userId);
  const invitation: T.Maybe<T.Invitation> = grant?.via === 'invite' ? { $: 'Some', value: {
    $: 'Invitation', inviter: await store.id('user', grant.inviter),
    grants: await Promise.all(grant.grants.map(async g => ({ $: 'InvitationGrant' as const, resource: await store.id('node', g.node), role: ['none','viewer','commenter','editor','manager'].indexOf(g.role) }))),
  } } : { $: 'None' };
  await store.apply({ $: 'SignIn' }, { $: 'FirstSignIn', user: nat, synced: !grant, invitation });
  const signup = currentSignupState();
  if (signup) signup.createdUser = { id: userId, synced: !grant };
  return userId;
}
/** Better Auth can encode errors as responses. Roll back their writes as well. */
export async function authTransaction(fn: () => Promise<Response>, keepErrorWrites = false): Promise<Response> {
  try { return await store.transaction(async () => { const result = await fn(); if (!keepErrorWrites && result.status >= 400) throw result; return result; }); }
  catch (error) { if (error instanceof Response) return error; throw error; }
}
