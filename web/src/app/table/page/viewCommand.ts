import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import type { TableView } from '@shared/contracts';
import { makeRowId } from '../../../tables/patch';
import { clearDraft, draftableOf, loadDraft, makeView, saveDraft } from '../../../tables/views/viewDraft';
import { Message } from './message';
import { sessionFor } from './session';

const Opaque = <T>() => Schema.declare((_: unknown): _ is T => true);

/** Browser storage is an effect, so `update` asks for the stored draft here. A missing or unreadable draft comes back as null. */
export const LoadDraft = Command.define('LoadNativeTableDraft', {
  args: { pageId: Schema.String, view: Opaque<TableView>() },
  messages: [Message.LoadedDraft],
  execute: ({ pageId, view }) =>
    Effect.sync(() => {
      const stored = loadDraft(pageId, view);

      return Message.LoadedDraft({ viewId: view.id, draft: stored ? draftableOf(stored) : null });
    }),
});

/** Writes the draft, or removes the stored one when the draft equals the saved view. Storage failures are silent: the draft lives on in memory. */
export const SaveDraft = Command.define('SaveNativeTableDraft', {
  args: { pageId: Schema.String, base: Opaque<TableView>(), draft: Schema.NullOr(Opaque<TableView>()) },
  messages: [Message.Completed],
  execute: ({ pageId, base, draft }) =>
    Effect.sync(() => {
      saveDraft(pageId, base, draft);

      return Message.Completed();
    }),
});

export const ClearDraft = Command.define('ClearNativeTableDraft', {
  args: { pageId: Schema.String, viewId: Schema.String },
  messages: [Message.Completed],
  execute: ({ pageId, viewId }) =>
    Effect.sync(() => {
      clearDraft(pageId, viewId);

      return Message.Completed();
    }),
});

/** View ids are random, so they come from a command and `update` stays pure. */
export const CreateView = Command.define('CreateNativeTableView', {
  args: { key: Schema.String, name: Schema.String, from: Schema.NullOr(Opaque<TableView>()) },
  messages: [Message.CreatedView],
  execute: ({ key, name, from }) =>
    Effect.sync(() => {
      const view = makeView(`view-${makeRowId()}`, name, from ?? undefined);
      sessionFor(key)?.apply([{ kind: 'views:create', view }]);

      return Message.CreatedView({ view });
    }),
});
