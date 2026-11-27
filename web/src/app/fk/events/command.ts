import { Context, Effect } from 'effect';
import { Command } from 'foldkit';
import { EventMessage } from './subscriptions';

export class EventEffects extends Context.Service<EventEffects, {
  apply: (message: EventMessage) => void;
}>()('sotai/fk/EventEffects') {}

export const ApplyEvent = Command.define('ApplySessionEvent', {
  args: { message: EventMessage },
  messages: [EventMessage.Applied],
  execute: ({ message }) => Effect.flatMap(EventEffects, service => Effect.sync(() => service.apply(message)))
    .pipe(Effect.as(EventMessage.Applied())),
});
