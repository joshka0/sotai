import { Context, Effect, Layer, Schema } from 'effect';
import { request } from '../../api-request';

export const TRASH_PAGE_SIZE = 100;

export const TrashItem = Schema.Struct({
  id: Schema.String,
  space: Schema.String,
  pageId: Schema.String,
  kind: Schema.Literals(['doc', 'board', 'table', 'pdf', 'office', 'form', 'base', 'artifact', 'folder', 'space']),
  origPath: Schema.String,
  title: Schema.String,
  deletedBy: Schema.NullOr(Schema.Struct({ id: Schema.String, name: Schema.String })),
  deletedAt: Schema.String,
  childrenCount: Schema.Number,
  restricted: Schema.optional(Schema.Boolean),
});

export type TrashItem = typeof TrashItem.Type;

export const TrashList = Schema.Struct({
  items: Schema.Array(TrashItem),
  total: Schema.Number,
  spaces: Schema.Array(Schema.String),
});

export type TrashList = typeof TrashList.Type;

export const TrashRestore = Schema.Struct({
  restoredPath: Schema.String,
  pageId: Schema.String,
  space: Schema.String,
  renamed: Schema.Boolean,
});

export type TrashRestore = typeof TrashRestore.Type;

const TrashSettings = Schema.Struct({ retentionDays: Schema.NullOr(Schema.Number) });

const Deleted = Schema.Struct({ ok: Schema.Literal(true) });

const Emptied = Schema.Struct({ removed: Schema.Number });

export const TrashFilters = Schema.Struct({
  space: Schema.String,
  kind: Schema.String,
  from: Schema.String,
  to: Schema.String,
  offset: Schema.Number,
});

export type TrashFilters = typeof TrashFilters.Type;

export class TrashRequestFailed extends Schema.TaggedError<TrashRequestFailed>()('TrashRequestFailed', {
  cause: Schema.Unknown,
}) {}

export class TrashResponseInvalid extends Schema.TaggedError<TrashResponseInvalid>()('TrashResponseInvalid', {}) {}

type TrashFailure = TrashRequestFailed | TrashResponseInvalid;

const read = <A, I>(schema: Schema.Codec<A, I>, url: string, init?: RequestInit): Effect.Effect<A, TrashFailure> =>
  Effect.gen(function* () {
    const response = yield* Effect.tryPromise({
      try: signal => request<unknown>(url, { ...init, signal }),
      catch: cause => new TrashRequestFailed({ cause }),
    });

    return yield* Schema.decodeUnknownEffect(schema)(response).pipe(
      Effect.mapError(() => new TrashResponseInvalid()),
    );
  });

const listUrl = (filters: TrashFilters): string => {
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries({
    space: filters.space, kind: filters.kind, from: filters.from, to: filters.to,
    limit: TRASH_PAGE_SIZE, offset: filters.offset,
  })) if (value !== '') params.set(key, String(value));

  return `/api/trash?${params}`;
};

export class TrashApi extends Context.Service<TrashApi, {
  list: (filters: TrashFilters) => Effect.Effect<TrashList, TrashFailure>;
  settings: () => Effect.Effect<typeof TrashSettings.Type, TrashFailure>;
  restore: (id: string) => Effect.Effect<TrashRestore, TrashFailure>;
  purge: (id: string) => Effect.Effect<typeof Deleted.Type, TrashFailure>;
  empty: (space: string) => Effect.Effect<typeof Emptied.Type, TrashFailure>;
  setRetention: (retentionDays: number | null) => Effect.Effect<typeof TrashSettings.Type, TrashFailure>;
}>()('sotai/fk/TrashApi') {
  static readonly layer = Layer.succeed(TrashApi, TrashApi.of({
    list: filters => read(TrashList, listUrl(filters)),
    settings: () => read(TrashSettings, '/api/trash/settings'),
    restore: id => read(TrashRestore, `/api/trash/${encodeURIComponent(id)}/restore`, { method: 'POST' }),
    purge: id => read(Deleted, `/api/trash/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    empty: space => read(Emptied, `/api/trash${space ? `?space=${encodeURIComponent(space)}` : ''}`, { method: 'DELETE' }),
    setRetention: retentionDays => read(TrashSettings, '/api/trash/settings', {
      method: 'PUT', body: JSON.stringify({ retentionDays }),
    }),
  }));
}
