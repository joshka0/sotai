import { Predicate } from 'effect';
import { AssistantSettingsDialog } from './accountSchemas';
import { type AssistantSettingsValue } from './accountSchemas';
import { CheckAssistantKey, LoadAssistantModels, LoadAssistantSettings, SaveAssistantKey, UpdateAssistantModel } from './assistantCommand';
import { openDialog } from './dialogs';
import { type Message } from './message';
import { type Dialogs, type Model } from './model';
import { type Result } from './types';

type AssistantSettings = Extract<Dialogs, { _tag: 'AssistantSettings' }>;

export type Cursor = Extract<AssistantSettingsValue, { runtime: 'cursor' }>;

/** The Cursor settings, the only variant with keys and a model choice. Off and Bedrock are summarised, and a failed read has none. */
export const cursorOf = (dialog: AssistantSettings): Cursor | undefined =>
  Predicate.isTagged(dialog.settings, 'Ready') && dialog.settings.value.runtime === 'cursor' ? dialog.settings.value : undefined;

/** The instance admin turned personal keys off: the shared key serves everyone. */
export const personalDisabled = (cursor: Cursor | undefined): boolean => cursor?.personalKeysAllowed === false;

/** The key field and its save button need a server that can load the Cursor SDK and encrypt the key. */
export const canStoreKey = (cursor: Cursor | undefined): boolean => Boolean(cursor?.runtimeAvailable && cursor.encryptionAvailable);

export const openAssistantSettings = (model: Model): Result => openDialog(model, AssistantSettingsDialog.make({ settings: { _tag: 'Loading' }, models: { _tag: 'Loading' }, hasKey: false, working: 'none', confirm: null, }), [LoadAssistantSettings({ space: model.context.space })]);

/** The assistant settings dialog: where the key in use comes from, the personal key and the model. Null for a message that is not its own. */
export const assistantUpdate = (model: Model, message: Message): Result | null => {
  const dialog = model.dialog;

  if (!Predicate.isTagged(dialog, 'AssistantSettings')) return null;
  const set = (patch: Partial<AssistantSettings>, commands: Result['commands'] = []): Result => ({ model: { ...model, dialog: { ...dialog, ...patch } }, commands });
  const where = { space: model.context.space, locale: model.context.locale };
  const cursor = cursorOf(dialog);
  const idle = dialog.working === 'none' && !dialog.confirm?.pending;

  switch (message._tag) {
    case 'LoadedAssistantSettings': {
      const settings = message.settings;

      return set({ settings: settings ? { _tag: 'Ready', value: settings } : { _tag: 'Failed' } }, settings?.runtime === 'cursor' ? [LoadAssistantModels({ space: where.space })] : []);
    }

    case 'LoadedAssistantModels': return set({ models: message.models ? { _tag: 'Ready', value: message.models } : { _tag: 'Failed' } });
    case 'TypedAssistantKey': return set({ hasKey: message.filled });
    case 'SubmittedAssistantKey': {
      if (!dialog.hasKey || !idle || personalDisabled(cursor) || !canStoreKey(cursor)) return { model };

      return set({ working: 'save' }, [SaveAssistantKey({ locale: where.locale })]);
    }

    case 'RequestedKeyCheck': return idle && cursor?.apiKeyConfigured && cursor.runtimeAvailable ? set({ working: 'check' }, [CheckAssistantKey(where)]) : { model };
    case 'ChoseAssistantModel': return idle && cursor?.apiKeyConfigured ? set({ working: 'model' }, [UpdateAssistantModel({ ...where, model: message.model })]) : { model };
    // A saved key left the field (the command cleared it); a changed key or model makes the shown settings stale.
    case 'AssistantWorkSettled': return set({ working: 'none', ...(message.work === 'save' && message.ok ? { hasKey: false } : {}) },
      message.ok && message.work !== 'check' ? [LoadAssistantSettings({ space: where.space })] : []);
    default: return null;
  }
};
