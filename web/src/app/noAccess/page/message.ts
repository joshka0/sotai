import { Schema } from 'effect';
import { defineMessageUnion } from 'foldkit/message';
import { Failure } from '../../fk/failure';
import { Membership } from './model';

export const Message = defineMessageUnion({
  ChangedMembership: { membership: Membership },
  RequestAccess: {},
  Requested: {},
  AlreadyHasAccess: {},
  FailedRequest: { failure: Failure },
  Navigate: { url: Schema.String },
  NavigationSent: {},
});

export type Message = typeof Message.Type;
