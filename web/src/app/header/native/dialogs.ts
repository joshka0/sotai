import * as Dialog from '@foldkit/ui/dialog';
import { Command } from 'foldkit';
import { closedAccess } from './accessModel';
import { type Actions } from './actionsModel';
import { ClearHistory } from './historyCommand';
import { ClearInviteLink } from './inviteCommand';
import { initHistory } from './historyModel';
import { Message } from './message';
import { type Model } from './model';
import { type Result } from './update';

const lift = (result: ReturnType<typeof Dialog.update>) => Command.mapMessages(result.commands, message => Message.GotDialog({ message }));

/** What closing the dialog leaves: its parts start over, the other controls keep their state. */
const closedActions = (actions: Actions): Actions => ({ ...actions, history: initHistory, access: closedAccess(actions.access) });

/** Opens the one modal of the header: the kit dialog traps focus, closes on Escape and gives focus back to what opened it. The More actions menu closes. */
export const openDialog = (model: Model, actions: Partial<Actions>, more: NonNullable<Result['commands']> = []): Result => {
  const opened = Dialog.open(model.dialog);

  return { model: { ...model, dialog: opened.model, actions: { ...model.actions, ...actions, more: false } }, commands: [...lift(opened), ...more] };
};

export const closeDialog = (model: Model): Result => {
  const closed = Dialog.close(model.dialog);

  return { model: { ...model, dialog: closed.model, actions: closedActions(model.actions) }, commands: [...lift(closed), ClearHistory(), ClearInviteLink()] };
};

export const gotDialog = (model: Model, message: Dialog.Message): Result => {
  const result = Dialog.update(model.dialog, message);
  const closed = result.outMessage?._tag === 'Closed';

  return { model: { ...model, dialog: result.model, actions: closed ? closedActions(model.actions) : model.actions }, commands: [...lift(result), ...(closed ? [ClearHistory(), ClearInviteLink()] : [])] };
};

/** A dialog that stays open for a page that is gone would leave a modal with nothing in it: it closes when the page changes. */
export const isDialogOpen = (model: Model): boolean => model.dialog.isOpen;

