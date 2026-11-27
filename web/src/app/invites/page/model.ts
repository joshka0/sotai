import { Schema } from 'effect';
import { Failure } from '../../fk/failure';

export const InviteSpace = Schema.Struct({ space: Schema.String, name: Schema.String, role: Schema.String });

/** What `GET /api/invite/:token` says. `Invalid` is an answer with `valid: false`; a failed or misshaped read is `Failed`. */
export const InviteState = Schema.Union([
  Schema.TaggedStruct('Loading', {}),
  Schema.TaggedStruct('Failed', { failure: Failure }),
  Schema.TaggedStruct('Invalid', { reason: Schema.NullOr(Schema.String) }),
  Schema.TaggedStruct('Ready', { invitedBy: Schema.String, email: Schema.NullOr(Schema.String), spaces: Schema.Array(InviteSpace) }),
]);

export type InviteState = typeof InviteState.Type;

export const Progress = Schema.Union([
  Schema.TaggedStruct('Idle', {}),
  Schema.TaggedStruct('Pending', {}),
  Schema.TaggedStruct('Done', {}),
  Schema.TaggedStruct('Failed', { failure: Failure }),
]);

export type Progress = typeof Progress.Type;

/**
 * The typed password never enters the Model, a Message or a Command argument: DevTools records all three. The Model
 * keeps only whether it is long enough, and the Command reads the text from its input. The invite token is the one in
 * the address bar, so the Command arguments may carry it.
 */
export const Model = Schema.Struct({
  token: Schema.String,
  invite: InviteState,
  name: Schema.String,
  username: Schema.String,
  email: Schema.String,
  passwordReady: Schema.Boolean,
  /** The sign up form. */
  accept: Progress,
});

export type Model = typeof Model.Type;

/** The session at the moment a person pressed a button: the answer may navigate only while this session is still the open one. */
export const SessionRef = Schema.Struct({ generation: Schema.Number, phase: Schema.String });

export type SessionRef = typeof SessionRef.Type;

export const PASSWORD_INPUT = 'invite-password';

/** How the screen sees the visitor: the root session decides, and the Model does not copy it. */
export type Visitor =
  | Readonly<{ _tag: 'Waiting' }>
  | Readonly<{ _tag: 'SigningOut' }>
  | Readonly<{ _tag: 'Guest'; session: SessionRef }>
  | Readonly<{ _tag: 'SignedIn'; session: SessionRef; name: string }>;
