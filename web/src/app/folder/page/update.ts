import { Match, Predicate } from 'effect';
import * as Dialog from '@foldkit/ui/dialog';
import { Command } from 'foldkit';
import { type NavigationEffect } from '../../fk/uiEffects';
import { init as initNoAccess, update as updateNoAccess } from '../../noAccess/page/update';
import { type QueryStore } from '../../sidebar/page/store';
import { CreateFolder, DeleteFolder, MoveFolder, Navigate, RetryTree } from './command';
import { Message } from './message';
import { type Model, type Panel } from './model';

/** What this screen asks of the shell: the shell owns the New page and Access dialogs, so two modals never stack. */
export type Out =
  | Readonly<{ _tag: 'OpenAccess'; id: string; title: string }>
  | Readonly<{ _tag: 'OpenNewPage'; path: string }>;

export type Commands = ReadonlyArray<Command.Command<Message, never, QueryStore | NavigationEffect>>;

export type Result = Readonly<{ model: Model; commands?: Commands; outs?: ReadonlyArray<Out> }>;

export const init = (flags: { space: string; path: string; locale: string; dialogId: string }): Result => ({
  model: {
    space: flags.space, path: flags.path, locale: flags.locale,
    listing: { _tag: 'Loading' }, authz: { _tag: 'Loading' }, panel: { _tag: 'None' }, busy: false, error: '',
    noAccess: initNoAccess({ space: flags.space, page: false, membership: 'Loading' }).model,
    dialog: Dialog.init({ id: flags.dialogId, focusSelector: '[autofocus]' }),
  },
});

const lift = (result: ReturnType<typeof Dialog.update>): Commands => Command.mapMessages(result.commands, message => Message.GotDialog({ message }));

const open = (model: Model, panel: Panel): Result => {
  const opened = Dialog.open(model.dialog);

  return { model: { ...model, panel, error: '', dialog: opened.model }, commands: lift(opened) };
};

const close = (model: Model): Result => {
  if (!model.dialog.isOpen) return { model: { ...model, panel: { _tag: 'None' } } };
  const closed = Dialog.close(model.dialog);

  return { model: { ...model, panel: { _tag: 'None' }, dialog: closed.model }, commands: lift(closed) };
};

/** Whether the viewer may do what the open dialog does, by what the node endpoint last said. */
const permitted = (model: Model, panel: Panel): boolean => {
  const authz = model.authz;

  if (!Predicate.isTagged(authz, 'Ready') || !Predicate.isTagged(model.listing, 'Ready')) return false;

  return Match.value(panel).pipe(Match.tagsExhaustive({
    None: () => true,
    NewFolder: () => authz.create,
    Move: () => authz.folder && authz.move,
    Delete: () => authz.folder && authz.remove,
  }));
};

const submit = (model: Model): Result => {
  const listing = model.listing;
  const panel = model.panel;

  if (!Predicate.isTagged(listing, 'Ready') || model.busy || !permitted(model, panel)) return { model };
  const busy: Model = { ...model, busy: true, error: '' };

  return Match.value(panel).pipe(Match.tagsExhaustive({
    NewFolder: panel => panel.name.trim() === '' ? { model } : { model: busy, commands: [CreateFolder({ parent: listing.folder.id, name: panel.name, restricted: panel.onlyMe })] },
    Move: panel => listing.destinations.some(place => place.id === panel.destination)
      ? { model: busy, commands: [MoveFolder({ id: listing.folder.id, destination: panel.destination })] } : { model },
    Delete: () => ({ model: busy, commands: [DeleteFolder({ id: listing.folder.id })] }),
    None: () => ({ model }),
  }));
};

const settled = (model: Model, leave: boolean): Result => {
  const closed = close({ ...model, busy: false });

  return { model: closed.model, commands: [...(closed.commands ?? []), ...(leave ? [Navigate({ url: `/s/${model.space}` })] : [])] };
};

export const update = (model: Model, message: Message): Result => Message.match<Result>(message, {
  ChangedLocale: ({ locale }) => ({ model: { ...model, locale } }),
  GotTree: ({ listing }) => {
    const before = model.listing;
    const same = Predicate.isTagged(before, 'Ready') && Predicate.isTagged(listing, 'Ready') && before.folder.id === listing.folder.id;
    const next: Model = { ...model, listing, authz: same ? model.authz : { _tag: 'Loading' } };

    return same || Predicate.isTagged(next.panel, 'None') ? { model: next } : close(next);
  },
  GotAuthz: ({ id, authz }) => {
    if (!Predicate.isTagged(model.listing, 'Ready') || model.listing.folder.id !== id) return { model };
    const next: Model = { ...model, authz };

    return permitted(next, next.panel) ? { model: next } : close(next);
  },
  RetryTree: () => ({ model, commands: [RetryTree({ space: model.space })] }),
  Open: ({ url }) => ({ model, commands: [Navigate({ url })] }),
  OpenNewPage: () => Predicate.isTagged(model.listing, 'Ready') && Predicate.isTagged(model.authz, 'Ready') && model.authz.create
    ? { model: { ...model, error: '' }, outs: [{ _tag: 'OpenNewPage', path: model.listing.folder.path }] } : { model },
  OpenAccess: () => Predicate.isTagged(model.listing, 'Ready') && Predicate.isTagged(model.authz, 'Ready')
    ? { model, outs: [{ _tag: 'OpenAccess', id: model.listing.folder.id, title: model.listing.folder.title }] } : { model },
  OpenNewFolder: () => {
    const panel: Panel = { _tag: 'NewFolder', name: '', onlyMe: false };

    return Predicate.isTagged(model.panel, 'None') && permitted(model, panel) ? open(model, panel) : { model };
  },
  OpenMove: () => {
    const panel: Panel = { _tag: 'Move', destination: model.space };

    return Predicate.isTagged(model.panel, 'None') && permitted(model, panel) ? open(model, panel) : { model };
  },
  OpenDelete: () => {
    const panel: Panel = { _tag: 'Delete' };

    return Predicate.isTagged(model.panel, 'None') && permitted(model, panel) ? open(model, panel) : { model };
  },
  ChangedName: ({ value }) => Predicate.isTagged(model.panel, 'NewFolder') ? { model: { ...model, panel: { ...model.panel, name: value } } } : { model },
  ToggledOnlyMe: ({ value }) => Predicate.isTagged(model.panel, 'NewFolder') && !model.busy ? { model: { ...model, panel: { ...model.panel, onlyMe: value } } } : { model },
  ChangedDestination: ({ value }) => Predicate.isTagged(model.panel, 'Move') && Predicate.isTagged(model.listing, 'Ready') && model.listing.destinations.some(place => place.id === value)
    ? { model: { ...model, panel: { _tag: 'Move', destination: value } } } : { model },
  Submit: () => submit(model),
  CreatedFolder: () => settled(model, false),
  Moved: () => settled(model, true),
  Deleted: () => settled(model, true),
  WriteFailed: ({ text }) => ({ model: { ...model, busy: false, error: text } }),
  GotDialog: ({ message: child }) => {
    const result = Dialog.update(model.dialog, child);
    const closed = Predicate.isTagged(result.outMessage, 'Closed');

    return { model: { ...model, dialog: result.model, panel: closed ? { _tag: 'None' } : model.panel }, commands: lift(result) };
  },
  NoAccess: ({ message: child }) => {
    const result = updateNoAccess(model.noAccess, child);

    return { model: { ...model, noAccess: result.model },
      commands: (result.commands ?? []).map(command => Command.mapMessage(command, (value): Message => Message.NoAccess({ message: value }))) };
  },
  NavigationSent: () => ({ model }),
  EffectFinished: () => ({ model }),
});
