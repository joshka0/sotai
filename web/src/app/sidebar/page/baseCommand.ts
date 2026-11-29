import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import { api } from '../../api';
import { starterBaseSource } from '../../../bases/baseSource';
import { requestTreeReveal } from '../treeRevealStore';
import { basesText } from './baseRules';
import { toast } from './command';
import { errorMessage } from './createCommands';
import { Message } from './message';
import { QueryStore } from './store';

const refresh = (space: string) => Effect.flatMap(QueryStore, store => Effect.sync(() => { void store.client().invalidateQueries({ queryKey: ['tree', space] }); }));

/**
 * Makes the base of the New base dialog: a table of the folder's pages (or of the whole space) in the chosen folder.
 * The tree reads again, the new row is revealed and a toast names the folder. The root opens the base in configure mode.
 */
export const CreateBase = Command.define('SidebarCreateBase', {
  args: { space: Schema.String, locale: Schema.String, dir: Schema.String, title: Schema.String, limitTo: Schema.String, location: Schema.String },
  messages: [Message.BaseCreated, Message.BaseFailed],
  execute: ({ space, locale, dir, title, limitTo, location }) => Effect.gen(function* () {
    const t = basesText(locale);

    const page = yield* Effect.tryPromise({
      try: () => api.createPage({ space, parentPath: dir, title, kind: 'base', base: starterBaseSource(limitTo, t('defaultView')) }),
      catch: error => error,
    });

    yield* refresh(space);
    requestTreeReveal(space, page.id);
    yield* toast(t('new.created', { location }), 'info');

    return Message.BaseCreated({ space, id: page.id, configure: true });
  }).pipe(Effect.catch(error => Effect.succeed(Message.BaseFailed({ text: errorMessage(locale, error, 'sidebar.createPageFailed') })))),
});

/** Makes the base of the Save as base dialog from the file text the search made. A failure comes back as the text of the error. */
export const CreateSavedBase = Command.define('SidebarCreateSavedBase', {
  args: { space: Schema.String, parentPath: Schema.String, title: Schema.String, source: Schema.String },
  messages: [Message.BaseCreated, Message.BaseFailed],
  execute: ({ space, parentPath, title, source }) => Effect.gen(function* () {
    const page = yield* Effect.tryPromise({ try: () => api.createPage({ space, parentPath, title, kind: 'base', base: source }), catch: error => error });
    yield* refresh(space);

    return Message.BaseCreated({ space, id: page.id, configure: false });
  }).pipe(Effect.catch(error => Effect.succeed(Message.BaseFailed({ text: error instanceof Error ? error.message : String(error) })))),
});
