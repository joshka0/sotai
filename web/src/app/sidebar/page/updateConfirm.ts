import { type ConfirmState } from './accountSchemas';
import { ForgetAssistantKey, LoadAssistantSettings } from './assistantCommand';
import { LoadConfluenceCredentials, DeleteConfluenceCredential } from './confluenceCommand';
import { ShowConfirm } from './confirm';
import { type Message } from './message';
import { type Dialogs, type Model } from './model';
import { DisconnectApp, LoadConnections, LoadTokens, RevokeToken } from './tokensCommand';
import { type Result } from './types';

type WithConfirm = Extract<Dialogs, { confirm: ConfirmState | null }>;

/** Which confirmations each dialog asks. */
const OWN: Readonly<Record<WithConfirm['_tag'], ReadonlyArray<ConfirmState['kind']>>> = {
  Tokens: ['token', 'app'], ConfluenceCredentials: ['credential'], AssistantSettings: ['forget'],
};

const withConfirm = (dialog: Dialogs | null): WithConfirm | null =>
  dialog?._tag === 'Tokens' || dialog?._tag === 'ConfluenceCredentials' || dialog?._tag === 'AssistantSettings' ? dialog : null;

/** The question and answer of "Revoke", "Disconnect", "Delete" and "Forget my key", for the dialogs that ask one. Null for a message that is not its own. */
export const confirmUpdate = (model: Model, message: Message): Result | null => {
  const dialog = withConfirm(model.dialog);

  if (!dialog) return null;
  const confirm = dialog.confirm;

  const set = (next: ConfirmState | null, commands: Result['commands'] = [], working?: 'none' | 'forget'): Result => ({
    model: { ...model, dialog: { ...dialog, confirm: next, ...(working && dialog._tag === 'AssistantSettings' ? { working } : {}) } as Dialogs }, commands,
  });

  const where = { space: model.context.space, locale: model.context.locale };

  switch (message._tag) {
    case 'AskedConfirm': {
      if (!OWN[dialog._tag].includes(message.kind) || confirm?.pending) return { model };

      if (dialog._tag === 'AssistantSettings' && dialog.working !== 'none') return { model };

      return set({ kind: message.kind, id: message.id, pending: false }, [ShowConfirm()]);
    }

    case 'CancelledConfirm': return confirm && !confirm.pending ? set(null) : { model };
    case 'ConfirmedConfirm': {
      if (!confirm || confirm.pending) return { model };
      const send = { id: confirm.id, locale: where.locale };

      const command = confirm.kind === 'token' ? RevokeToken(send) : confirm.kind === 'app' ? DisconnectApp(send)
        : confirm.kind === 'credential' ? DeleteConfluenceCredential(send) : ForgetAssistantKey({ locale: where.locale });

      return set({ ...confirm, pending: true }, [command], confirm.kind === 'forget' ? 'forget' : undefined);
    }

    case 'ConfirmSettled': {
      if (!OWN[dialog._tag].includes(message.kind)) return { model };

      // A refused revoke, disconnect or delete keeps the question open to try again. A refused "forget" closes it: nothing is left to ask.
      if (!message.ok) return message.kind === 'forget' ? set(null, [], 'none') : confirm ? set({ ...confirm, pending: false }) : { model };

      const reload = message.kind === 'token' ? [LoadTokens()] : message.kind === 'app' ? [LoadConnections({ first: false })]
        : message.kind === 'credential' ? [LoadConfluenceCredentials()] : [LoadAssistantSettings({ space: where.space })];

      return set(null, reload, message.kind === 'forget' ? 'none' : undefined);
    }

    default: return null;
  }
};
