import type { FastifyRequest } from 'fastify';
import type { User } from '../../shared/contracts.js';
import type { Identity } from '../auth/identity.js';
import type * as T from '../authz/types.js';
import * as store from './store.js';

const callers = new WeakMap<object, { subject: T.Subject; link: T.Maybe<number> }>();

export async function attach(identity: Identity, url: string): Promise<void> {
  const subject: T.Subject = identity.kind === 'session' ? { $: 'User', id: await store.id('user', identity.user.id) }
    : { $: 'Agent', id: await store.id('agent', identity.credentialId) };

  const share = new URL(url, 'http://sotai.invalid').searchParams.get('share');
  callers.set(identity.user, { subject, link: share ? { $: 'Some', value: await store.id('link', share) } : { $: 'None' } });
}

export async function requestFor(user: Pick<User, 'id'> | null, link?: string): Promise<T.Request> {
  const caller = user ? callers.get(user) : undefined;

  return { $: 'Request', subject: caller?.subject ?? (user ? { $: 'User', id: await store.id('user', user.id) } : { $: 'Anonymous' }),
    now: Date.now(), link: link ? { $: 'Some', value: await store.id('link', link) } : caller?.link ?? { $: 'None' } };
}

export async function requestFrom(request: FastifyRequest): Promise<T.Request> {
  return requestFor(request.authUser, (request.query as { share?: string })?.share);
}

export async function actorFor(user: Pick<User, 'id'>): Promise<T.Actor> {
  const req = await requestFor(user);

  return req.subject.$ === 'Agent' ? { $: 'Token', id: req.subject.id } : { $: 'Person', id: await store.id('user', user.id) };
}

export async function actorFrom(request: FastifyRequest): Promise<T.Actor> { return actorFor(request.authUser!); }
