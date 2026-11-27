import { Schema } from 'effect';
import { notificationKindSchema, spaceRoleSchema, type NotificationSocketEvent } from '@shared/contracts';

const Person = Schema.Struct({ id: Schema.String, name: Schema.String, username: Schema.optional(Schema.NullOr(Schema.String)) });

const CommentPerson = Schema.Struct({ id: Schema.String, name: Schema.String, username: Schema.NullOr(Schema.String) });

const Notification = Schema.Struct({
  id: Schema.String,
  kind: Schema.Literals(notificationKindSchema.options),
  createdAt: Schema.String,
  readAt: Schema.NullOr(Schema.String),
  accessRequest: Schema.optional(Schema.Struct({
    id: Schema.String, space: Schema.String, spaceName: Schema.String, requester: Person,
    status: Schema.Literals(['pending', 'approved', 'denied']), createdAt: Schema.String,
    decidedAt: Schema.optional(Schema.NullOr(Schema.String)),
    decidedBy: Schema.optional(Schema.NullOr(Person)),
    grantedRole: Schema.optional(Schema.NullOr(Schema.Literals(spaceRoleSchema.options))),
  })),
  comment: Schema.optional(Schema.Struct({
    commentId: Schema.String, threadId: Schema.String, pageId: Schema.String, space: Schema.String,
    pageTitle: Schema.String, author: CommentPerson, excerpt: Schema.String,
  })),
});

const Timer = Schema.Struct({
  durationMs: Schema.Number, endsAt: Schema.NullOr(Schema.Number),
  pausedRemainingMs: Schema.NullOr(Schema.Number), startedByName: Schema.String, updatedAt: Schema.Number,
});

export const EventFrame = Schema.Union([
  Schema.Struct({ type: Schema.Literal('notification'), item: Notification }),
  Schema.Struct({ type: Schema.Literal('refresh') }),
  Schema.Struct({ type: Schema.Literal('tree'), space: Schema.String, v: Schema.Number }),
  Schema.Struct({ type: Schema.Literal('page-properties'), space: Schema.String,
    pageId: Schema.optional(Schema.String), etag: Schema.optional(Schema.NullOr(Schema.String)) }),
  Schema.Struct({ type: Schema.Literal('timer'), key: Schema.String, timer: Schema.NullOr(Timer), rev: Schema.Number, serverNow: Schema.Number }),
  Schema.Struct({ type: Schema.Literal('ping') }),
]) satisfies Schema.Schema<NotificationSocketEvent>;
