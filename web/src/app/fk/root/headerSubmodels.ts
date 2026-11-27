import { type Html, type HtmlBuilder } from 'foldkit/html';
import { desktopActionsView, mobileActionsView, type Slot } from '../../header/native/actionsView';
import { headerDialogsView } from '../../header/native/dialogsView';
import { connectivityView } from '../../header/native/view';
import { bellView } from '../../header/native/notificationsView';
import { timerView } from '../../header/native/timerView';
import { iconView } from '../../header/native/iconView';
import { Message } from './message';
import { type Model } from './model';

/**
 * The native controls of the header, in the order the header view takes them: the connection pill, the bell, the timer,
 * the page icon, then the page row and the phone's More actions menu. Null while no controls exist.
 */
export const headerSubmodels = (model: Model, h: HtmlBuilder<Message>, generation: number, lifetime: number, slot: Slot): ReadonlyArray<Html> | null => {
  const header = model.header;

  if (!header) return null;
  const toParentMessage = (message: Parameters<typeof Message.Header>[0]['message']) => Message.Header({ generation, lifetime, message });
  const key = (index: number) => `header-${index}-${header.lifetime}`;

  return [
    ...[connectivityView, bellView, timerView, iconView].map((view, index) => h.submodel({ slotId: key(index), view, model: header.model, viewInputs: { locale: model.locale }, toParentMessage })),
    ...[desktopActionsView, mobileActionsView].map((view, index) => h.submodel({ slotId: key(index + 4), view, model: header.model, viewInputs: { locale: model.locale, slot }, toParentMessage })),
  ];
};

/** The modal of the header. It draws beside the shell, like the dialogs of the sidebar. */
export const headerDialogs = (model: Model, h: HtmlBuilder<Message>, generation: number, lifetime: number, slot: Slot): Html | null => {
  const header = model.header;

  return header ? h.submodel({
    slotId: `header-dialogs-${header.lifetime}`, view: headerDialogsView, model: header.model, viewInputs: { locale: model.locale, slot },
    toParentMessage: (message: Parameters<typeof Message.Header>[0]['message']) => Message.Header({ generation, lifetime, message }),
  }) : null;
};
