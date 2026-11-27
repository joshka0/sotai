import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import { api } from '../../api';
import { toast } from '../../sidebar/page/command';
import { QueryStore } from '../../sidebar/page/store';
import { clearBodies, holdBody } from './historyBodies';
import { Message } from './message';
import { errorText, textOf } from './text';
import { attempt } from '../../fk/attempt';

export const LoadHistory = Command.define('HeaderLoadHistory', {
  args: { pageId: Schema.String },
  messages: [Message.HistoryLoaded],
  execute: ({ pageId }) =>
    attempt(() => api.getPageHistory(pageId)).pipe(
      Effect.map((entries) => Message.HistoryLoaded({ pageId, entries })),
      Effect.catch(() => Effect.succeed(Message.HistoryLoaded({ pageId, entries: null }))),
    ),
});

/**
 * Reads one version. Its text goes to `historyBodies`; the answer says only what kind of version it is. `compare` marks
 * the version before the selected one, which only the diff needs.
 */
export const LoadVersion = Command.define('HeaderLoadVersion', {
  args: { pageId: Schema.String, rev: Schema.Number, pagePath: Schema.String, compare: Schema.Boolean },
  messages: [Message.VersionLoaded, Message.ComparisonLoaded],
  execute: ({ pageId, rev, pagePath, compare }) =>
    attempt(() => api.getPageHistoryVersion(pageId, rev)).pipe(
      Effect.map((version) => {
        if (!version.file && typeof version.body === 'string') holdBody(rev, version.body);

        if (compare) return Message.ComparisonLoaded({ pageId, rev, ok: true });

        const kind = version.file
          ? ('file' as const)
          : typeof version.body !== 'string'
            ? ('empty' as const)
            : pagePath.endsWith('.excalidraw.svg')
              ? ('svg' as const)
              : ('markdown' as const);

        return Message.VersionLoaded({ pageId, rev, ok: true, kind, file: version.file ?? null });
      }),
      Effect.catch(() =>
        Effect.succeed(
          compare ? Message.ComparisonLoaded({ pageId, rev, ok: false }) : Message.VersionLoaded({ pageId, rev, ok: false, kind: 'empty', file: null }),
        ),
      ),
    ),
});

/** Restores a version. The page, the tree (a restored file can change its extension) and the history read again. */
export const RestoreVersion = Command.define('HeaderRestoreVersion', {
  args: { pageId: Schema.String, space: Schema.String, rev: Schema.Number, locale: Schema.String },
  messages: [Message.Restored],
  execute: ({ pageId, space, rev, locale }) =>
    attempt(() => api.restoreVersion(pageId, rev)).pipe(
      Effect.andThen(() =>
        Effect.flatMap(QueryStore, (store) =>
          Effect.promise(() =>
            Promise.all(
              [
                ['page', pageId],
                ['tree', space],
                ['history', pageId],
              ].map((queryKey) => store.client().invalidateQueries({ queryKey })),
            ),
          ),
        ),
      ),
      Effect.andThen(() => toast(textOf(locale)('history.panel.restored'), 'info')),
      Effect.as(Message.Restored({ pageId, ok: true })),
      Effect.catch((error) => toast(errorText(locale, error, 'history.panel.restoreFailed'), 'error').pipe(Effect.as(Message.Restored({ pageId, ok: false })))),
    ),
});

/** The dialog closes: the version texts go. */
export const ClearHistory = Command.define('HeaderClearHistory', {
  messages: [Message.EffectFinished],
  execute: Effect.sync(() => {
    clearBodies();

    return Message.EffectFinished();
  }),
});
