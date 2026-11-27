import { type Html, type HtmlBuilder } from 'foldkit/html';
import { guestRoleKey, type GuestEntry } from '../../guestAccess';
import { Message as FolderMessage } from '../../folder/page/message';
import { icon } from '../../sidebar/page/icons';
import { Message } from './message';
import { type Model } from './model';
import { isGuest } from './rules';
import { type ViewInputs } from './viewTypes';

const entryUrl = (space: string, entry: GuestEntry): string =>
  entry.kind === 'folder' ? `/s/${space}/d/${entry.path}` : `/s/${space}/p/${entry.id}`;

/**
 * B1 of the guest view (ADR 0038): a guest is told why they see only part of the space, with each top-level entry they
 * can open and what they can do there, in the words of the sidebar labels. A member never gets it.
 */
export const guestNotice = (h: HtmlBuilder<Message>, { t }: ViewInputs, model: Model): Html | null => {
  if (!isGuest(model)) return null;
  const entries = model.guest._tag === 'Ready' ? model.guest.value : [];

  return h.section([h.DataAttribute('guest-notice', ''), h.AriaLabelledBy('space-home-guest-title'),
    h.Class('mx-auto mt-4 flex max-w-3xl flex-col gap-3 rounded-xl border border-border bg-surface-muted px-5 py-4 dark:bg-surface-muted')], [
    h.h2([h.Id('space-home-guest-title'), h.Class('text-sm font-semibold text-foreground dark:text-foreground')], [t('guestAccess.notice.title')]),
    h.p([h.Class('text-sm text-muted')], [t('guestAccess.notice.body')]),
    entries.length === 0 ? null : h.ul([h.AriaLabel(t('guestAccess.notice.entries')), h.Class('flex flex-col gap-1')], entries.map(entry => {
      const url = entryUrl(model.space, entry);
      const role = t(guestRoleKey(entry.role));

      return h.li([h.Key(entry.id), h.DataAttribute('guest-entry', entry.id), h.Class('flex items-center gap-2')], [
        h.a([h.Href(url), h.OnClick(Message.Folder({ message: FolderMessage.Open({ url }) })),
          h.Class('flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1 text-sm hover:bg-surface dark:hover:bg-surface')], [
          icon(h, entry.kind === 'folder' ? 'folder' : 'fileText', 'size-3.5 shrink-0 opacity-60'),
          h.span([h.Class('truncate text-foreground dark:text-foreground')], [entry.title]),
        ]),
        h.span([h.DataAttribute('guest-role', entry.role), h.Title(t('guestAccess.roleLabel', { role })), h.Class('shrink-0 text-xs text-muted')], [role]),
      ]);
    })),
  ]);
};
