import { type Html, type HtmlBuilder } from 'foldkit/html';
import { defineView } from 'foldkit/submodel';
import { modal } from '../../fk/kit/modal';
import { translate } from '../../sidebar/page/viewTypes';
import { type ActionInputs } from './actionsView';
import { accessBody, accessFooter, accessTitle } from './accessView';
import { historyBody } from './historyView';
import { inviteBody } from './inviteView';
import { Message } from './message';
import { type Model } from './model';

type H = HtmlBuilder<Message>;

/** The one modal of the header, outside the header's flow: a native modal draws over everything and makes the page behind it inert. */
export const headerDialogsView = defineView<Model, Message, ActionInputs>((model, { locale, slot }, h: H): Html => {
  const t = translate(locale);
  const history = model.actions.history.open;
  const access = model.actions.access;
  const invite = access.open ? access.invite : null;

  return modal(h, {
    model: model.dialog, toParentMessage: message => Message.GotDialog({ message }), isOpen: history || access.open, size: history ? 'xl' : invite ? 'lg' : 'md',
    title: history ? t('history.panel.title') : invite ? t('invites.title') : access.open ? accessTitle(access) : '', description: '', closeLabel: t('ui.close'),
    body: history ? [historyBody(h, t, model, slot)] : invite ? [inviteBody(h, t, model, invite)] : access.open ? [accessBody(h, t, model, access)] : [],
    footer: closeButton => access.open && !invite ? accessFooter(h, model, access, closeButton) : [],
  }) ?? h.div([], []);
});
