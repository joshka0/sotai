import { Schema } from 'effect';
import { Failure } from '../../fk/failure';

/**
 * The signed authorization query (`sig` and the rest) never enters the Model, a Message or a Command argument:
 * DevTools records all three. Only what the screen shows is kept here: the client id, its name and the scope list.
 */
export const ClientState = Schema.Union([
  Schema.TaggedStruct('Loading', {}),
  Schema.TaggedStruct('Invalid', {}),
  Schema.TaggedStruct('Failed', { failure: Failure }),
  Schema.TaggedStruct('Ready', { clientId: Schema.String, name: Schema.String, scopes: Schema.Array(Schema.String) }),
]);

export const AnswerState = Schema.Union([
  Schema.TaggedStruct('Idle', {}),
  Schema.TaggedStruct('Pending', {}),
  Schema.TaggedStruct('Answered', {}),
  Schema.TaggedStruct('Failed', { failure: Failure }),
]);

export const Model = Schema.Struct({ client: ClientState, answer: AnswerState });

export type Model = typeof Model.Type;

/** Both buttons stay off while an answer is on its way and after it succeeded: the browser is leaving. */
export const leaving = (model: Model): boolean => model.answer._tag === 'Pending' || model.answer._tag === 'Answered';
