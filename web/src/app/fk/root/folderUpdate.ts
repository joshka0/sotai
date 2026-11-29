import { type Update } from 'foldkit';
import i18next from 'i18next';
import { type Model as FolderModel } from '../../folder/page/model';
import { Message as FolderMessage } from '../../folder/page/message';
import { folderName, headerInfoOf } from '../../folder/page/rules';
import { init as initFolder, update as updateFolder } from '../../folder/page/update';
import { Message as ShellMessage, update as updateShell } from '../shell/model';
import { lifted } from './childResults';
import { Message } from './message';
import { type Model } from './model';
import { openedByShell } from './shellOuts';
import { type Resources } from './update';

type Result = Update.Return<Model, Message, Resources>;

type Publish = (result: Result) => Result;

/** The tab title: the folder's name, or the no access title on a 403. */
const titleOf = (model: Model, folder: FolderModel): string => {
  const text = folder.listing._tag === 'NoAccess' ? String(i18next.getFixedT(model.locale, 'app')('routes.noAccess.title')) : folderName(folder);

  return `${text} · ${model.brand}`;
};

/** The tab title and the shell header follow the folder: the header names a node the tree holds, and nothing before it does. */
const synced = (model: Model, folder: FolderModel): Model => {
  const shell = updateShell(model.shell, ShellMessage.HeaderChanged({ info: headerInfoOf(folder) }));

  return { ...model, title: titleOf(model, folder), ...(shell === model.shell ? {} : { shell, revision: model.revision + 1 }) };
};

/** Folds one result of the folder screen into the root: its title and header, its commands for this route lifetime, and the dialogs it asks of the shell. */
export const folderResult = (model: Model, lifetime: number, result: ReturnType<typeof updateFolder>, publish: Publish): Result => {
  const titled = synced({ ...model, child: { _tag: 'Folder', lifetime, model: result.model } }, result.model);
  const opened = openedByShell(titled, result.outs ?? [], publish);
  const commands = [...lifted(model, lifetime, result, (message: FolderMessage): Message => Message.Folder({ lifetime, message })), ...(opened.commands ?? [])];
  const done: Result = { model: opened.model, commands };

  return opened.model.shell === model.shell ? done : publish(done);
};

export const beginFolder = (model: Model, lifetime: number): Result => {
  const route = model.route;

  if (route._tag !== 'Folder') return { model };

  return folderResult(model, lifetime, initFolder({
    space: route.space, path: route.path, locale: model.locale, dialogId: `foldkit-folder-${model.instance}-${lifetime}`,
  }), result => result);
};

export const folderMessage = (model: Model, lifetime: number, message: FolderMessage, publish: Publish): Result =>
  model.child._tag === 'Folder' && model.child.lifetime === lifetime
    ? folderResult(model, lifetime, updateFolder(model.child.model, message), publish) : { model };

/** A language change: the folder redraws in it, and a tab title in words (the no access one) follows. */
export const folderLocale = (model: Model, publish: Publish): Result => {
  const child = model.child;

  return child._tag === 'Folder' ? folderResult(model, child.lifetime, updateFolder(child.model, FolderMessage.ChangedLocale({ locale: model.locale })), publish) : { model };
};
