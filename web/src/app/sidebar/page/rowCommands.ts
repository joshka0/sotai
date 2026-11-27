import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import { api, ApiError } from '../../api';
import { discardOfflinePage } from '../../offline/discardPage';
import { TrashEffects } from '../../fk/uiEffects';
import { toast } from './command';
import { errorMessage, translator } from './createCommands';
import { Message } from './message';
import { QueryStore } from './store';
import { attempt } from '../../fk/attempt';

const Where = { space: Schema.String, locale: Schema.String };

const Put = Schema.Struct({ id: Schema.String, order: Schema.Number });

const Plan = Schema.Struct({
  move: Schema.NullOr(Schema.Struct({ id: Schema.String, toParentPath: Schema.String })),
  orders: Schema.Array(Put),
});

const invalidate = (keys: ReadonlyArray<ReadonlyArray<string>>) => Effect.flatMap(QueryStore, store => {
  const client = store.client();

  return Effect.promise(() => Promise.all(keys.map(queryKey => client.invalidateQueries({ queryKey: [...queryKey] }))));
});

/** Sends the order values one after the other: a failure half-way leaves the server's own order to show. */
const putOrders = (orders: ReadonlyArray<{ id: string; order: number }>) => Effect.tryPromise(async () => {
  for (const { id, order } of orders) await api.reorderPage(id, order);
});

export const RenamePage = Command.define('SidebarRenamePage', {
  args: { ...Where, id: Schema.String, title: Schema.String },
  messages: [Message.RenameSettled],
  execute: ({ space, locale, id, title }) => attempt(() => api.renamePage(id, { title })).pipe(
    Effect.andThen(() => invalidate([['tree', space], ['page', id]])),
    Effect.as(Message.RenameSettled({ id, ok: true })),
    Effect.catch(error => toast(errorMessage(locale, error, 'header.breadcrumbs.renameFailed'), 'error').pipe(Effect.as(Message.RenameSettled({ id, ok: false })))),
  ),
});

export const DeletePage = Command.define('SidebarDeletePage', {
  args: { ...Where, id: Schema.String },
  messages: [Message.DeleteSettled],
  execute: ({ space, locale, id }) => attempt(() => api.deletePage(id)).pipe(
    Effect.andThen(() => invalidate([['tree', space], ['page', id]])),
    Effect.as(Message.DeleteSettled({ id, ok: true })),
    Effect.catch(error => toast(errorMessage(locale, error, 'sidebar.tree.deleteFailed'), 'error').pipe(Effect.as(Message.DeleteSettled({ id, ok: false })))),
  ),
});

export const ReorderPages = Command.define('SidebarReorderPages', {
  args: { ...Where, id: Schema.String, orders: Schema.Array(Put) },
  messages: [Message.ReorderSettled],
  execute: ({ space, locale, id, orders }) => putOrders(orders).pipe(
    Effect.andThen(() => invalidate([['tree', space], ['page', id]])),
    Effect.catch(error => toast(errorMessage(locale, error, 'sidebar.tree.reorderFailed'), 'error')),
    Effect.as(Message.ReorderSettled()),
  ),
});

/** One drop: at most one move, then the order values. The tree reads again whether it worked or not, so it shows the server's order. */
export const ApplyDrop = Command.define('SidebarApplyDrop', {
  args: { ...Where, id: Schema.String, plan: Plan },
  messages: [Message.DropSettled],
  execute: ({ space, locale, id, plan }) => Effect.gen(function* () {
    if (plan.move) yield* attempt(() => api.movePage(plan.move!.id, { toParentPath: plan.move!.toParentPath }));
    yield* putOrders(plan.orders);
  }).pipe(
    Effect.catch(error => toast(errorMessage(locale, error, 'sidebar.tree.reorderFailed'), 'error')),
    Effect.andThen(() => invalidate([['tree', space], ['page', id]])),
    Effect.as(Message.DropSettled()),
  ),
});

export const DuplicatePage = Command.define('SidebarDuplicatePage', {
  args: { ...Where, id: Schema.String, title: Schema.String },
  messages: [Message.DuplicateSettled],
  execute: ({ space, locale, id, title }) => attempt(() => api.duplicatePage(id, { title: translator(locale)('sidebar.tree.duplicateTitle', { title }) })).pipe(
    Effect.tap(() => invalidate([['tree', space], ['page', id]])),
    Effect.map(copied => Message.DuplicateSettled({ id: copied.id })),
    Effect.catch(error => toast(errorMessage(locale, error, 'sidebar.tree.duplicateFailed'), 'error').pipe(Effect.as(Message.DuplicateSettled({ id: null })))),
  ),
});

/** Everything on screen that depends on a file page: the page, the tree and the open history. */
const refreshFile = (space: string, id: string) => invalidate([['page', id], ['tree', space], ['history', id]]);

export const ReplaceFile = Command.define('SidebarReplaceFile', {
  args: { ...Where, id: Schema.String, file: Schema.instanceOf(File) },
  messages: [Message.ReplaceSettled],
  execute: ({ space, locale, id, file }) => Effect.gen(function* () {
    const t = translator(locale);
    const store = yield* QueryStore;
    const effects = yield* TrashEffects;
    const page = yield* attempt(() => api.replacePageFile(id, file));
    yield* refreshFile(space, id);

    if (page.previousRev) {
      const rev = page.previousRev;

      // Undo restores the version just replaced. It runs later, outside this command, and ends in a toast of its own.
      const undo = () => {
        void Effect.runPromise(attempt(() => api.restoreVersion(id, rev)).pipe(
          Effect.andThen(() => Effect.promise(() => Promise.all(['page', 'tree', 'history'].map(key => store.client().invalidateQueries({ queryKey: [key, key === 'tree' ? space : id] }))))),
          Effect.andThen(() => effects.toast({ text: t('files.replace.undone'), tone: 'info', href: null, label: null })),
          Effect.catch(error => effects.toast({ text: errorMessage(locale, error, 'files.replace.undoFailed'), tone: 'error', href: null, label: null })),
        ));
      };

      yield* effects.toast({ text: t('files.replace.done'), tone: 'info', href: null, label: t('files.replace.undo'), onAction: undo });
    } else yield* toast(t('files.replace.same'), 'info');
  }).pipe(
    Effect.catch(error => toast(errorMessage(locale, error, 'files.replace.failed'), 'error')),
    Effect.as(Message.ReplaceSettled()),
  ),
});

/** Throws a page that exists only on this device away, with its stored document data. */
export const DiscardLocalPage = Command.define('SidebarDiscardLocalPage', {
  args: { ...Where, id: Schema.String },
  messages: [Message.DiscardSettled],
  execute: ({ locale, id }) => Effect.flatMap(QueryStore, store => attempt(() => discardOfflinePage(store.client(), id)).pipe(
    Effect.tap(() => Effect.sync(() => store.client().removeQueries({ queryKey: ['page', id] }))),
    Effect.as(Message.DiscardSettled({ id, ok: true })),
    Effect.catch(error => toast(errorMessage(locale, error, 'sidebar.tree.deleteFailed'), 'error').pipe(Effect.as(Message.DiscardSettled({ id, ok: false })))),
  )),
});

/** Undoes one change. Afterwards the lists and the page data read again. */
export const UndoChange = Command.define('SidebarUndoChange', {
  args: { ...Where, id: Schema.String, activeId: Schema.NullOr(Schema.String) },
  messages: [Message.UndoSettled],
  execute: ({ space, locale, id, activeId }) => Effect.gen(function* () {
    const t = translator(locale);

    const result = yield* attempt(() => api.undoPageChange(space, id)).pipe(
      Effect.tapError(() => invalidate([['pageChanges', space]])),
    );

    yield* invalidate([['pageChanges', space], ['tree', space], ['spaces'], ['page']]);
    yield* toast(t('sidebar.changes.undone'), 'info');

    return Message.UndoSettled({ pageId: result.undone.pageId, goHome: !result.page && activeId === result.undone.pageId });
  }).pipe(Effect.catch(error => toast(errorMessage(locale, error, 'sidebar.changes.undoFailed'), 'error').pipe(Effect.as(Message.UndoSettled({ pageId: null, goHome: false }))))),
});

/** A starred page from another space, or one the tree does not hold: its space and title, or why there is none. */
export const LoadStarredPage = Command.define('SidebarLoadStarredPage', {
  args: { id: Schema.String },
  messages: [Message.LoadedStarredPage],
  execute: ({ id }) => Effect.flatMap(QueryStore, store => attempt(() => store.client().fetchQuery({ queryKey: ['page', id], queryFn: () => api.getPage(id) })).pipe(
    Effect.map(page => Message.LoadedStarredPage({ id, page: { _tag: 'Ready' as const, space: page.space, title: page.title } })),
    Effect.catch(error => Effect.succeed(Message.LoadedStarredPage({ id, page: { _tag: 'Gone', deleted: error instanceof ApiError && error.status === 404 } }))),
  )),
});
