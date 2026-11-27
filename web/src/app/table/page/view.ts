import { SheetRefresh } from './events';
import { sheetTabs } from './sheetTabsView';
import { defineView } from 'foldkit/submodel';
import { button } from '../../fk/kit/button';
import { addColumnPanel } from './addColumn';
import { columnEditorDialog } from './columnEditorView';
import { HeightDragEvents } from './gridHeight';
import { heightHandle } from './gridHeightView';
import { ResizeEvents } from './headerEvents';
import { TableRoom } from './events';
import { Message } from './message';
import { type Model } from './model';
import { askDialog } from './askView';
import { pasteDialog } from './pasteView';
import { rowPanel } from './rowPanelView';
import { selectionBar } from './selectionView';
import { tableMenu } from './tableMenuView';
import { toolbar } from './toolbarView';
import { viewsBar } from './viewsView';
import { type Inputs } from './viewTypes';
import { gridView } from './gridView';

export const view = defineView<Model, Message, Inputs>((model, { t, identity }, builder) => {
  if (model.status === 'notTable' || model.status === 'unavailable' || model.status === 'invalid') {
    return builder.p([builder.Role('alert'), builder.Class('p-4 text-sm text-danger')], [t(`native.${model.status}`, { message: model.invalidReason })]);
  }

  const room = model.status === 'ready'
    ? [builder.span([builder.Key(`room-${model.key}`), builder.Hidden(true), builder.OnMount(TableRoom({ key: model.key, pageId: model.pageId, identity }))], [])] : [];

  const ready = model.status === 'ready' && model.seeded && model.doc;

  return builder.div([builder.DataAttribute('native-table', ''), builder.Class('relative flex h-full min-h-0 flex-col')], [
    ...room,
    ...(model.sheetsKey !== '' && model.space !== null ? [builder.span([builder.Key(`sheets-${model.key}`), builder.Hidden(true), builder.OnMount(SheetRefresh({ key: model.key }))], [])] : []),
    ...(ready ? [sheetTabs(builder, model, t)] : []),
    ...(ready ? [viewsBar(builder, model, t)] : []),
    toolbar(builder, model, t),
    ...(model.linkNotice === 'rowMissing' ? [builder.p([builder.Role('status'), builder.Class('border-b border-warning bg-warning-muted px-3 py-1.5 text-xs text-warning')], [t('native.rowMissing')])] : []),
    ...(model.linkNotice === 'filtersOff' ? [builder.p([builder.Role('status'), builder.Class('flex items-center gap-2 border-b border-warning bg-warning-muted px-3 py-1 text-[11px] text-warning')], [
      t('grid.clearFilters'), button(builder, { size: 'sm', variant: 'ghost', onClick: Message.ClickedApplyFilters() }, [t('grid.applyFilters')]),
    ])] : []),
    builder.div([builder.Class('flex min-h-0 flex-1')], [
      builder.div([builder.Class('flex min-h-0 min-w-0 flex-1 flex-col overflow-auto')], [
      !ready ? builder.p([builder.Class('p-4 text-sm text-muted')], [t('grid.loading')]) : gridView(builder, model, t),
      ...(ready && model.rows.length === 0 ? [builder.p([builder.Class('p-4 text-sm text-muted')], [t(model.doc?.rows.length === 0 ? 'grid.empty' : 'grid.noMatches')])] : []),
      ...(ready ? [heightHandle(builder, model, t)] : []),
      ...(ready && model.canEdit ? [addColumnPanel(builder, model, t, 'addColumnFull')] : []),
      ]),
      ...(ready ? [rowPanel(builder, model, t)] : []),
    ]),
    ...(ready ? [selectionBar(builder, model, t)] : []),
    ...(ready ? [askDialog(builder, model, t), columnEditorDialog(builder, model, t), pasteDialog(builder, model, t), tableMenu(builder, model, t)] : []),
    ...(model.heightDrag ? [builder.div([builder.Key('height-overlay'), builder.Class('fixed inset-0 z-[80] cursor-row-resize select-none'), builder.OnMount(HeightDragEvents())], [])] : []),
    ...(model.resize ? [builder.div([builder.Key('resize-overlay'), builder.Class('fixed inset-0 z-[80] cursor-col-resize select-none'), builder.OnMount(ResizeEvents())], [])] : []),
  ]);
});
