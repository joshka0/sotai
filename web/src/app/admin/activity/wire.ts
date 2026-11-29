import { Schema } from 'effect';
import type { AdminActivityResponse } from '@shared/adminActivity';

export const ActivityRow = Schema.Struct({
  id: Schema.String, at: Schema.String,
  actor: Schema.NullOr(Schema.Struct({ id: Schema.String, name: Schema.String, email: Schema.String })),
  action: Schema.String, target: Schema.NullOr(Schema.String),
  meta: Schema.NullOr(Schema.Record(Schema.String, Schema.Unknown)),
});

export const ActivityAnswer = Schema.Struct({ items: Schema.Array(ActivityRow), nextCursor: Schema.NullOr(Schema.String) });

export type ActivityAnswer = typeof ActivityAnswer.Type;

// Check the wire contract as well as the runtime schema.
export const responseOf = (answer: ActivityAnswer): AdminActivityResponse => ({ items: [...answer.items], nextCursor: answer.nextCursor });

export const FILTER_FIELDS = ['actorId', 'action', 'space', 'pageId', 'from', 'to'] as const;

export type FilterField = typeof FILTER_FIELDS[number];

export type ActivityFilters = Record<FilterField, string>;

export const emptyFilters = (): ActivityFilters => ({ actorId: '', action: '', space: '', pageId: '', from: '', to: '' });

export function activityUrl(filters: ActivityFilters, cursor: string | null = null, csv = false): string {
  const params = new URLSearchParams(FILTER_FIELDS.flatMap(key => filters[key] ? [[key, filters[key]]] : []));

  if (cursor && !csv) params.set('cursor', cursor);

  return `/api/admin/activity${csv ? '.csv' : ''}?${params}`;
}

export const PeopleAnswer = Schema.Struct({ users: Schema.Array(Schema.Struct({ id: Schema.String, name: Schema.String, email: Schema.String })) });
