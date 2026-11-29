import type { PageKind, PageMeta } from '@shared/contracts';
import { AGENT_FOLDER } from '@shared/contracts';
import { Effect, Schema } from 'effect';
import { Command } from 'foldkit';
import i18next from 'i18next';
import { api, type TreeResponse } from '../../api';
import { apiErrorText } from '../../errorText';
import { createPageOfflineAware, OfflineUnsupportedError, treeOfflineAware } from '../../offline/createPage';
import { listLocalPages } from '../../offline/localPages';
import { mergeLocalPages } from '../../offline/treeMerge';
import { substituteTemplate, todayDateStamp } from '../../template';
import { computeMoveToIndex } from '../reorderPages';
import { newPageTitleKey } from '../slugUtils';
import { dirname, findNodeByPath, resolvePlusTargetDir, siblingsAtDir } from '../treeUtils';
import { toast } from './command';
import { Message } from './message';
import { QueryStore } from './store';
import { attempt } from '../../fk/attempt';

export const translator = (locale: string) => {
  const t = i18next.getFixedT(locale, 'app');

  return (key: string, values?: Record<string, unknown>): string => String(t(key, values));
};

export const errorMessage = (locale: string, error: unknown, key: string): string => apiErrorText(i18next.getFixedT(locale, 'app') as never, error, key);

const Where = Schema.Struct({ space: Schema.String, locale: Schema.String });

/** Where a page goes: the folder of the open page (a fresh read of the tree), or a given folder. */
const Target = Schema.Union([
  Schema.Struct({ _tag: Schema.Literal('Context'), activeId: Schema.NullOr(Schema.String), folderPath: Schema.NullOr(Schema.String) }),
  Schema.Struct({ _tag: Schema.Literal('Folder'), path: Schema.String, rowId: Schema.String }),
]);

type Target = typeof Target.Type;

const invalidateTree = (space: string) => Effect.flatMap(QueryStore, store => Effect.promise(() => store.client().invalidateQueries({ queryKey: ['tree', space] })));

/** The directory a new item goes to. The context target reads the tree again, with this device's pages in it. */
const targetDir = (space: string, target: Target) => Effect.gen(function* () {
  if (target._tag === 'Folder') return target.path;
  const store = yield* QueryStore;
  const tree = yield* attempt(() => treeOfflineAware(store.client(), space));

  return resolvePlusTargetDir(mergeLocalPages(tree, listLocalPages(), space).tree, target.activeId ?? undefined, target.folderPath ?? undefined);
});

/** A new page lands after the last sibling. The page exists already, so a failure here is not an error. */
const appendLast = async (space: string, page: PageMeta, dir: string): Promise<void> => {
  const fresh = await api.getTree(space);
  const siblings = siblingsAtDir(fresh, dir);

  for (const { id, order } of computeMoveToIndex(siblings, page.id, siblings.length - 1)) await api.reorderPage(id, order);
};

/** The row to open after the tree reads again: the node that now holds the page, or the row that asked. */
const holderOf = (space: string, page: PageMeta, rowId: string) => Effect.gen(function* () {
  const store = yield* QueryStore;
  const fresh: TreeResponse = yield* attempt(() => store.client().fetchQuery({ queryKey: ['tree', space], queryFn: () => api.getTree(space) }));

  return findNodeByPath(fresh.tree, dirname(page.path))?.id ?? rowId;
});

const created = (space: string, page: PageMeta, local: boolean, target: Target, locale: string) => Effect.gen(function* () {
  const t = translator(locale);

  if (target._tag === 'Context') {
    if (local) yield* toast(t('offline.createdLocally'), 'info'); else yield* invalidateTree(space);

    return Message.CreatedPage({ page: { id: page.id, path: page.path }, local, rowId: null, scope: 'tree' });
  }

  if (local) {
    yield* toast(t('offline.createdLocally'), 'info');

    return Message.CreatedPage({ page: { id: page.id, path: page.path }, local, rowId: target.rowId, scope: 'tree' });
  }

  yield* Effect.flatMap(QueryStore, store => Effect.promise(() => store.client().invalidateQueries({ queryKey: ['page', target.rowId] })));
  const rowId = yield* holderOf(space, page, target.rowId);

  return Message.CreatedPage({ page: { id: page.id, path: page.path }, local, rowId, scope: 'tree' });
});

const failed = (locale: string, error: unknown, key: string) => {
  const t = translator(locale);

  return toast(error instanceof OfflineUnsupportedError ? t('offline.unsupportedKind') : errorMessage(locale, error, key), 'error').pipe(Effect.as(Message.CreateFailed()));
};

export const CreatePage = Command.define('SidebarCreatePage', {
  args: { ...Where.fields, kind: Schema.String, target: Target },
  messages: [Message.CreatedPage, Message.CreateFailed],
  execute: ({ space, locale, kind, target }) => Effect.gen(function* () {
    const t = translator(locale);
    const store = yield* QueryStore;
    const dir = yield* targetDir(space, target);
    const page = yield* attempt(() => createPageOfflineAware(store.client(), { space, parentPath: dir, title: t(newPageTitleKey(kind as PageKind)), kind: kind as PageKind }));

    // Ordering is a nicety on top of a page that exists: a request a bad connection dropped is not an error. A local page is last already.
    if (target._tag === 'Context' && !page.local) yield* attempt(() => appendLast(space, page.page, dir)).pipe(Effect.catch(() => Effect.void));

    return yield* created(space, page.page, page.local, target, locale);
  }).pipe(Effect.catch(error => failed(locale, error, 'sidebar.createPageFailed'))),
});

export const UploadFile = Command.define('SidebarUploadFile', {
  args: { ...Where.fields, file: Schema.instanceOf(File), target: Target },
  messages: [Message.CreatedPage, Message.CreateFailed],
  execute: ({ space, locale, file, target }) => Effect.gen(function* () {
    const dir = yield* targetDir(space, target);
    const page = yield* attempt(() => api.uploadFile(space, dir, file));

    if (target._tag === 'Context') yield* attempt(() => appendLast(space, page, dir));

    return yield* created(space, page, false, target, locale);
  }).pipe(Effect.catch(error => failed(locale, error, 'sidebar.uploadPdfFailed'))),
});

export const CreateFromTemplate = Command.define('SidebarCreateFromTemplate', {
  args: { ...Where.fields, template: Schema.Struct({ id: Schema.String, title: Schema.String }), target: Target, author: Schema.String },
  messages: [Message.CreatedPage, Message.CreateFailed],
  execute: ({ space, locale, template, target, author }) => Effect.gen(function* () {
    const dir = yield* targetDir(space, target);

    const page = yield* Effect.tryPromise(async () => {
      const made = await api.createPage({ space, parentPath: dir, title: template.title, kind: 'doc' });
      const source = await api.getPage(template.id);

      return api.updatePage(made.id, { markdown: substituteTemplate(source.markdown ?? '', { date: todayDateStamp(), author, title: template.title }) });
    });

    yield* invalidateTree(space);

    return yield* created(space, page, false, target, locale);
  }).pipe(Effect.catch(error => failed(locale, error, 'sidebar.templates.createFailed'))),
});

/** A page in the admin-only `.agent` folder. */
export const CreateAgentPage = Command.define('SidebarCreateAgentPage', {
  args: { ...Where.fields, kind: Schema.String },
  messages: [Message.CreatedPage, Message.CreateFailed],
  execute: ({ space, locale, kind }) => Effect.gen(function* () {
    const t = translator(locale);
    const page = yield* attempt(() => api.createPage({ space, parentPath: AGENT_FOLDER, title: t(newPageTitleKey(kind as PageKind)), kind: kind as PageKind }));
    yield* invalidateTree(space);

    return Message.CreatedPage({ page: { id: page.id, path: page.path }, local: false, rowId: null, scope: 'agent' });
  }).pipe(Effect.catch(error => failed(locale, error, 'sidebar.createPageFailed'))),
});
