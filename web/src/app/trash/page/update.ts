import { Predicate } from 'effect';
import * as Dialog from '@foldkit/ui/dialog';
import { Command, type Update } from 'foldkit';
import { TRASH_PAGE_SIZE, type TrashApi, type TrashFilters } from '../../fk/api/trash';
import type { NavigationEffect, TrashEffects } from '../../fk/uiEffects';
import {
  EmptyTrash, EmptiedToast, ErrorToast, Invalidate, LoadList, LoadSettings, Navigate,
  PurgeItem, RestoreItem, RestoredToast, RetentionToast, SaveRetention,
} from './command';
import { Message } from './message';
import { type Model } from './model';

type Result = Update.Return<Model, Message, TrashApi | NavigationEffect | TrashEffects>;

const load = (model: Model, filters: TrashFilters, preserve: boolean): Result => {
  const generation = model.generation + 1;

  return {
    model: {
      ...model, filters, generation,
      list: preserve && Predicate.isTagged(model.list, 'Ready')
        ? { ...model.list, refreshing: true }
        : { _tag: 'Loading' },
    },
    commands: [LoadList({ filters, generation })],
  };
};

const withMore = (result: Result, ...commands: NonNullable<Result['commands']>): Result => ({
  ...result, commands: [...(result.commands ?? []), ...commands],
});

const dialogResult = (model: Model, result: ReturnType<typeof Dialog.update>): Result => ({
  model: {
    ...model,
    dialog: result.model,
    confirmation: Predicate.isTagged(result.outMessage, 'Closed') ? { _tag: 'None' } : model.confirmation,
  },
  commands: Command.mapMessages(result.commands, message => Message.GotDialogMessage({ message })),
});

export const init = (flags: { subject: string; locale: string; isAdmin: boolean; search: string; dialogId: string }): Result => {
  const filters = { space: new URLSearchParams(flags.search).get('space') ?? '', kind: '', from: '', to: '', offset: 0 };

  const model: Model = {
    subject: flags.subject, locale: flags.locale, isAdmin: flags.isAdmin, search: flags.search,
    filters, generation: 0, list: { _tag: 'Loading' }, settingsGeneration: 0, retentionDays: null, retentionInput: null,
    restorePending: false, purgePending: false, emptyPending: false, retentionPending: false,
    confirmation: { _tag: 'None' }, purgeName: '', typedName: '', dialog: Dialog.init({ id: flags.dialogId }),
  };

  const result = load(model, filters, false);

  return flags.isAdmin ? withMore(result, LoadSettings({ generation: 0 })) : result;
};

export const update = (model: Model, message: Message): Result => Message.match<Result>(message, {
  ChangedLocale: ({ locale }) => ({ model: { ...model, locale } }),
  ChangedAdmin: ({ isAdmin }) => {
    if (isAdmin === model.isAdmin) return { model };
    const settingsGeneration = model.settingsGeneration + 1;
    const next = { ...model, isAdmin, settingsGeneration, retentionDays: null, retentionInput: null };

    return isAdmin ? { model: next, commands: [LoadSettings({ generation: settingsGeneration })] } : { model: next };
  },
  ChangedSearch: ({ search }) => {
    if (search === model.search) return { model };
    const space = new URLSearchParams(search).get('space') ?? '';
    const next = { ...model, search };

    return space === model.filters.space ? { model: next } : load(next, { ...model.filters, space, offset: 0 }, false);
  },
  ChangedFilter: ({ filter, value }) => {
    if (model.filters[filter] === value) return { model };
    const filters = { ...model.filters, [filter]: value, offset: 0 };

    if (filter !== 'space') return load(model, filters, false);
    const params = new URLSearchParams(model.search);

    if (value) params.set('space', value); else params.delete('space');
    const query = params.toString();
    const search = query ? `?${query}` : '';

    return withMore(load({ ...model, search }, filters, false), Navigate({ url: `/trash${search}` }));
  },
  PreviousPage: () => model.filters.offset === 0 ? { model }
    : load(model, { ...model.filters, offset: Math.max(0, model.filters.offset - TRASH_PAGE_SIZE) }, false),
  NextPage: () => !Predicate.isTagged(model.list, 'Ready') || model.filters.offset + TRASH_PAGE_SIZE >= model.list.data.total ? { model }
    : load(model, { ...model.filters, offset: model.filters.offset + TRASH_PAGE_SIZE }, false),
  Focused: () => Predicate.isTagged(model.list, 'Loading') || (Predicate.isTagged(model.list, 'Ready') && model.list.refreshing)
    ? { model } : load(model, model.filters, true),
  LoadedList: ({ generation, data }) => generation !== model.generation ? { model }
    : { model: { ...model, list: { _tag: 'Ready', data, refreshing: false, failed: false } } },
  FailedList: ({ generation, denied }) => {
    if (generation !== model.generation) return { model };

    const list = !denied && Predicate.isTagged(model.list, 'Ready')
      ? { ...model.list, refreshing: false, failed: true }
      : { _tag: 'Failed' as const };

    return { model: { ...model, list } };
  },
  LoadedSettings: ({ generation, retentionDays }) => generation !== model.settingsGeneration
    ? { model } : { model: { ...model, retentionDays } },
  FailedSettings: () => ({ model }),
  Restore: ({ item }) => model.restorePending ? { model } : {
    model: { ...model, restorePending: true },
    commands: [RestoreItem({ item, locale: model.locale })],
  },
  Restored: ({ item, result }) => withMore(load({ ...model, restorePending: false }, model.filters, true),
    Invalidate({ space: result.space, spaces: true }), RestoredToast({ item, result, locale: model.locale })),
  FailedRestore: ({ text }) => ({ model: { ...model, restorePending: false }, commands: [ErrorToast({ text })] }),
  OpenPurge: ({ item, name }) => dialogResult({ ...model, confirmation: { _tag: 'Purge', item }, purgeName: name, typedName: '' }, Dialog.open(model.dialog)),
  OpenEmpty: () => !Predicate.isTagged(model.list, 'Ready') || model.list.data.total === 0 ? { model }
    : dialogResult({ ...model, confirmation: { _tag: 'Empty' } }, Dialog.open(model.dialog)),
  Confirm: () => {
    if (Predicate.isTagged(model.confirmation, 'Purge') && !model.purgePending && model.typedName === model.purgeName) return {
      model: { ...model, purgePending: true },
      commands: [PurgeItem({ id: model.confirmation.item.id, locale: model.locale })],
    };

    if (Predicate.isTagged(model.confirmation, 'Empty') && !model.emptyPending) return {
      model: { ...model, emptyPending: true },
      commands: [EmptyTrash({ space: model.filters.space, locale: model.locale })],
    };

    return { model };
  },
  ChangedTypedName: ({ value }) => ({ model: { ...model, typedName: value } }),
  GuardedTypedName: () => ({ model }),
  GotDialogMessage: ({ message: child }) => dialogResult(model, Dialog.update(model.dialog, child)),
  Purged: () => {
    const closed = dialogResult({ ...model, purgePending: false }, Dialog.close(model.dialog));
    const refreshed = load(closed.model, model.filters, true);

    return withMore(refreshed, ...(closed.commands ?? []), Invalidate({ space: null, spaces: false }));
  },
  FailedPurge: ({ text }) => withMore(dialogResult({ ...model, purgePending: false }, Dialog.close(model.dialog)), ErrorToast({ text })),
  Emptied: ({ removed }) => {
    const closed = dialogResult({ ...model, emptyPending: false }, Dialog.close(model.dialog));
    const refreshed = load(closed.model, model.filters, true);

    return withMore(refreshed, ...(closed.commands ?? []), Invalidate({ space: null, spaces: false }), EmptiedToast({ removed, locale: model.locale }));
  },
  FailedEmpty: ({ text }) => withMore(dialogResult({ ...model, emptyPending: false }, Dialog.close(model.dialog)), ErrorToast({ text })),
  EmptyOutcomeUnknown: ({ text }) => {
    const closed = dialogResult({ ...model, emptyPending: false }, Dialog.close(model.dialog));

    return withMore(load(closed.model, model.filters, false), ...(closed.commands ?? []),
      Invalidate({ space: null, spaces: false }), ErrorToast({ text }));
  },
  ChangedRetention: ({ value }) => ({ model: { ...model, retentionInput: value } }),
  SaveRetention: () => {
    if (!model.isAdmin || model.retentionPending || model.retentionInput === null) return { model };
    const parsed = Number.parseInt(model.retentionInput, 10);

    return {
      model: { ...model, retentionPending: true, settingsGeneration: model.settingsGeneration + 1 },
      commands: [SaveRetention({ retentionDays: Number.isFinite(parsed) && parsed > 0 ? parsed : null, locale: model.locale })],
    };
  },
  SavedRetention: ({ retentionDays }) => ({
    model: { ...model, retentionPending: false, retentionDays, retentionInput: null },
    commands: [RetentionToast({ locale: model.locale })],
  }),
  FailedRetention: ({ text }) => ({ model: { ...model, retentionPending: false }, commands: [ErrorToast({ text })] }),
  Navigate: ({ url }) => ({ model, commands: [Navigate({ url })] }),
  NavigationSent: () => ({ model }),
  ToastSent: () => ({ model }),
  Invalidated: () => ({ model }),
});
