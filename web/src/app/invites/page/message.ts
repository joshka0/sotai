import { Schema } from 'effect';
import { defineMessageUnion } from 'foldkit/message';
import { Failure } from '../../fk/failure';
import { InviteState, SessionRef } from './model';

export const Message = defineMessageUnion({
  LoadedInvite: { invite: InviteState },
  ChangedName: { value: Schema.String },
  ChangedUsername: { value: Schema.String },
  ChangedEmail: { value: Schema.String },
  ChangedPassword: { ready: Schema.Boolean },
  SubmittedForm: { session: SessionRef },
  PressedSignOut: {},
  /** The answer of an accept. `url` is where the visitor goes; null when the answer has no valid user. */
  Accepted: { session: SessionRef, userId: Schema.NullOr(Schema.String), url: Schema.String },
  FailedAccept: { failure: Failure },
  EffectFinished: {},
});

export type Message = typeof Message.Type;
