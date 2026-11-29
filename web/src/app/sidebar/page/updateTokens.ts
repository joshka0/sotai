import { Predicate } from 'effect';
import { TokensDialog } from './accountSchemas';
import { FocusElement } from './command';
import { openDialog } from './dialogs';
import { type Message } from './message';
import { type Dialogs, type Model } from './model';
import { ClearTokenReveal, CopyRevealed, CreateToken, LoadConnections, LoadTokens, WaitCopiedClear } from './tokensCommand';
import { type Result } from './types';

type Tokens = Extract<Dialogs, { _tag: 'Tokens' }>;

export const TOKEN_NAME_INPUT = 'sidebar-token-name';

/** Opens the API tokens dialog. Opening lets go of any token an earlier dialog still held. */
export const openTokens = (model: Model): Result => openDialog(model, TokensDialog.make({ list: { _tag: 'Loading' }, connections: null, creating: null, reveal: false, tab: 'claude-code', copied: null, confirm: null, }), [ClearTokenReveal(), LoadTokens(), LoadConnections({ first: true })]);

/** A token can be made with a name and at least one scope. */
export const canCreate = (form: NonNullable<Tokens['creating']>): boolean => form.name.trim().length > 0 && (form.read || form.write);

/** The API tokens dialog: the list, the create form, the one-time reveal and the connection snippet. Null for a message that is not its own. */
export const tokensUpdate = (model: Model, message: Message): Result | null => {
  const dialog = model.dialog;

  // A token made after its dialog closed is let go at once.
  if (Predicate.isTagged(message, 'TokenCreated') && (!Predicate.isTagged(dialog, 'Tokens') || !dialog.creating?.busy)) return { model, commands: [ClearTokenReveal()] };

  if (!Predicate.isTagged(dialog, 'Tokens')) return null;
  const set = (patch: Partial<Tokens>, commands: Result['commands'] = []): Result => ({ model: { ...model, dialog: { ...dialog, ...patch } }, commands });
  const form = dialog.creating;

  switch (message._tag) {
    case 'LoadedTokens': return set({ list: message.tokens ? { _tag: 'Ready', value: message.tokens } : { _tag: 'Failed' } });
    case 'LoadedConnections': return set({ connections: message.connections });
    case 'OpenedCreateToken': return form ? { model } : set({ creating: { name: '', read: true, write: false, busy: false } }, [FocusElement({ id: TOKEN_NAME_INPUT })]);
    case 'CancelledCreateToken': return form?.busy ? { model } : set({ creating: null });
    case 'EditedTokenName': return form ? set({ creating: { ...form, name: message.value } }) : { model };
    case 'ToggledTokenScope': return form ? set({ creating: { ...form, [message.scope]: !form[message.scope] } }) : { model };
    case 'SubmittedToken': {
      if (!form || form.busy || !canCreate(form)) return { model };
      const scopes = [...(form.read ? ['read' as const] : []), ...(form.write ? ['write' as const] : [])];

      return set({ creating: { ...form, busy: true } }, [CreateToken({ name: form.name.trim(), scopes, locale: model.context.locale })]);
    }

    // The new token is in `tokenReveal` by now: the Model only learns that there is one to show.
    case 'TokenCreated': return message.ok && form ? set({ creating: null, reveal: true, copied: null }, [LoadTokens()]) : form ? set({ creating: { ...form, busy: false } }) : { model };
    case 'DismissedReveal': return set({ reveal: false, copied: null }, [ClearTokenReveal()]);
    case 'PickedMcpTab': return set({ tab: message.tab });
    case 'CopyRequested': return { model, commands: [CopyRevealed({ what: message.what, tab: dialog.tab, reveal: dialog.reveal })] };
    case 'CopiedText': return set({ copied: message.what }, [WaitCopiedClear({ what: message.what })]);
    case 'CopiedCleared': return dialog.copied === message.what ? set({ copied: null }) : { model };
    default: return null;
  }
};
