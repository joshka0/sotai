import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import { api, ApiError } from '../../api';
import { toast } from './command';
import { errorMessage, translator } from './createCommands';
import { Message } from './message';
import { TreeResult } from './schemas';
import { QueryStore } from './store';
import { attempt } from '../../fk/attempt';

const Where = { space: Schema.String, locale: Schema.String };

const invalidate = (keys: ReadonlyArray<ReadonlyArray<string>>) => Effect.flatMap(QueryStore, store => {
  const client = store.client();

  return Effect.promise(() => Promise.all(keys.map(queryKey => client.invalidateQueries({ queryKey: [...queryKey] }))));
});

const refused = (locale: string, error: unknown, key: string) =>
  toast(errorMessage(locale, error, key), 'error').pipe(Effect.as(Message.DialogSettled({ ok: false })));

export const MovePage = Command.define('SidebarMovePage', {
  args: { ...Where, id: Schema.String, to: Schema.String },
  messages: [Message.DialogSettled],
  execute: ({ space, locale, id, to }) => attempt(() => api.movePage(id, { toParentPath: to })).pipe(
    Effect.andThen(() => invalidate([['tree', space], ['page', id]])),
    Effect.as(Message.DialogSettled({ ok: true })),
    Effect.catch(error => refused(locale, error, 'sidebar.move.failed')),
  ),
});

export const CopyPage = Command.define('SidebarCopyPage', {
  args: { ...Where, id: Schema.String, toSpace: Schema.String, toParentPath: Schema.String, includeChildren: Schema.Boolean },
  messages: [Message.CopiedPage, Message.DialogSettled],
  execute: ({ locale, id, toSpace, toParentPath, includeChildren }) => attempt(() => api.copyPage(id, { toSpace, toParentPath, includeChildren })).pipe(
    Effect.tap(copied => invalidate([['tree', copied.space], ['spaces']])),
    Effect.map(copied => Message.CopiedPage({ space: copied.space, id: copied.id })),
    Effect.catch(error => refused(locale, error, 'sidebar.copy.failed')),
  ),
});

/** The tree of the copy dialog's destination space. */
export const LoadCopyTree = Command.define('SidebarLoadCopyTree', {
  args: { space: Schema.String },
  messages: [Message.LoadedCopyTree],
  execute: ({ space }) => Effect.flatMap(QueryStore, store => attempt(() => store.client().fetchQuery({ queryKey: ['tree', space], queryFn: () => api.getTree(space) })).pipe(
    Effect.map(tree => Message.LoadedCopyTree({ space, tree: Schema.is(TreeResult)(tree) ? tree : null })),
    Effect.catch(() => Effect.succeed(Message.LoadedCopyTree({ space, tree: null }))),
  )),
});

export const ChangeSlug = Command.define('SidebarChangeSlug', {
  args: { ...Where, id: Schema.String, slug: Schema.String, freeName: Schema.Boolean },
  messages: [Message.DialogSettled],
  execute: ({ space, locale, id, slug, freeName }) => attempt(() => api.changePageSlug(id, slug)).pipe(
    Effect.andThen(() => invalidate([['tree', space], ['page', id]])),
    Effect.as(Message.DialogSettled({ ok: true })),
    Effect.catch(error => {
      const t = translator(locale);

      const text = error instanceof ApiError && error.status === 409 ? t(freeName ? 'sidebar.slug.nameConflict' : 'sidebar.slug.conflict')
        : error instanceof ApiError && error.status === 404 ? t('sidebar.slug.notLive')
        : errorMessage(locale, error, freeName ? 'sidebar.slug.nameFailed' : 'sidebar.slug.failed');

      return toast(text, 'error').pipe(Effect.as(Message.DialogSettled({ ok: false })));
    }),
  ),
});

export const CreateSpace = Command.define('SidebarCreateSpace', {
  args: { locale: Schema.String, name: Schema.String },
  messages: [Message.CreatedSpace, Message.DialogFailed],
  execute: ({ locale, name }) => attempt(() => api.createSpace({ name })).pipe(
    Effect.tap(() => invalidate([['spaces']])),
    Effect.map(space => Message.CreatedSpace({ slug: space.slug })),
    Effect.catch(error => Effect.succeed(Message.DialogFailed({ text: errorMessage(locale, error, 'sidebar.createSpace.failed') }))),
  ),
});

export const SaveAssetMode = Command.define('SidebarSaveAssetMode', {
  args: { ...Where, value: Schema.Literals(['store', 'repo']) },
  messages: [Message.DialogSettled, Message.DialogFailed],
  execute: ({ space, locale, value }) => attempt(() => api.setSpaceAssetMode(space, value)).pipe(
    Effect.andThen(() => invalidate([['spaces']])),
    Effect.as(Message.DialogSettled({ ok: true })),
    Effect.catch(error => Effect.succeed(Message.DialogFailed({ text: errorMessage(locale, error, 'sidebar.imageStorage.saveFailed') }))),
  ),
});

export const RenameTag = Command.define('SidebarRenameTag', {
  args: { ...Where, from: Schema.String, to: Schema.String },
  messages: [Message.DialogSettled],
  execute: ({ space, locale, from, to }) => attempt(() => api.renameTag(space, { from, to })).pipe(
    Effect.tap(() => invalidate([['space-tags', space], ['tree', space], ['search'], ['page'], ['page-properties']])),
    Effect.tap(result => {
      const changed = result?.pagesChanged ?? 0;
      const skipped = result?.pagesSkipped ?? 0;

      return toast(translator(locale)(skipped > 0 ? 'tags.rename.doneSkipped' : 'tags.rename.done', { changed, skipped }), 'info');
    }),
    Effect.as(Message.DialogSettled({ ok: true })),
    Effect.catch(error => refused(locale, error, 'tags.rename.failed')),
  ),
});
