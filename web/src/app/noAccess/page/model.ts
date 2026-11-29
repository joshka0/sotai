import { Schema } from 'effect';
import { Failure } from '../../fk/failure';

/** What the session knows about the viewer's role in the space. `Loading` keeps the request button away until it is known. */
export const Membership = Schema.Literals(['Loading', 'Member', 'NotMember']);

export const RequestState = Schema.Union([
  Schema.TaggedStruct('Idle', {}),
  Schema.TaggedStruct('Pending', {}),
  Schema.TaggedStruct('Sent', {}),
  Schema.TaggedStruct('AlreadyHasAccess', {}),
  Schema.TaggedStruct('Failed', { failure: Failure }),
]);

export const Model = Schema.Struct({
  /** The space the screen is about. With none, access cannot be requested for anything. */
  space: Schema.NullOr(Schema.String),
  /** True when the screen answers a 403 on one page, not on the space. */
  page: Schema.Boolean,
  membership: Membership,
  request: RequestState,
});

export type Model = typeof Model.Type;

export const canRequest = (model: Model): boolean => model.space !== null && model.membership === 'NotMember';
