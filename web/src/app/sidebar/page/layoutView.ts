// Spike (malleable UI): the layout editor drawn at the end of the sidebar list. Every control sends a layout message.
import { type Html } from 'foldkit/html';
import { icon } from './icons';
import { PINNED, type SectionId } from './layout.pure';
import { Message } from './message';
import { type Model } from './model';
import { type H, type T } from './viewTypes';
import { msgMark } from './agentMarks';

const small = 'button button--ghost button--icon-only button--sm size-6 disabled:opacity-30';

const sectionRow = (h: H, t: T, model: Model, id: SectionId, index: number): Html => {
  const name = t(`sidebar.layout.sections.${id}`);
  const shown = !model.layout.hidden.includes(id);
  const last = model.layout.order.length - 1;

  return h.li([h.Key(`layout-${id}`), h.DataAttribute('layout-section', id), h.Class('flex items-center gap-1 rounded-md px-1 py-0.5 text-sm')], [
    h.span([h.Class(`min-w-0 flex-1 truncate ${shown ? 'text-foreground' : 'text-muted line-through'}`)], [name]),
    h.button([h.Type('button'), h.AriaLabel(t('sidebar.layout.moveUp', { section: name })), h.Disabled(index === 0), h.OnClick(Message.MovedSection({ section: id, direction: 'up' })), msgMark(h, Message.MovedSection({ section: id, direction: 'up' })), h.Class(small)], [icon(h, 'arrowUp', 'size-3')]),
    h.button([h.Type('button'), h.AriaLabel(t('sidebar.layout.moveDown', { section: name })), h.Disabled(index === last), h.OnClick(Message.MovedSection({ section: id, direction: 'down' })), msgMark(h, Message.MovedSection({ section: id, direction: 'down' })), h.Class(small)], [icon(h, 'arrowDown', 'size-3')]),
    PINNED.has(id)
      ? h.span([h.Class('w-12 shrink-0 text-center text-[11px] text-muted'), h.Title(t('sidebar.layout.pinned', { section: name }))], ['—'])
      : h.button([h.Type('button'), h.AriaPressed(String(shown)), h.AriaLabel(t(shown ? 'sidebar.layout.hide' : 'sidebar.layout.show', { section: name })),
        h.OnClick(Message.ShowedSection({ section: id, visible: !shown })), msgMark(h, Message.ShowedSection({ section: id, visible: !shown })), h.Class('w-12 shrink-0 rounded px-1 text-[11px] text-muted hover:bg-surface-muted hover:text-foreground')],
      [t(shown ? 'sidebar.layout.hide' : 'sidebar.layout.show', { section: '' }).trim()]),
  ]);
};

export const layoutEditor = (h: H, t: T, model: Model): Html | null => {
  if (!model.layoutEditor) return null;
  const density = model.layout.density;

  const choice = (value: 'comfortable' | 'compact') => h.button([
    h.Type('button'), h.AriaPressed(String(density === value)), h.OnClick(Message.ChoseDensity({ density: value })), msgMark(h, Message.ChoseDensity({ density: value })),
    h.Class(`flex-1 rounded px-2 py-1 text-xs ${density === value ? 'bg-surface font-medium text-foreground shadow-sm' : 'text-muted hover:text-foreground'}`),
  ], [t(`sidebar.layout.${value}`)]);

  return h.section([h.Key('layout-editor'), h.Id('sidebar-layout-editor'), h.AriaLabel(t('sidebar.layout.title')), h.Class('mx-2 mb-2 shrink-0 rounded-lg border border-border bg-surface p-2')], [
    h.div([h.Class('mb-1 flex items-center gap-2')], [
      h.h3([h.Class('min-w-0 flex-1 text-xs font-semibold uppercase tracking-wide text-muted')], [t('sidebar.layout.title')]),
      h.button([h.Type('button'), h.OnClick(Message.ResetLayout()), msgMark(h, Message.ResetLayout()), h.Class('text-xs text-muted underline-offset-2 hover:underline')], [t('sidebar.layout.reset')]),
      h.button([h.Type('button'), h.OnClick(Message.ToggledLayoutEditor()), msgMark(h, Message.ToggledLayoutEditor()), h.Class('text-xs font-medium text-accent')], [t('sidebar.layout.done')]),
    ]),
    h.ul([h.Class('flex flex-col')], model.layout.order.map((id, index) => sectionRow(h, t, model, id, index))),
    h.div([h.Class('mt-2 text-[11px] text-muted')], [t('sidebar.layout.density')]),
    h.div([h.Role('group'), h.AriaLabel(t('sidebar.layout.density')), h.Class('mt-1 flex gap-1 rounded-md bg-surface-muted p-0.5')], [choice('comfortable'), choice('compact')]),
  ]);
};
