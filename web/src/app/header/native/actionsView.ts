import { type Html, type HtmlBuilder } from 'foldkit/html';
import { defineView } from 'foldkit/submodel';
import { api } from '../../api';
import { isStarred } from '../../stars';
import { translate, type T } from '../../sidebar/page/viewTypes';
import { actionIcon } from './actionIcons';
import { type Placement } from './placement';
import { exportControl } from './exportView';
import { shareControl } from './shareView';
import { historyControl } from './historyControl';
import { accessControl } from './accessControl';
import { FILE_INPUT } from './actionsCommand';
import { MorePanel } from './bellMount';
import { Message } from './message';
import { type Model } from './model';
import { MORE_TRIGGER } from './actionsUpdate';

type H = HtmlBuilder<Message>;

/** The place the History dialog gives to the Markdown of a version, which React still draws: a function in the view inputs, never a built element. */
export type Slot = (name: 'history', className?: string) => Html;

export type ActionInputs = Readonly<{ locale: string; slot: Slot }>;

/** One look for the icon buttons of the header; a phone gets a 40 px touch target. */
export const ICON_BUTTON = 'inline-flex shrink-0 items-center justify-center rounded-md p-1.5 text-muted hover:bg-surface-muted hover:text-foreground max-md:min-h-10 max-md:min-w-10';

const fileControls = (h: H, t: T, model: Model): ReadonlyArray<Html> => {
  const target = model.context.actions;

  if (!target?.fileActions) return [];
  const replaceLabel = t('files.replace.action');

  return [
    ...(target.canEdit ? [h.button([
      h.Key('replace'), h.Type('button'), h.AriaLabel(replaceLabel), h.Title(replaceLabel), h.Disabled(model.actions.replacing), h.OnClick(Message.ReplaceRequested()),
      h.Class(`${ICON_BUTTON} disabled:opacity-50`),
    ], [actionIcon(h, 'refreshCw', model.actions.replacing ? 'size-[15px] animate-spin' : 'size-[15px]')])] : []),
    h.a([h.Key('open'), h.Href(api.pageFileUrl(target.pageId)), h.Target('_blank'), h.Rel('noopener noreferrer'), h.AriaLabel(t('routes.pdf.openInNewTab')), h.Title(t('routes.pdf.openInNewTab')), h.Class(ICON_BUTTON)], [actionIcon(h, 'externalLink')]),
    h.a([h.Key('download'), h.Href(api.pageFileUrl(target.pageId, true)), h.AriaLabel(t('routes.pdf.download')), h.Title(t('routes.pdf.download')), h.Class(ICON_BUTTON)], [actionIcon(h, 'download')]),
  ];
};

const createFormButton = (h: H, t: T, model: Model): ReadonlyArray<Html> => {
  const target = model.context.actions;

  if (!target?.canEdit || !target.table) return [];

  return [h.button([
    h.Key('create-form'), h.Type('button'), h.AriaLabel(t('routes.form.createFromTable')), h.Title(t('routes.form.createFromTable')),
    h.Disabled(model.actions.creatingForm), h.OnClick(Message.FormRequested()), h.Class(`${ICON_BUTTON} disabled:opacity-50`),
  ], [actionIcon(h, 'clipboardList')])];
};

const starButton = (h: H, t: T, model: Model): Html => {
  const pageId = model.context.actions?.pageId ?? '';
  const starred = isStarred(model.actions.stars ?? undefined, 'page', pageId);
  const label = t(starred ? 'star.remove' : 'star.add', { noun: t('star.noun.page') });

  return h.button([
    h.Key('star'), h.Type('button'), h.AriaLabel(label), h.Title(label), h.AriaPressed(String(starred)), h.OnClick(Message.StarToggled()),
    h.Class(`${ICON_BUTTON} ${starred ? 'text-warning' : ''}`),
  ], [actionIcon(h, 'star', starred ? 'size-[15px] fill-current' : 'size-[15px]')]);
};

/** The buttons that follow the controls of React in the row, in the order of the row. */
const controls = (h: H, t: T, model: Model, placement: Placement): ReadonlyArray<Html> => [
  ...historyControl(h, t, model), ...shareControl(h, t, model, placement), ...exportControl(h, t, model, placement), ...fileControls(h, t, model), ...createFormButton(h, t, model), ...accessControl(h, model), starButton(h, t, model),
];

/** The desktop row. The file input is always here, as a phone opens the picker through it too. */
export const desktopActionsView = defineView<Model, Message, ActionInputs>((model, { locale }, h: H): Html => {
  const target = model.context.actions;

  if (!target) return h.span([h.Key('actions-none'), h.Class('contents')], []);
  const t = translate(locale);

  return h.div([h.Key(`actions-desktop-${target.routeLifetime}`), h.Class('contents')], [
    ...(target.fileActions && target.canEdit ? [h.input([
      h.Id(FILE_INPUT), h.Type('file'), h.Attribute('accept', '.pdf,.docx,.xlsx,.pptx'), h.Class('hidden'), h.Tabindex(-1), h.AriaHidden(true),
      h.DataAttribute('testid', 'replace-file-input'), h.OnFileChange(files => files[0] ? Message.FileChosen({ file: files[0] }) : Message.EffectFinished()),
    ])] : []),
    ...controls(h, t, model, 'desktop'),
  ]);
});

/** The phone's More actions menu: one button that opens the same buttons in one row. */
export const mobileActionsView = defineView<Model, Message, ActionInputs>((model, { locale }, h: H): Html => {
  const target = model.context.actions;

  if (!target) return h.span([h.Key('actions-more-none'), h.Class('contents')], []);
  const t = translate(locale);
  const open = model.actions.more;

  return h.div([h.Key(`actions-more-${target.routeLifetime}`), h.Class('relative shrink-0 md:hidden')], [
    h.button([
      h.Id(MORE_TRIGGER), h.Type('button'), h.AriaLabel(t('header.moreActions')), h.Title(t('header.moreActions')), h.AriaHasPopup('dialog'), h.AriaExpanded(open), h.OnClick(Message.MoreToggled()),
      h.Class('inline-flex shrink-0 items-center justify-center rounded p-1 text-muted max-md:min-h-10 max-md:min-w-10'),
    ], [actionIcon(h, 'ellipsis', 'size-4')]),
    ...(open ? [h.div([
      h.Key('panel'), h.Role('dialog'), h.AriaLabel(t('header.moreActions')), h.Style({ visibility: 'hidden' }), h.OnMount(MorePanel({ buttonId: MORE_TRIGGER })),
      h.Class('absolute z-[80] max-w-[calc(100vw-1rem)] rounded-lg border border-border bg-surface p-1 text-sm text-foreground shadow-lg'),
    ], [h.div([h.Class('flex items-center gap-1 p-1')], controls(h, t, model, 'mobile'))])] : []),
  ]);
});
