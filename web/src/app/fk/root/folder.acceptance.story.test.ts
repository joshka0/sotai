// @vitest-environment jsdom
import { beforeAll, expect, test } from 'vitest';
import i18next from 'i18next';
import '../../i18n/register';
import { loadLanguage } from '../../../i18n/load';
import { Message as FolderMessage } from '../../folder/page/message';
import { folderScreen, owner } from '../../folder/page/acceptance.steps';
import { authenticated, rootAt, withdrawReporter } from './acceptance.steps';
import { Message } from './message';
import type { Model } from './model';
import { SessionResources } from '../session/resources';
import { makeSubscriptions } from './subscriptions';
import { update } from './update';

beforeAll(async () => {
  await i18next.changeLanguage('en');
  await loadLanguage('de');
});

const at = (path: string): Model => update(rootAt(path), authenticated()).model;

const lifetimeOf = (model: Model) => (model.child._tag === 'Folder' ? model.child.lifetime : -1);

const send = (model: Model, message: FolderMessage, lifetime = lifetimeOf(model)) => update(model, Message.Folder({ lifetime, message }));

const folderOf = (model: Model) => {
  if (model.child._tag !== 'Folder') throw new Error(`child is ${model.child._tag}`);

  return model.child.model;
};

const go = (model: Model, pathname: string) =>
  update(model, Message.LocationChanged({ location: { pathname, search: '', hash: '', key: pathname, state: null } })).model;

const header = (model: Model) => model.shell.header;

const access = (model: Model) => model.header?.model.actions.access;

/** The folder open at `path` with its tree and the viewer's node answer delivered. */
async function ready(path: string, can: Record<string, boolean> = owner) {
  const screen = await folderScreen(path, { can });
  let model = at(`/s/eng/d/${path}`);
  model = send(model, FolderMessage.GotTree({ listing: screen.listing })).model;
  const id = screen.listing._tag === 'Ready' ? screen.listing.folder.id : '';

  return { model: send(model, FolderMessage.GotAuthz({ id, authz: screen.authz })).model, screen, id };
}

test('FV-06 the tab title and the shell header name the folder at the full path, not another folder with the same title', async () => {
  const { model } = await ready('docs/archive');
  expect(model.title).toBe(`Archive · ${model.brand}`);
  expect(header(model)).toEqual({ pagePath: 'docs/archive', title: 'Archive' });
  const nested = await ready('notes/archive');
  expect(header(nested.model)).toEqual({ pagePath: 'notes/archive', title: 'Archive' });
});

test('FV-06 before the tree answers the tab shows the folder name from the path and the header shows nothing', () => {
  const model = at('/s/eng/d/notes/archive');
  expect(model.child._tag).toBe('Folder');
  expect(model.title).toBe(`Archive · ${model.brand}`);
  expect(header(model)).toBeNull();
});

test('FV-01 and FV-02 leaving for another folder drops the old rows, title and header, and an old answer cannot bring them back', async () => {
  const first = await ready('notes');
  expect(first.model.title).toBe(`Meeting notes · ${first.model.brand}`);
  const away = go(first.model, '/s/eng/d/docs');
  const listing = folderOf(away).listing;
  expect(listing).toEqual({ _tag: 'Loading' });
  expect(away.title).toBe(`Docs · ${away.brand}`);
  expect(header(away)).toBeNull();
  const lateTree = send(away, FolderMessage.GotTree({ listing: first.screen.listing }), lifetimeOf(first.model));
  const lateNode = send(away, FolderMessage.GotAuthz({ id: first.id, authz: first.screen.authz }), lifetimeOf(first.model));
  const lateWrite = send(away, FolderMessage.Deleted(), lifetimeOf(first.model));

  for (const late of [lateTree, lateNode, lateWrite]) {
    expect(folderOf(late.model).listing).toEqual({ _tag: 'Loading' });
    expect(folderOf(late.model).authz).toEqual({ _tag: 'Loading' });
    expect(late.model.title).toBe(away.title);
    expect(header(late.model)).toBeNull();
    expect(late.commands ?? []).toEqual([]);
  }
});

test('FV-02 an answer for an old path after the same screen moved to a new path of the same space is ignored', async () => {
  const first = await ready('notes');
  const next = go(first.model, '/s/eng/d/empty');
  const late = send(next, FolderMessage.GotTree({ listing: first.screen.listing }), lifetimeOf(first.model));
  expect(folderOf(late.model).listing._tag).toBe('Loading');
  expect(late.model.title).toBe(`Empty · ${late.model.brand}`);
});

test('FV-02 after logout the folder is gone and a late tree, node or write answer changes nothing and starts nothing', async () => {
  const first = await ready('notes');
  const out = update(first.model, withdrawReporter(first.model.session?.reporter ?? 1)).model;
  expect(out.child._tag).not.toBe('Folder');

  for (const message of [
    FolderMessage.GotTree({ listing: first.screen.listing }),
    FolderMessage.GotAuthz({ id: first.id, authz: first.screen.authz }),
    FolderMessage.Moved(),
    FolderMessage.Deleted(),
    FolderMessage.CreatedFolder(),
  ]) {
    const late = send(out, message, lifetimeOf(first.model));
    expect(late.model.child._tag).toBe(out.child._tag);
    expect(late.model.title).toBe(out.title);
    expect(late.commands ?? []).toEqual([]);
  }
});

test('FV-03 a 403 shows the no access tab title and no header name', () => {
  const model = send(at('/s/eng/d/notes'), FolderMessage.GotTree({ listing: { _tag: 'NoAccess' } })).model;
  expect(model.title).toBe(`${i18next.getFixedT('en', 'app')('routes.noAccess.title')} · ${model.brand}`);
  expect(header(model)).toBeNull();
});

test('FV-13 Access opens the shell access dialog for this folder, and only once the node answer is in', async () => {
  const { model, id } = await ready('notes');
  const opened = send(model, FolderMessage.OpenAccess()).model;
  expect(access(opened)?.open).toBe(true);
  expect(access(opened)?.id).toBe(id);
  const screen = await folderScreen('notes');
  const early = send(send(at('/s/eng/d/notes'), FolderMessage.GotTree({ listing: screen.listing })).model, FolderMessage.OpenAccess()).model;
  expect(access(early)?.open ?? false).toBe(false);
});

test('FV-13 a viewer with no write grant can still open Access, and gains no write through it', async () => {
  const { model, id } = await ready('notes', {});
  const opened = send(model, FolderMessage.OpenAccess()).model;
  expect(access(opened)?.open).toBe(true);
  expect(access(opened)?.id).toBe(id);
  expect(folderOf(opened).authz).toEqual({ _tag: 'Ready', folder: true, create: false, move: false, remove: false });
});

test('FV-14 New page opens the shell create dialog in this folder, and for a viewer opens nothing', async () => {
  const { model } = await ready('notes/archive');
  const opened = send(model, FolderMessage.OpenNewPage()).model;
  expect(opened.sidebar?.model.dialog).toMatchObject({ _tag: 'CreatePage', path: 'notes/archive', name: '', kind: 'doc' });
  const viewer = await ready('notes/archive', { create: false });
  expect(send(viewer.model, FolderMessage.OpenNewPage()).model.sidebar?.model.dialog ?? null).toBeNull();
});

test('FV-11 a language change reaches the open folder and the no access tab title', () => {
  const denied = send(at('/s/eng/d/notes'), FolderMessage.GotTree({ listing: { _tag: 'NoAccess' } })).model;
  const de = update(denied, Message.Bridge({ event: { _tag: 'LocaleChanged', locale: 'de', language: 'de' } })).model;
  expect(folderOf(de).locale).toBe('de');
  expect(de.title).toBe(`${i18next.getFixedT('de', 'app')('routes.noAccess.title')} · ${de.brand}`);
  expect(de.title).not.toBe(denied.title);
});

const watched = (model: Model) => {
  const subscriptions = makeSubscriptions(new SessionResources(() => {}), 'acceptance');

  return { tree: subscriptions.folderTree.modelToDependencies(model).current, node: subscriptions.folderAuthz.modelToDependencies(model).current };
};

test('FV-02 the tree is watched for this space and path only while the folder is open, and watching restarts when either changes', async () => {
  const first = await ready('notes');
  expect(watched(first.model).tree).toMatchObject({ space: 'eng', path: 'notes' });
  expect(watched(first.model).node).toMatchObject({ id: 'dir:notes' });
  const moved = go(first.model, '/s/eng/d/docs');
  expect(watched(moved).tree).toMatchObject({ space: 'eng', path: 'docs' });
  expect(watched(moved).node).toBeNull();
  const otherSpace = go(first.model, '/s/ops/d/notes');
  expect(watched(otherSpace).tree).toMatchObject({ space: 'ops', path: 'notes' });
  const away = go(first.model, '/trash');
  expect(watched(away)).toEqual({ tree: null, node: null });
  const out = update(first.model, withdrawReporter(first.model.session?.reporter ?? 1)).model;
  expect(watched(out)).toEqual({ tree: null, node: null });
});
