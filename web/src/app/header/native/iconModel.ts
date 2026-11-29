import { Schema } from 'effect';

/** The page whose icon the header shows: it exists on the server, and the route that shows it has a lifetime. */
export const IconTarget = Schema.Struct({ pageId: Schema.String, space: Schema.String, icon: Schema.NullOr(Schema.String), routeLifetime: Schema.Number });

export type IconTarget = typeof IconTarget.Type;

export const Icon = Schema.Struct({
  open: Schema.Boolean,
  query: Schema.String,
  custom: Schema.String,
  /** The person's favourites. Null until they are read: the twelve defaults show until then. */
  favorites: Schema.NullOr(Schema.Array(Schema.String)),
  /** The pick that is being saved. It shows at once; a failed save drops it and the old icon returns. */
  pending: Schema.NullOr(Schema.Struct({ icon: Schema.NullOr(Schema.String) })),
});

export type Icon = typeof Icon.Type;

export const initIcon: Icon = { open: false, query: '', custom: '', favorites: null, pending: null };
