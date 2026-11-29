import { Context, Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import { Message } from './message';
import { retireSession } from './unauthorized';

type LogoutResources = { requestLogout(generation: number): void; cancelLogout(generation: number): void };

/** Withdraws private content now and then starts the sign-out, once for a session. Every sign-out control uses this. */
export function requestSessionLogout(resources: LogoutResources, instance: string, generation: number, started: () => void): void {
  resources.requestLogout(generation);

  if (retireSession({ instance, generation })) started();
  else resources.cancelLogout(generation);
}

export class SessionLogout extends Context.Service<SessionLogout, { request(generation: number): void }>()('sotai/fk/SessionLogout') {}

export const RequestLogout = Command.define('RequestLogout', {
  args: { generation: Schema.Number },
  messages: [Message.Observed],
  execute: ({ generation }) => Effect.flatMap(SessionLogout, service => Effect.sync(() => service.request(generation))).pipe(Effect.as(Message.Observed())),
});
