import { Schema } from 'effect';
import { HistoryEntry, VersionFile, VersionKind } from './historyModel';

export const historyMessages = {
  HistoryOpened: {},
  HistoryLoaded: { pageId: Schema.String, entries: Schema.NullOr(Schema.mutable(Schema.Array(HistoryEntry))) },
  HistoryRetried: {},
  HistoryPicked: { rev: Schema.Number },
  VersionLoaded: { pageId: Schema.String, rev: Schema.Number, ok: Schema.Boolean, kind: VersionKind, file: Schema.NullOr(VersionFile) },
  ComparisonLoaded: { pageId: Schema.String, rev: Schema.Number, ok: Schema.Boolean },
  DiffToggled: {},
  RestoreAsked: {},
  RestoreCancelled: {},
  RestoreConfirmed: {},
  Restored: { pageId: Schema.String, ok: Schema.Boolean },
} as const;
