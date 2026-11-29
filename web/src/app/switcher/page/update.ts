import * as Dialog from '@foldkit/ui/dialog';
import { isEmptySearchQuery, parseSearchQuery } from '@shared/searchQuery';
import { Command, type Update } from 'foldkit';
import { type NavigationEffect, type TrashEffects } from '../../fk/uiEffects';
import * as Palette from '../../fk/kit/command';
import { fuzzyFilter } from '../fuzzy';
import { insertOperator, SEARCH_OPERATORS } from '../searchOperators';
import {
  type SwitcherEffects,
  CreatePage,
  CreateSaved,
  DeleteSaved,
  LoadRecents,
  LoadSaved,
  LoadSpaces,
  Navigate,
  readTheme,
  RunSearch,
  SetCaret,
  TrackSearch,
  WaitForSearch,
} from './command';
import { Message } from './message';
import { type Model, type SavedSearch, hasQuery } from './model';

/** What the root must do: close the switcher, open a React dialog in its place, or cycle the theme. */
export type SwitcherOverlay = 'help' | 'newBase' | 'taskBoard' | 'saveBase';

export type OutMessage =
  | Readonly<{ _tag: 'Closed' }>
  | Readonly<{ _tag: 'OpenOverlay'; overlay: SwitcherOverlay; query: string }>
  | Readonly<{ _tag: 'CycleTheme' }>;

type Effects = SwitcherEffects | TrashEffects | NavigationEffect;

type Commands = NonNullable<Update.Return<Model, Message, Effects>['commands']>;

export type Result = Readonly<{ model: Model; commands?: Commands; outMessage?: OutMessage }>;

const fromPalette = (_model: Model, result: ReturnType<typeof Palette.update>): Commands =>
  Command.mapMessages(result.commands ?? [], (message) => Message.GotPalette({ message }));

const fromDialog = (result: ReturnType<typeof Dialog.update>, wrap: (message: Dialog.Message) => Message): Commands =>
  Command.mapMessages(result.commands, wrap);

export const init = (flags: {
  id: string;
  space: string;
  subject: string;
  memberships: Readonly<Record<string, string>>;
  locale: string;
  query: string;
}): Result => {
  const palette = Palette.openUnhighlighted(Palette.init(flags.id));

  const model: Model = {
    palette: palette.model,
    saveDialog: Dialog.init({ id: `${flags.id}-save` }),
    deleteDialog: Dialog.init({ id: `${flags.id}-delete` }),
    space: flags.space,
    subject: flags.subject,
    memberships: flags.memberships,
    locale: flags.locale,
    theme: readTheme(),
    query: flags.query,
    searchSpace: '',
    version: 0,
    search: flags.query.trim() === '' ? { _tag: 'Idle' } : { _tag: 'Running' },
    lastHadResults: null,
    spaces: [],
    saved: [],
    recents: [],
    recentsChecked: false,
    saveName: '',
    savePinned: false,
    savePending: false,
    deleting: null,
    deletePending: false,
    createPending: false,
  };

  return {
    model,
    commands: [
      ...fromPalette(model, palette),
      LoadSpaces(),
      LoadSaved(),
      LoadRecents(),
      SetCaret({ id: Palette.inputId(palette.model), caret: null }),
      ...(flags.query.trim() === '' ? [] : [WaitForSearch({ version: 0 })]),
    ],
  };
};

const withQuery = (model: Model, query: string, searchSpace = model.searchSpace): Result => {
  const version = model.version + 1;
  const trimmed = query.trim();
  const next: Model = { ...model, query, searchSpace, version, search: trimmed === '' ? { _tag: 'Idle' } : { _tag: 'Running' } };

  return { model: next, commands: trimmed === '' ? [] : [WaitForSearch({ version })] };
};

const tracked = (model: Model): Commands => (model.lastHadResults === null ? [] : [TrackSearch({ hasResults: model.lastHadResults })]);

const closing = (model: Model, more: Commands = [], outMessage: OutMessage = { _tag: 'Closed' }): Result => {
  const closed = Palette.close(model.palette);
  const next = { ...model, palette: closed.model };

  return { model: next, commands: [...fromPalette(model, closed), ...tracked(model), ...more], outMessage };
};

const runSaved = (model: Model, search: SavedSearch): Result => {
  const result = withQuery(model, search.query, search.space ?? '');

  return { ...result, commands: [...(result.commands ?? []), SetCaret({ id: Palette.inputId(model.palette), caret: null })] };
};

const KINDS = new Set(['doc', 'board', 'table', 'form']);

/** A picked row. Row ids are `<kind>:<rest>`; the view builds them. */
const picked = (model: Model, id: string): Result => {
  const [kind, ...rest] = id.split(':');
  const value = rest.join(':');

  switch (kind) {
    case 'saved': {
      const search = model.saved.find((item) => item.id === value);

      return search ? runSaved(model, search) : { model };
    }

    case 'recent': {
      const page = model.recents.find((item) => `${item.space}:${item.id}` === value);

      return page ? closing(model, [Navigate({ url: `/s/${page.space}/p/${page.id}` })]) : { model };
    }

    case 'hit': {
      const hit = model.search._tag === 'Done' ? model.search.hits.find((item) => item.id === value) : undefined;

      return hit ? closing(model, [Navigate({ url: `/s/${hit.space}/p/${hit.id}` })]) : { model };
    }

    case 'save-search': {
      const opened = Dialog.open(model.saveDialog);

      return {
        model: { ...model, saveDialog: opened.model, saveName: model.query.trim().slice(0, 80), savePinned: model.searchSpace !== '' },
        commands: fromDialog(opened, (message) => Message.GotSaveDialog({ message })),
      };
    }

    case 'save-base':
      return closing(model, [], { _tag: 'OpenOverlay', overlay: 'saveBase', query: model.query.trim() });
    case 'action':
      if (KINDS.has(value))
        return model.createPending
          ? { model }
          : { model: { ...model, createPending: true }, commands: [CreatePage({ space: model.space, kind: value, locale: model.locale })] };

      if (value === 'new-base') return closing(model, [], { _tag: 'OpenOverlay', overlay: 'newBase', query: '' });

      if (value === 'new-task-board') return closing(model, [], { _tag: 'OpenOverlay', overlay: 'taskBoard', query: '' });

      if (value === 'help') return closing(model, [], { _tag: 'OpenOverlay', overlay: 'help', query: '' });

      if (value === 'cycle-theme') return closing(model, [], { _tag: 'CycleTheme' });

      if (value === 'tours') return closing(model, [Navigate({ url: `/s/${encodeURIComponent(model.space)}/tours` })]);

      return { model };
    default:
      return { model };
  }
};

const palette = (model: Model, child: Palette.Message): Result => {
  const result = Palette.update(model.palette, child);
  const next = { ...model, palette: result.model };
  const commands = fromPalette(model, result);
  const out = result.outMessage;

  if (out?._tag === 'Picked') {
    const after = picked(next, out.id);

    return { ...after, commands: [...commands, ...(after.commands ?? [])] };
  }

  if (out?._tag === 'QueryChanged') {
    const after = withQuery(next, out.query);

    return { ...after, commands: [...commands, ...(after.commands ?? [])] };
  }

  if (out?._tag === 'Closed') return { model: next, outMessage: { _tag: 'Closed' }, commands: [...commands, ...tracked(next)] };

  return { model: next, commands };
};

export const update = (model: Model, message: Message): Result => {
  switch (message._tag) {
    case 'GotPalette':
      return palette(model, message.message);
    case 'GotSaveDialog': {
      const result = Dialog.update(model.saveDialog, message.message);

      return { model: { ...model, saveDialog: result.model }, commands: fromDialog(result, (inner) => Message.GotSaveDialog({ message: inner })) };
    }

    case 'GotDeleteDialog': {
      const result = Dialog.update(model.deleteDialog, message.message);

      return {
        model: { ...model, deleteDialog: result.model, deleting: result.outMessage?._tag === 'Closed' ? null : model.deleting },
        commands: fromDialog(result, (inner) => Message.GotDeleteDialog({ message: inner })),
      };
    }

    case 'LoadedSpaces':
      return { model: { ...model, spaces: message.spaces } };
    case 'LoadedSaved':
      return { model: { ...model, saved: message.saved } };
    case 'LoadedRecents':
      return { model: { ...model, recents: message.recents, recentsChecked: true } };
    case 'SearchDue':
      return message.version === model.version && hasQuery(model)
        ? { model, commands: [RunSearch({ version: model.version, query: model.query.trim(), space: model.searchSpace })] }
        : { model };
    case 'LoadedSearch': {
      if (message.version !== model.version || !hasQuery(model)) return { model };

      return {
        model: {
          ...model,
          search: { _tag: 'Done', query: message.query, hits: message.hits },
          lastHadResults: message.hits.length > 0,
          palette: Palette.highlightAt(model.palette, fuzzyFilter(model.query, model.recents, (page) => page.title).length),
        },
      };
    }

    case 'ChangedScope':
      return withQuery(model, model.query, message.space);
    case 'PickedOperator': {
      const operator = SEARCH_OPERATORS.find((item) => item.id === message.id);

      if (!operator) return { model };
      const { query, caret } = insertOperator(model.query, operator);
      const result = withQuery(model, query);

      return { ...result, commands: [...(result.commands ?? []), SetCaret({ id: Palette.inputId(model.palette), caret })] };
    }

    case 'ChangedSaveName':
      return { model: { ...model, saveName: message.value } };
    case 'ChangedSavePinned':
      return { model: { ...model, savePinned: message.value } };
    case 'SubmittedSave': {
      const name = model.saveName.trim();

      if (name === '' || model.savePending) return { model };

      return {
        model: { ...model, savePending: true },
        commands: [
          CreateSaved({
            name,
            query: model.query.trim(),
            space: model.savePinned && model.searchSpace !== '' ? model.searchSpace : null,
            locale: model.locale,
          }),
        ],
      };
    }

    case 'SavedSearchDone': {
      const closed = Dialog.close(model.saveDialog);

      return {
        model: { ...model, saveDialog: closed.model, savePending: false },
        commands: [
          ...fromDialog(closed, (inner) => Message.GotSaveDialog({ message: inner })),
          LoadSaved(),
          SetCaret({ id: Palette.inputId(model.palette), caret: null }),
        ],
      };
    }

    case 'FailedSave':
      return { model: { ...model, savePending: false } };
    case 'OpenedDelete': {
      const opened = Dialog.open(model.deleteDialog);

      return {
        model: { ...model, deleteDialog: opened.model, deleting: message.search },
        commands: fromDialog(opened, (inner) => Message.GotDeleteDialog({ message: inner })),
      };
    }

    case 'ConfirmedDelete':
      if (!model.deleting || model.deletePending) return { model };

      return { model: { ...model, deletePending: true }, commands: [DeleteSaved({ id: model.deleting.id, locale: model.locale })] };
    case 'DeletedSaved': {
      const closed = Dialog.close(model.deleteDialog);

      return {
        model: { ...model, deleteDialog: closed.model, deletePending: false, saved: model.saved.filter((item) => item.id !== message.id) },
        commands: [...fromDialog(closed, (inner) => Message.GotDeleteDialog({ message: inner })), LoadSaved()],
      };
    }

    case 'FailedDelete': {
      const closed = Dialog.close(model.deleteDialog);

      return {
        model: { ...model, deleteDialog: closed.model, deletePending: false },
        commands: fromDialog(closed, (inner) => Message.GotDeleteDialog({ message: inner })),
      };
    }

    case 'CreatedPage':
      return closing({ ...model, createPending: false }, [Navigate({ url: message.url })]);
    case 'FailedCreate':
      return { model: { ...model, createPending: false } };
    case 'EffectFinished':
      return { model };
  }
};

/** Whether the save rows show: a finished search whose query parses to something. */
export const canSave = (model: Model): boolean => hasQuery(model) && model.search._tag === 'Done' && !isEmptySearchQuery(parseSearchQuery(model.query.trim()));
