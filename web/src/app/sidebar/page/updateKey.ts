import { openDialog } from './dialogs';
import { LoadKey, RemoveKey, SaveKey } from './keyCommand';
import { type Message } from './message';
import { type Dialogs, type Model } from './model';
import { type Result } from './types';

type AssistantKey = Extract<Dialogs, { _tag: 'AssistantKey' }>;

export const openKey = (model: Model): Result => openDialog({ ...model, popup: null }, {
  _tag: 'AssistantKey', info: { _tag: 'Loading' }, hasKey: false, confirmRemove: false, saving: false, removing: false, error: null, pending: false,
}, [LoadKey({ space: model.context.space, locale: model.context.locale })]);

/** A key can be stored only when the server can load the Cursor SDK and has a secret to encrypt with. */
export const canStore = (dialog: AssistantKey): boolean => dialog.info._tag === 'Ready' && dialog.info.value.runtimeAvailable && dialog.info.value.encryptionAvailable;

export const busy = (dialog: AssistantKey): boolean => dialog.saving || dialog.removing;

export const submitKey = (model: Model): Result => {
  const dialog = model.dialog;

  if (dialog?._tag !== 'AssistantKey') return { model };

  if (!dialog.hasKey || busy(dialog) || !canStore(dialog)) return { model };

  return { model: { ...model, dialog: { ...dialog, saving: true } }, commands: [SaveKey({ space: model.context.space, locale: model.context.locale })] };
};

export const keyUpdate = (model: Model, message: Message): Result | null => {
  const dialog = model.dialog;

  if (dialog?._tag !== 'AssistantKey') return null;
  const set = (patch: Partial<AssistantKey>, commands: Result['commands'] = []): Result => ({ model: { ...model, dialog: { ...dialog, ...patch } }, commands });
  const where = { space: model.context.space, locale: model.context.locale };

  switch (message._tag) {
    case 'LoadedKey': return message.info ? set({ info: { _tag: 'Ready', value: message.info } }) : set({ info: { _tag: 'Failed' }, error: message.error });
    case 'TypedKey': return set({ hasKey: message.filled });
    // A saved key clears the field and the card reads again; a refused one keeps the field so it can be fixed.
    case 'SavedKey': return message.ok ? set({ saving: false, hasKey: false }, [LoadKey(where)]) : set({ saving: false });
    case 'AskedRemoveKey': return busy(dialog) ? { model } : set({ confirmRemove: true });
    case 'CancelledRemoveKey': return set({ confirmRemove: false });
    case 'ConfirmedRemoveKey': return dialog.confirmRemove && !busy(dialog) ? set({ confirmRemove: false, removing: true }, [RemoveKey(where)]) : { model };
    case 'RemovedKey': return set({ removing: false }, message.ok ? [LoadKey(where)] : []);
    default: return null;
  }
};
