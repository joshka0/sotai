import { type Html } from 'foldkit/html';
import type { TableCellValue, TableColumn } from '@shared/contracts';
import { button } from '../../fk/kit/button';
import { INPUT_CLASS, compactSelect } from './fields';
import { icon } from './icons';
import { Message } from './message';
import { type Model } from './model';
import { bulkValueId, panelButtonId } from './panel';
import { pickerView } from './pickerView';
import { panelFrame, type PanelSpec } from './panelView';
import { type H, type Translate } from './viewTypes';

const valueText = (value: TableCellValue): string => Array.isArray(value) ? value.join(', ') : value === null ? '' : String(value);

const valueControl = (h: H, model: Model, t: Translate, column: TableColumn): Html | ReadonlyArray<Html | null> => {
  const { value } = model.bulk;

  if (column.type === 'select' || column.type === 'status' || column.type === 'user') {
    return [
      h.button([
        h.Id(bulkValueId(model)), h.Type('button'), h.AriaExpanded(model.picker?.target._tag === 'Bulk'),
        h.Class('kit-well w-full px-2 py-1.5 text-left text-xs'), h.OnClick(Message.OpenedPicker({ target: { _tag: 'Bulk' } })),
      ], [valueText(value) === '' ? t('row.pick') : valueText(value)]),
      pickerView(h, model, t, { _tag: 'Bulk' }),
    ];
  }

  if (column.type === 'checkbox') {
    return compactSelect(h, {
      label: t('selection.value'), value: value === true ? 'true' : 'false',
      choices: [{ value: 'true', label: t('cell.checked') }, { value: 'false', label: t('cell.unchecked') }],
      onChange: next => Message.ChangedBulkValue({ value: next === 'true' }),
    });
  }

  return h.input([
    h.Type('text'), h.Value(valueText(value)), h.Placeholder(t('selection.value')), h.AriaLabel(t('selection.value')), h.Class(`${INPUT_CLASS} w-full`),
    h.OnInput(text => Message.ChangedBulkValue({ value: text === '' ? null : text })),
  ]);
};

const bulkPanel = (h: H, model: Model, t: Translate): ReadonlyArray<Html | null> => {
  const columns = (model.doc?.columns ?? []).filter(item => item.type !== 'formula');
  const column = columns.find(item => item.id === model.bulk.column);
  const spec: PanelSpec = { panel: 'bulk', label: t('selection.setValue'), compact: 'roomy', portal: true };

  return [
    button(h, {
      size: 'sm', variant: 'ghost', onClick: Message.OpenedPanel({ panel: 'bulk' }),
      attributes: [h.Id(panelButtonId(model, 'bulk')), h.AriaHasPopup('dialog'), h.AriaExpanded(model.panel === 'bulk')],
    }, [icon(h, 'pencil', 12), t('selection.setValue')]),
    panelFrame(h, model, t, spec, [h.div([h.Class('flex flex-col gap-2')], [
      compactSelect(h, { label: t('selection.column'), value: model.bulk.column, choices: columns.map(item => ({ value: item.id, label: item.name })), onChange: next => Message.ChangedBulkColumn({ column: next }) }),
      ...(column ? [valueControl(h, model, t, column)].flat() : []),
      h.div([h.Class('flex justify-end gap-2 pt-1')], [
        button(h, { size: 'sm', onClick: Message.ClosedPanel() }, [t('common.cancel')]),
        button(h, { size: 'sm', variant: 'primary', isDisabled: !column, onClick: Message.AppliedBulk() }, [t('common.apply')]),
      ]),
    ])]),
  ];
};

/** The bar of the selected rows. A viewer gets Export and Clear selection only. */
export const selectionBar = (h: H, model: Model, t: Translate): Html | null => model.selected.length === 0 ? null : h.div([
  h.Key('selection-bar'), h.Role('status'), h.Class('pointer-events-none absolute inset-x-0 bottom-4 z-20 flex justify-center px-4'),
], [h.div([h.Class('pointer-events-auto relative flex flex-wrap items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 shadow-lg')], [
  h.span([h.Class('text-xs font-medium text-foreground')], [t('selection.count', { n: model.selected.length })]),
  ...(model.canEdit ? [
    ...bulkPanel(h, model, t),
    button(h, { size: 'sm', variant: 'ghost', onClick: Message.ClickedDeleteSelected() }, [icon(h, 'trash', 12), t('selection.delete')]),
  ] : []),
  button(h, { size: 'sm', variant: 'ghost', onClick: Message.ClickedExportSelection() }, [icon(h, 'download', 12), t('selection.export')]),
  button(h, { size: 'sm', variant: 'ghost', isIconOnly: true, onClick: Message.ClearedSelection(), attributes: [h.AriaLabel(t('selection.clear'))] }, [icon(h, 'close', 12)]),
])]);
