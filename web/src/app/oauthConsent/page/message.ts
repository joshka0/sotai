import { Schema } from 'effect';
import { defineMessageUnion } from 'foldkit/message';
import { Failure } from '../../fk/failure';

export const Message = defineMessageUnion({
  InvalidRequest: {},
  LoadedClient: { clientId: Schema.String, name: Schema.String, scopes: Schema.Array(Schema.String) },
  FailedClient: { failure: Failure },
  Answer: { accept: Schema.Boolean },
  Answered: {},
  FailedAnswer: { failure: Failure },
});

export type Message = typeof Message.Type;
