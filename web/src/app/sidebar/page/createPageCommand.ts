import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import { api } from '../../api';
import { createTaskBoard } from '../../taskboard/createTaskBoard';
import { requestTreeReveal } from '../treeRevealStore';
import { PageKindChoice } from './createSchemas';
import { Message } from './message';
import { QueryStore } from './store';

/**
 * Makes the page of the New page dialog: a page of the kind in the folder, or the task board in the tasks folder. Every
 * query reads again, as React did. A task board is revealed in the tree before the root opens it. A failure comes back
 * as the text of the error, as React showed it.
 */
export const CreateNewPage = Command.define('SidebarCreateNewPage', {
  args: { space: Schema.String, title: Schema.String, kind: PageKindChoice, parentId: Schema.String, parentPath: Schema.String, administersSpace: Schema.Boolean },
  messages: [Message.PageMade, Message.PageMakeFailed],
  execute: ({ space, title, kind, parentId, parentPath, administersSpace }) => Effect.gen(function* () {
    const store = yield* QueryStore;
    const taskBoard = kind === 'taskboard';

    const page = yield* Effect.tryPromise({
      try: () => taskBoard ? createTaskBoard({ space, title, administersSpace }) : api.createPage({ space, parent: parentId || undefined, parentPath, title, kind }),
      catch: error => error,
    });

    yield* Effect.promise(() => store.client().invalidateQueries());

    if (taskBoard) requestTreeReveal(space, page.id);

    return Message.PageMade({ space, id: page.id, taskBoard });
  }).pipe(Effect.catch(error => Effect.succeed(Message.PageMakeFailed({ text: error instanceof Error ? error.message : String(error) })))),
});
