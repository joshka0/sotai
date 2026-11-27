import { Schema } from 'effect';
import { defineMessageUnion } from 'foldkit/message';
import { SessionState, SessionUser } from '../api/session';

export const Message = defineMessageUnion({
  Refresh: { generation: Schema.Number },
  Logout: { generation: Schema.Number },
  Unauthorized: { generation: Schema.Number },
  LeavePrivate: { generation: Schema.Number },
  UserConfirmed: { generation: Schema.Number, user: SessionUser },
  Read: { sequence: Schema.Number, state: SessionState },
  ReadFailed: { sequence: Schema.Number },
  PreviousReleaseFailed: { sequence: Schema.Number, recovery: Schema.Literals(['retry', 'volatile', 'uncertain', 'reload']) },
  PreviousReleased: { sequence: Schema.Number },
  RetryPreviousRelease: {},
  ReloadBlocked: { generation: Schema.Number, recovery: Schema.Literals(['retry', 'volatile']) },
  DiscardRelease: { generation: Schema.Number },
  Released: { generation: Schema.Number },
  ReleaseFailed: { generation: Schema.Number, recovery: Schema.Literals(['retry', 'volatile', 'uncertain', 'reload']) },
  SignOutSettled: { generation: Schema.Number },
  RetryRelease: { generation: Schema.Number },
  Observed: {},
});

export type Message = typeof Message.Type;
