import { type Html, type HtmlBuilder } from 'foldkit/html';
import { type T } from '../../sidebar/page/viewTypes';
import { actionIcon } from './actionIcons';
import { Message } from './message';
import { type Model } from './model';

/** History: the button that opens the dialog. Every person who can see the page has it. */
export const historyControl = (h: HtmlBuilder<Message>, t: T, model: Model): ReadonlyArray<Html> => model.context.actions === null ? [] : [h.button([
  h.Key('history'), h.Type('button'), h.AriaLabel(t('header.history')), h.Title(t('header.history')), h.OnClick(Message.HistoryOpened()),
  h.Class('inline-flex shrink-0 items-center justify-center rounded-md p-1.5 text-muted hover:bg-surface-muted hover:text-foreground max-md:min-h-10 max-md:min-w-10'),
], [actionIcon(h, 'history')])];
