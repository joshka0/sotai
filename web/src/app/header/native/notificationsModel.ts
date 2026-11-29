import { Schema } from 'effect';
import { NotificationList, Notification } from './schemas';

export const Bell = Schema.Struct({
  list: Schema.NullOr(NotificationList),
  open: Schema.Boolean,
  /** The last read after opening succeeded: until then comment and task rows are hidden, so a stale private row never shows. */
  fresh: Schema.Boolean,
  openings: Schema.Number,
  more: Schema.NullOr(Schema.Struct({ items: Schema.mutable(Schema.Array(Notification)), cursor: Schema.NullOr(Schema.String) })),
  moreGeneration: Schema.Number,
  loadingMore: Schema.Boolean,
  moreError: Schema.NullOr(Schema.String),
  roles: Schema.Record(Schema.String, Schema.String),
  deciding: Schema.Record(Schema.String, Schema.Boolean),
  decideErrors: Schema.Record(Schema.String, Schema.String),
  markingRead: Schema.Boolean,
});

export type Bell = typeof Bell.Type;

export const initBell: Bell = {
  list: null, open: false, fresh: false, openings: 0, more: null, moreGeneration: 0, loadingMore: false, moreError: null,
  roles: {}, deciding: {}, decideErrors: {}, markingRead: false,
};
