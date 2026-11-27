import { type Html } from 'foldkit/html';
import { buttonClass } from '../../fk/kit/button';
import { userEntries } from './entries';
import { Message } from './message';
import { type Model } from './model';
import { menuPanel } from './menuView';
import { type H, type T } from './viewTypes';
import { clickAndMark, msgMark } from './agentMarks';

/** Initials of the first and last word of a name; a single word gives its first two letters; no name gives `?`. */
export const initials = (name: string): string => {
  const words = name.trim().split(/\s+/).filter(Boolean);

  if (words.length === 0) return '?';
  const first = words[0] ?? '';
  const last = words[words.length - 1] ?? '';

  return words.length === 1 ? first.slice(0, 2).toUpperCase() : (first.slice(0, 1) + last.slice(0, 1)).toUpperCase();
};

/** A person's circle with initials. It is decorative: the name sits beside it as text. */
export const avatar = (h: H, name: string): Html =>
  h.span([h.AriaHidden(true), h.Class('avatar kit-avatar kit-avatar--sm kit-avatar--accent')], [h.span([h.Class('avatar__fallback')], [initials(name)])]);

/** The last row of the sidebar: the person's avatar and name, opening the user menu. */
export const userMenu = (h: H, t: T, model: Model): Html => {
  const open = model.popup?._tag === 'UserMenu';
  const { userName, isAdmin, errorReporting } = model.context;

  return h.div([h.Key('user-menu'), h.Class('shrink-0 border-t border-border p-2')], [
    h.button([
      h.Id('sidebar-user-menu-trigger'), h.Type('button'), h.AriaLabel(t('auth.userMenu.label')), h.AriaHasPopup('menu'), h.AriaExpanded(open),
      ...clickAndMark(h, open ? Message.ClosedPopup({ restoreFocus: false }) : Message.OpenedPopup({ popup: { _tag: 'UserMenu' } })),
      h.DataAttribute('slot', 'button'), h.Class(`${buttonClass('ghost', 'md', false)} h-auto w-full min-w-0 justify-start gap-2 px-1 py-0.5 text-left`),
    ], [avatar(h, userName), h.span([h.Class('min-w-0 flex-1 truncate text-sm font-medium text-foreground')], [userName])]),
    ...(open ? [menuPanel(h, {
      id: 'sidebar-user-menu', label: t('auth.userMenu.label'), buttonId: 'sidebar-user-menu-trigger', placement: 'top-start',
      entries: userEntries(t, { isAdmin, analytics: model.assistantAccess, errorReporting }),
      // A quiet credit line: a brand tagline, so it stays in English in every language.
      footer: h.div([h.Key('credit'), h.Class('px-2.5 pb-0.5 pt-1.5 text-[10px] leading-none text-muted')], [
        'Powered by ', h.a([h.Href('https://github.com/joshka0/sotai'), h.Attribute('target', '_blank'), h.Attribute('rel', 'noopener noreferrer'),
          h.OnClick(Message.ClosedPopup({ restoreFocus: false })), msgMark(h, Message.ClosedPopup({ restoreFocus: false })), h.Class('hover:underline')], ['Sotai']),
      ]),
    })] : []),
  ]);
};
