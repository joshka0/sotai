import { type Html, type HtmlBuilder } from 'foldkit/html';
import { actionIcon } from './actionIcons';
import { Message } from './message';
import { type Model } from './model';

/**
 * Page access: the lock that opens the access dialog of the page. For a person who may see it (a manager or an admin),
 * it also says who can open the page: Restricted, or Space members. The words are the React button's, which has no keys.
 */
export const accessControl = (h: HtmlBuilder<Message>, model: Model): ReadonlyArray<Html> => {
  const target = model.context.actions;

  if (!target) return [];
  const restricted = model.actions.access.restricted;
  const state = restricted === null ? undefined : restricted ? 'Restricted' : 'Space members';
  const label = state ? `Page access: ${state}` : 'Page access';

  return [h.button([
    h.Key('access'), h.Type('button'), h.AriaLabel(label), h.Title(label), h.OnClick(Message.AccessOpened({ id: target.pageId, title: target.title })),
    h.Class(`${state ? 'kit-bar-button h-8' : 'inline-flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-surface-muted'} max-md:min-h-10 max-md:min-w-10`),
  ], [actionIcon(h, 'lock'), ...(state ? [state] : [])])];
};
