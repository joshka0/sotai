import { type Html } from 'foldkit/html';
import { button } from '../../fk/kit/button';
import { updateView } from './draft';
import { icon } from './icons';
import { Message } from './message';
import { type Model } from './model';
import { panelButton, panelFrame, type PanelSpec } from './panelView';
import { type Result } from './result';
import { type H, type Translate } from './viewTypes';

const hide = (model: Model, edit: (hidden: ReadonlyArray<string>) => ReadonlyArray<string>): Result =>
  model.view ? updateView(model, { columns: { ...model.view.columns, hidden: [...edit(model.view.columns.hidden)] } }) : { model };

/** The last visible column cannot be hidden. */
export const toggledColumn = (model: Model, column: string, visible: boolean): Result => hide(model, hidden => {
  if (visible) return hidden.filter(id => id !== column);
  const shown = (model.doc?.columns ?? []).filter(item => !hidden.includes(item.id));

  return hidden.includes(column) || shown.length <= 1 ? hidden : [...hidden, column];
});

export const showedAllColumns = (model: Model): Result => hide(model, () => []);

/** Every column except the first. */
export const hidAllColumns = (model: Model): Result => hide(model, () => (model.doc?.columns ?? []).slice(1).map(column => column.id));

export const columnsPanel = (h: H, model: Model, t: Translate): ReadonlyArray<Html | null> => {
  const view = model.view;
  const columns = model.doc?.columns ?? [];

  if (!view) return [];
  const hidden = new Set(view.columns.hidden);
  const shown = columns.length - columns.filter(column => hidden.has(column.id)).length;
  const spec: PanelSpec = { panel: 'columns', label: t('toolbar.hide'), icon: 'hide', count: columns.filter(column => hidden.has(column.id)).length };

  return [panelButton(h, model, spec), panelFrame(h, model, t, spec, [
    h.div([h.Class('flex flex-col gap-1')], [
      ...columns.map(column => {
        const visible = !hidden.has(column.id);

        return h.div([h.Key(column.id), h.Class('flex items-center gap-2 rounded px-1 py-0.5 hover:bg-surface-muted')], [
          h.label([h.Class('flex min-w-0 flex-1 items-center gap-2 text-xs')], [
            h.input([h.Type('checkbox'), h.Checked(visible), h.Disabled(visible && shown <= 1), h.OnChange(() => Message.ToggledColumn({ column: column.id, visible: !visible }))]),
            h.span([h.Class('truncate')], [column.name]),
          ]),
          h.span([h.Class('text-muted')], [icon(h, column.type, 13)]),
        ]);
      }),
      h.div([h.Class('flex items-center justify-between gap-2 border-t border-border pt-2')], [
        button(h, { size: 'sm', variant: 'ghost', onClick: Message.ShowedAllColumns() }, [t('hide.showAll')]),
        button(h, { size: 'sm', variant: 'ghost', onClick: Message.HidAllColumns() }, [t('hide.hideAll')]),
      ]),
    ]),
  ])];
};
