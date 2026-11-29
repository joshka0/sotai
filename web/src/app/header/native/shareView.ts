import { type Html, type HtmlBuilder } from 'foldkit/html';
import { buttonClass } from '../../fk/kit/button';
import { type T } from '../../sidebar/page/viewTypes';
import { actionIcon } from './actionIcons';
import { SharePanel } from './bellMount';
import { inlineConfirm } from './confirmView';
import { Message } from './message';
import { type Model } from './model';
import { controlId, type Placement } from './placement';
import { heldLink } from './shareLinks';
import { REVOKE_CANCEL } from './shareUpdate';

type H = HtmlBuilder<Message>;

/** The React panel showed this sentence as fixed English. The bundles are over the file size limit, so it has no key yet: add `share.note` when they are split. */
const NOTE = 'Links allow viewing this page and its readable descendants. They do not allow editing.';

/** The React field showed these two as fixed English as well: add `share.expiresAt` and `share.expiresAtOptional`. */
const EXPIRES = 'Expires at';

const EXPIRES_OPTIONAL = 'Expires at (optional)';

const ROW_BUTTON = 'shrink-0 rounded p-1 text-muted hover:bg-surface-muted';

const confirm = (h: H, t: T, busy: boolean): Html => h.div([h.Class('m-1')], [inlineConfirm(h, {
  title: t('share.revokeConfirmTitle'), body: t('share.revokeConfirmBody', { mode: t('share.mode.view') }), confirmLabel: t('ui.revoke'), cancelLabel: t('ui.cancel'),
  busy, cancelId: REVOKE_CANCEL, onCancel: Message.ShareRevokeCancelled(), onConfirm: Message.ShareRevokeConfirmed(),
})]);

const linkRow = (h: H, t: T, id: string, markdown: boolean): Html | null => {
  const link = heldLink(id);

  if (!link) return null;
  const address = markdown ? link.mdUrl : link.url;

  return h.div([h.Key(id), h.Class('flex items-center gap-1 p-1')], [
    h.a([h.Href(address), h.Target('_blank'), h.Rel('noopener noreferrer'), h.Class('min-w-0 flex-1 truncate text-xs underline')], [address]),
    h.button([h.Type('button'), h.AriaLabel(t('share.copyLink')), h.OnClick(Message.ShareCopyRequested({ id })), h.Class(ROW_BUTTON)], [actionIcon(h, 'copy', 'size-[13px]')]),
    h.button([h.Type('button'), h.AriaLabel(t('share.revokeLink')), h.OnClick(Message.ShareRevokeAsked({ id })), h.Class(ROW_BUTTON)], [actionIcon(h, 'trash2', 'size-[13px]')]),
  ]);
};

const panel = (h: H, t: T, model: Model, buttonId: string): Html => {
  const state = model.actions.share;
  const links = state.links;

  return h.div([
    h.Key('panel'), h.Role('dialog'), h.AriaLabel(t('share.button')), h.DataAttribute('header-panel', ''), h.Style({ visibility: 'hidden' }), h.OnMount(SharePanel({ buttonId })),
    h.Class('absolute z-[80] max-h-[80vh] w-72 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-lg border border-border bg-surface p-1 text-sm text-foreground shadow-lg'),
  ], state.failed ? [h.p([h.Class('p-2 text-xs')], [t('share.createFailed')])] : [
    ...(state.revoking === null ? [] : [confirm(h, t, state.busy)]),
    h.p([h.Class('p-2 text-xs text-muted')], [NOTE]),
    ...(links === null ? [h.p([h.Class('p-2 text-xs')], [t('ui.loading')])] : links.map(id => linkRow(h, t, id, state.markdown))),
    ...(links && links.length > 0 ? [h.label([h.Class('flex items-start gap-2 p-2')], [
      h.input([h.Type('checkbox'), h.Class('mt-0.5'), h.Checked(state.markdown), h.OnChange(() => Message.ShareMarkdown({ value: !state.markdown }))]),
      h.span([h.Class('flex flex-col')], [t('share.asMarkdown'), h.span([h.Class('text-xs text-muted')], [t('share.asMarkdownHint')])]),
    ])] : []),
    h.label([h.Class('flex flex-col gap-1 p-2 text-xs')], [
      h.span([h.AriaHidden(true)], [EXPIRES_OPTIONAL]),
      h.input([h.Type('datetime-local'), h.AriaLabel(EXPIRES), h.Value(state.expiry), h.OnInput(value => Message.ShareExpiry({ value })),
        h.Class('rounded-md border border-border bg-surface px-2 py-1 text-sm text-foreground')]),
    ]),
    ...(links === null ? [] : [h.button([
      h.Type('button'), h.Disabled(state.creating), h.OnClick(Message.ShareCreateRequested()),
      h.Class('flex items-center gap-2 p-2 text-sm disabled:opacity-50'),
    ], [actionIcon(h, 'link2', 'size-3.5'), state.creating ? t('share.creating') : t('share.createLink')])]),
  ]);
};

/** Share, for an editor or an admin. The panel opens at the control that was pressed. */
export const shareControl = (h: H, t: T, model: Model, placement: Placement): ReadonlyArray<Html> => {
  const target = model.context.actions;

  if (!target?.canEdit) return [];
  const id = controlId('share', placement);
  const open = model.actions.share.open === placement;

  return [h.div([h.Key('share'), h.Class('relative shrink-0')], [
    h.button([h.Id(id), h.Type('button'), h.AriaLabel(t('share.button')), h.Title(t('share.button')), h.AriaHasPopup('dialog'), h.AriaExpanded(open),
      h.OnClick(Message.ShareToggled({ placement })), h.Class(buttonClass('primary', 'md', false, 'h-8 px-3'))], [
      h.span([h.Class('flex items-center gap-1.5')], [actionIcon(h, 'share'), t('share.button')]),
    ]),
    ...(open ? [panel(h, t, model, id)] : []),
  ])];
};
