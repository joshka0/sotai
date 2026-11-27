import { type Html } from 'foldkit/html';
import { Option } from 'effect';
import { button } from '../../fk/kit/button';
import { type IconName, icon } from './icons';
import { Message } from './message';
import { type Model, type Panel } from './model';
import { panelButtonId, panelId } from './panel';
import { PanelEvents } from './panelEvents';
import { type H, type Translate } from './viewTypes';

export type PanelSpec = Readonly<{
  panel: Panel;
  label: string;
  icon?: IconName;
  count?: number;
  wide?: boolean;
  /** No title bar and no Close button: a small panel for one short task. */
  compact?: boolean | 'roomy';
  /** The button's text, when it differs from the panel's name. */
  buttonLabel?: string;
  popup?: 'dialog' | 'menu';
  placement?: 'bottom-start' | 'bottom-end';
  /** The panel leaves its parent for the page root, for a button inside a scrolling grid. */
  portal?: boolean;
  /** The element inside the panel that takes focus when it opens. The panel itself when absent. */
  focus?: string;
}>;

const BUTTON_CLASS = 'inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-1 text-xs transition-colors max-md:min-h-10';

const IDLE = 'border-border bg-surface text-muted hover:bg-surface-muted';

const ACTIVE = 'border-accent bg-accent-muted text-accent';

/** A toolbar button that opens a panel. Its accessible name carries the count: "Filter (2)". */
export const panelButton = (h: H, model: Model, spec: PanelSpec): Html => {
  const count = spec.count ?? 0;

  return h.button([
    h.Id(panelButtonId(model, spec.panel)), h.Type('button'), h.AriaHasPopup(spec.popup ?? 'dialog'), h.AriaExpanded(model.panel === spec.panel),
    h.AriaLabel(count > 0 ? `${spec.buttonLabel ?? spec.label} (${count})` : spec.buttonLabel ?? spec.label), h.OnClick(Message.ToggledPanel({ panel: spec.panel })),
    h.Class(`${BUTTON_CLASS} ${count > 0 ? ACTIVE : IDLE}`),
  ], [
    ...(spec.icon ? [icon(h, spec.icon, 12)] : []), h.span([], [spec.buttonLabel ?? spec.label]),
    ...(count > 0 ? [h.span([h.Class('rounded-full bg-accent px-1.5 text-[10px] leading-4 font-medium text-accent-foreground')], [String(count)])] : []),
  ]);
};

/** The open panel under its button: a title, a Close button and the body. Escape closes it, a press outside closes it. */
const SHEET_PANELS: ReadonlyArray<Panel> = ['filter', 'sort', 'columns'];

/** On a phone a toolbar panel is a sheet at the bottom: full width, at most 80% of the screen, clear of the safe area. A press on the dimmed area closes it. */
const sheet = (h: H, model: Model, t: Translate, spec: PanelSpec, body: ReadonlyArray<Html | string>): Html => h.div([h.Key(`sheet-${spec.panel}`), h.Class('fixed inset-0 z-[65]')], [
  h.div([h.Class('absolute inset-0 bg-scrim'), h.DataAttribute('sheet-backdrop', ''), h.OnClick(Message.ClosedPanel())], []),
  h.div([
    h.Id(panelId(model, spec.panel)), h.Role('dialog'), h.AriaLabel(spec.label), h.Tabindex(-1),
    h.Class('absolute inset-x-0 bottom-0 flex max-h-[80dvh] w-full flex-col rounded-t-2xl border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] shadow-xl outline-none'),
    h.OnKeyDownPreventDefault(key => key === 'Escape' ? Option.some(Message.PressedEscape()) : Option.none()),
  ], [
    h.div([h.Class('flex items-center justify-between border-b border-border px-3 py-2')], [
      h.p([h.Class('text-xs font-medium text-foreground')], [spec.label]),
      button(h, { size: 'sm', variant: 'ghost', isIconOnly: true, onClick: Message.ClosedPanel(), attributes: [h.AriaLabel(t('common.close'))] }, [icon(h, 'close', 12)]),
    ]),
    h.div([h.Class('overflow-y-auto p-3')], body),
  ]),
]);

export const panelFrame = (h: H, model: Model, t: Translate, spec: PanelSpec, body: ReadonlyArray<Html | string>): Html | null =>
  model.panel !== spec.panel ? null : model.phone && SHEET_PANELS.includes(spec.panel) ? sheet(h, model, t, spec, body) : h.div([
    h.Key(`panel-${spec.panel}`), h.Id(panelId(model, spec.panel)), h.Role(spec.popup ?? 'dialog'), h.AriaLabel(spec.label), h.Tabindex(-1),
    h.Class(`absolute z-50 rounded-lg border border-border bg-surface shadow-lg outline-none ${spec.compact === 'roomy' ? 'w-72 p-3' : spec.compact ? 'w-60 p-1.5' : spec.wide ? 'w-[26rem]' : 'w-72'} max-w-[calc(100vw-1rem)]`),
    h.Style({ visibility: 'hidden' }),
    h.OnMount(PanelEvents({ buttonId: panelButtonId(model, spec.panel), focusSelector: spec.focus ?? `#${panelId(model, spec.panel)}`, portal: spec.portal === true, placement: spec.placement ?? 'bottom-start' })),
    h.OnKeyDownPreventDefault(key => key === 'Escape' ? Option.some(Message.PressedEscape()) : Option.none()),
  ], spec.compact ? body : [
    h.div([h.Class('flex items-center justify-between border-b border-border px-3 py-2')], [
      h.p([h.Class('text-xs font-medium text-foreground')], [spec.label]),
      button(h, { size: 'sm', variant: 'ghost', isIconOnly: true, onClick: Message.ClosedPanel(), attributes: [h.AriaLabel(t('common.close'))] }, [icon(h, 'close', 12)]),
    ]),
    h.div([h.Class('max-h-[60vh] overflow-y-auto p-3')], body),
  ]);
