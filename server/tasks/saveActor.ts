/**
 * Who is saving, for the code that decides whom a save notifies (assignments.ts):
 * the user of the HTTP or MCP request that runs the save. A save that no user
 * started (a collab room flush) runs outside this scope and has no actor.
 *
 * Entered by `bindSaveActor` in a Fastify hook that runs after the body is read,
 * because Node does not carry an async context across the request's stream events.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import type { FastifyReply, FastifyRequest } from 'fastify';

const actor = new AsyncLocalStorage<string>();

/** The id of the user whose request runs the current save, or undefined. */
export function saveActorId(): string | undefined {
  return actor.getStore();
}

/** Runs `fn` as the saver `userId`. */
export function runAsSaver<A>(userId: string, fn: () => A): A {
  return actor.run(userId, fn);
}

/** A Fastify `preValidation` hook: the rest of the request runs with the signed-in user as the actor. */
export function bindSaveActor(request: FastifyRequest, _reply: FastifyReply, done: () => void): void {
  const user = request.authUser;

  if (user) runAsSaver(user.id, done);
  else done();
}
