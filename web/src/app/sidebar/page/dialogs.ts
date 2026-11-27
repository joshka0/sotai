import * as Dialog from '@foldkit/ui/dialog';
import { Command } from 'foldkit';
import { FocusElement } from './command';
import { Message } from './message';
import { type Dialogs, type Model } from './model';
import { ClearScreenshot } from './reportCommand';
import { ClearTokenReveal } from './tokensCommand';
import { type Result } from './types';

const lift = (result: ReturnType<typeof Dialog.update>) => Command.mapMessages(result.commands, message => Message.GotDialog({ message }));

/** The dialogs the user menu opens: its item is gone when they close, so they give focus back to the menu button. */
const FROM_USER_MENU: ReadonlyArray<NonNullable<Dialogs['_tag']>> = ['Settings', 'Tokens', 'AssistantSettings', 'ConfluenceCredentials', 'ConfluenceImport'];

/** What a dialog leaves behind when it closes: the user menu dialogs give focus back to the menu (nothing takes it when sign-out removed the trigger first), Report lets go of its screenshot and API tokens let go of the new token. */
const afterClose = (dialog: Dialogs | null): NonNullable<Result['commands']> => {
  if (dialog && FROM_USER_MENU.includes(dialog._tag)) return [...(dialog._tag === 'Tokens' ? [ClearTokenReveal()] : []), FocusElement({ id: 'sidebar-user-menu-trigger' })];

  return dialog?._tag === 'Report' ? [ClearScreenshot({})] : [];
};

/** Opens a dialog: the kit dialog traps focus, closes on Escape and gives focus back to what opened it. */
export const openDialog = (model: Model, dialog: Dialogs, more: Result['commands'] = []): Result => {
  const opened = Dialog.open(model.dialogModel);

  return { model: { ...model, dialog, popup: null, dialogModel: opened.model }, commands: [...lift(opened), ...(more ?? [])] };
};

export const closeDialog = (model: Model): Result => {
  const closed = Dialog.close(model.dialogModel);

  return { model: { ...model, dialog: null, dialogModel: closed.model }, commands: [...lift(closed), ...afterClose(model.dialog)] };
};

export const gotDialog = (model: Model, message: Dialog.Message): Result => {
  const result = Dialog.update(model.dialogModel, message);
  const closed = result.outMessage?._tag === 'Closed';

  return { model: { ...model, dialogModel: result.model, dialog: closed ? null : model.dialog }, commands: [...lift(result), ...(closed ? afterClose(model.dialog) : [])] };
};
