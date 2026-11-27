import { Schema } from 'effect';

const Person = Schema.Struct({ id: Schema.String, name: Schema.String, username: Schema.optional(Schema.NullOr(Schema.String)) });

const Role = Schema.Literals(['admin', 'editor', 'viewer']);

export type RoleValue = typeof Role.Type;

export const ROLES: ReadonlyArray<RoleValue> = ['admin', 'editor', 'viewer'];

export const Notification = Schema.Struct({
  id: Schema.String,
  kind: Schema.Literals(['access_request', 'access_decision', 'comment_reply', 'comment_mention', 'task_assigned']),
  createdAt: Schema.String,
  readAt: Schema.NullOr(Schema.String),
  accessRequest: Schema.optional(Schema.Struct({
    id: Schema.String, space: Schema.String, spaceName: Schema.String, requester: Person,
    status: Schema.Literals(['pending', 'approved', 'denied']), createdAt: Schema.String,
    decidedAt: Schema.optional(Schema.NullOr(Schema.String)), decidedBy: Schema.optional(Schema.NullOr(Person)),
    grantedRole: Schema.optional(Schema.NullOr(Role)),
  })),
  comment: Schema.optional(Schema.Struct({
    commentId: Schema.String, threadId: Schema.String, pageId: Schema.String, space: Schema.String, pageTitle: Schema.String, author: Person, excerpt: Schema.String,
  })),
  task: Schema.optional(Schema.Struct({
    pageId: Schema.String, space: Schema.String, pageTitle: Schema.String, assignedBy: Schema.NullOr(Person),
  })),
});

export type NotificationValue = typeof Notification.Type;

export const NotificationList = Schema.Struct({
  items: Schema.mutable(Schema.Array(Notification)), unread: Schema.Number, nextCursor: Schema.NullOr(Schema.String),
});

export type NotificationListValue = typeof NotificationList.Type;
