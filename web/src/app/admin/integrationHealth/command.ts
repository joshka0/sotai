import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import { request } from '../../api-request';
import { attempt } from '../../fk/attempt';
import { Health, INTEGRATION_HEALTH_URL, Message } from './model';

/** One read of the recorded checks. The route reads server memory and calls no external service. */
export const LoadIntegrationHealth = Command.define('LoadIntegrationHealth', {
  args: {},
  messages: [Message.Loaded, Message.Failed],
  execute: () => attempt(() => request<unknown>(INTEGRATION_HEALTH_URL, undefined, { retry: false })).pipe(
    Effect.flatMap(Schema.decodeUnknownEffect(Health)),
    Effect.map(health => Message.Loaded({ health })),
    Effect.catch(() => Effect.succeed(Message.Failed())),
  ),
});
