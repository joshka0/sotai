import { Schema } from 'effect';

export const HistoryEntry = Schema.Struct({ rev: Schema.Number, createdAt: Schema.String });

export const VersionFile = Schema.Struct({ path: Schema.String, ext: Schema.String, size: Schema.Number });

export const VersionKind = Schema.Literals(['markdown', 'svg', 'file', 'empty']);

export const History = Schema.Struct({
  open: Schema.Boolean,
  list: Schema.Union([
    Schema.Struct({ _tag: Schema.Literal('Loading') }),
    Schema.Struct({ _tag: Schema.Literal('Failed') }),
    Schema.Struct({ _tag: Schema.Literal('Ready'), entries: Schema.mutable(Schema.Array(HistoryEntry)) }),
  ]),
  /** The revision on show. The text of it is in `historyBodies`, not here. */
  selected: Schema.NullOr(Schema.Number),
  version: Schema.Struct({ status: Schema.Literals(['loading', 'failed', 'ready']), kind: VersionKind, file: Schema.NullOr(VersionFile) }),
  showDiff: Schema.Boolean,
  /** The version before the selected one, which the diff needs. */
  comparison: Schema.Literals(['idle', 'loading', 'ready', 'failed']),
  confirming: Schema.Boolean,
  restoring: Schema.Boolean,
});

export type History = typeof History.Type;

export const initHistory: History = {
  open: false, list: { _tag: 'Loading' }, selected: null, version: { status: 'loading', kind: 'empty', file: null },
  showDiff: false, comparison: 'idle', confirming: false, restoring: false,
};

/** The entry that comes after the selected one in the list: the version it changed. */
export const comparisonOf = (history: History): { rev: number } | undefined => {
  if (history.list._tag !== 'Ready' || history.selected === null) return undefined;
  const entries = history.list.entries;
  const index = entries.findIndex(entry => entry.rev === history.selected);

  return index >= 0 ? entries[index + 1] : undefined;
};
