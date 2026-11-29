import { Schema } from 'effect';
import { SessionState, SessionUser } from '../api/session';

export const AuthenticatedState = Schema.Struct({ ...SessionState.fields, user: SessionUser });

export const GuestState = Schema.Struct({ ...SessionState.fields, user: Schema.Null });

export const Model = Schema.Struct({
  generation: Schema.Number,
  sequence: Schema.Number,
  pending: Schema.Boolean,
  phase: Schema.Union([
    Schema.Struct({ _tag: Schema.Literal('Checking') }),
    Schema.Struct({ _tag: Schema.Literal('AwaitingPrevious') }),
    Schema.Struct({ _tag: Schema.Literal('PreviousReleaseFailed'), recovery: Schema.Literals(['retry', 'volatile', 'uncertain', 'reload']) }),
    Schema.Struct({ _tag: Schema.Literal('RetryingPrevious') }),
    Schema.Struct({ _tag: Schema.Literal('Guest'), state: GuestState }),
    Schema.Struct({ _tag: Schema.Literal('Authenticated'), state: AuthenticatedState }),
    Schema.Struct({ _tag: Schema.Literal('Retiring'), generation: Schema.Number,
      reason: Schema.Literals(['Unauthorized', 'Logout', 'IdentityChanged', 'ReadFailed', 'BranchChanged']),
      released: Schema.Boolean, failed: Schema.Boolean, recovery: Schema.Literals(['retry', 'volatile', 'uncertain', 'reload']) }),
    Schema.Struct({ _tag: Schema.Literal('Failed') }),
  ]),
});

export type Model = typeof Model.Type;
