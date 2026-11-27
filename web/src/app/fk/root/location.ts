import { Option, Schema } from 'effect';
import { defineTaggedUnion } from 'foldkit/schema';

export const HistoryState = Schema.Struct({
  startEditing: Schema.optional(Schema.Boolean),
  sotaiConfigureBase: Schema.optional(Schema.String),
  /** A comment notification opens its thread on arrival (`OPEN_COMMENT_THREAD_STATE`). */
  sotaiOpenCommentThread: Schema.optional(Schema.String),
});

export type HistoryState = typeof HistoryState.Type;

export const Location = Schema.Struct({
  pathname: Schema.String,
  search: Schema.String,
  hash: Schema.String,
  key: Schema.String,
  state: Schema.NullOr(HistoryState),
});

export type Location = typeof Location.Type;

export const NavigationRequest = defineTaggedUnion({
  Push: { url: Schema.String, state: Schema.NullOr(HistoryState) },
  Replace: { url: Schema.String, state: Schema.NullOr(HistoryState), preserveState: Schema.Boolean },
  Go: { delta: Schema.Number },
});

export type NavigationRequest = typeof NavigationRequest.Type;

const HistoryEntry = Schema.Struct({
  usr: Schema.optional(Schema.Unknown),
  key: Schema.optional(Schema.String),
  idx: Schema.optional(Schema.Number),
});

const historyEntry = (): typeof HistoryEntry.Type => Option.getOrElse(
  Schema.decodeUnknownOption(HistoryEntry)(window.history.state),
  () => HistoryEntry.make({}),
);

export const readLocation = (): Location => {
  const entry = historyEntry();
  const state = Option.getOrNull(Schema.decodeUnknownOption(HistoryState)(entry.usr));

  return {
    pathname: window.location.pathname,
    search: window.location.search,
    hash: window.location.hash,
    key: typeof entry.key === 'string' ? entry.key : 'default',
    state,
  };
};

export const writeNavigation = (request: NavigationRequest): Location | null => {
  if (request._tag === 'Go') {
    window.history.go(request.delta);

    return null;
  }

  const entry = historyEntry();

  if (request._tag === 'Replace' && request.preserveState) {
    window.history.replaceState(window.history.state, '', request.url);

    return readLocation();
  }

  const previousPath = window.location.pathname;
  const index = typeof entry.idx === 'number' ? entry.idx : 0;
  const usr = request.state;
  const next = { usr, key: Math.random().toString(36).slice(2, 10), idx: request._tag === 'Push' ? index + 1 : index };

  if (request._tag === 'Push') window.history.pushState(next, '', request.url);
  else window.history.replaceState(next, '', request.url);
  const location = readLocation();

  if (location.pathname === previousPath && location.hash) {
    let id = location.hash.slice(1);

    try { id = decodeURIComponent(id); } catch { /* Keep the literal hash. */ }

    requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView?.());
  }

  return location;
};
