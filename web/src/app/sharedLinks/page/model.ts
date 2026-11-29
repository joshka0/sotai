import { Schema } from 'effect';

/** A live link as the list shows it. The `id` is a row key that the Model makes up: the server's id is the secret token, and it and the address are in `addresses.ts`. */
export const Row = Schema.Struct({
  id: Schema.String,
  pageId: Schema.String,
  title: Schema.String,
  space: Schema.String,
  spaceName: Schema.String,
  createdByName: Schema.String,
  createdAt: Schema.String,
  expiresAt: Schema.NullOr(Schema.String),
  works: Schema.Boolean,
});

export type Row = typeof Row.Type;

export const ListState = Schema.Union([
  Schema.TaggedStruct('Loading', {}),
  Schema.TaggedStruct('Ready', { rows: Schema.Array(Row) }),
  Schema.TaggedStruct('Failed', {}),
]);

export const Model = Schema.Struct({
  locale: Schema.String,
  list: ListState,
  /** The link that Revoke asks about. */
  revoking: Schema.NullOr(Schema.String),
  busy: Schema.Boolean,
});

export type Model = typeof Model.Type;
