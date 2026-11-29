import { AsyncLocalStorage } from 'node:async_hooks';
import type { IncomingHttpHeaders } from 'node:http';
import type { FastifyInstance } from 'fastify';
import type { Identity } from './identity.js';
import { unauthorized } from '../errors.js';

interface WriteCredential { headers: IncomingHttpHeaders; identity: Identity | undefined }

const context = new AsyncLocalStorage<WriteCredential>();

export function currentWriteCredential(): WriteCredential | undefined { return context.getStore(); }

/** Resolution inside public, auth and MCP handlers binds the same request context. */
export function bindWriteCredential(identity: Identity): void {
  const current = context.getStore();

  if (!current) return;
  const previous = current.identity;

  if (previous && (previous.kind !== identity.kind || previous.credentialId !== identity.credentialId
    || previous.user.id !== identity.user.id)) throw unauthorized('the initiating credential changed');
  current.identity = identity;
}

export function runWithWriteCredential<A>(identity: Identity | null | undefined, headers: IncomingHttpHeaders, work: () => A): A {
  const captured = Object.fromEntries(Object.entries(headers).map(([key, value]) => [key, Array.isArray(value) ? [...value] : value]));

  return context.run({ headers: captured, identity: identity ?? undefined }, work);
}

/** Bind after body parsing; stream callbacks do not preserve an onRequest async scope. */
export function registerWriteCredentialContext(app: FastifyInstance): void {
  app.addHook('onRoute', route => {
    const handler = route.handler;
    route.handler = function(request, reply) {
      return runWithWriteCredential(request.identity, request.headers, () => handler.call(this, request, reply));
    };
  });
}

/** Already accepted persistence work is not a new request from the ended credential. */
export function outsideWriteCredential<A>(work: () => A): A { return context.exit(work); }
