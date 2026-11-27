import * as FoldkitMenu from '@foldkit/ui/menu';
import { Match, Option } from 'effect';
import { type Html } from 'foldkit/html';
import type { TableColumn } from '@shared/contracts';
import { swatchClass } from '../../../tables/colors';
import { typeLabelKey } from '../../../tables/columnTypes';
import { menu } from '../../fk/kit/menu';
import { type ColumnBox } from '../grid/layout';
import { COLUMN_ACTIONS, ColumnMenu, type ColumnAction, KEYBOARD_STEP, columnMenuId } from './columnHeader';
import { hintTrigger, tooltip } from './hintView';
import { icon } from './icons';
import { Message } from './message';
import { type Model } from './model';
import { type H, type Translate } from './viewTypes';

const ACTION_KEY: Readonly<Record<ColumnAction, string>> = {
  configure: 'column.edit', sortAsc: 'column.sortAsc', sortDesc: 'column.sortDesc', insertAfter: 'column.insertAfter',
  duplicate: 'column.duplicate', hide: 'column.hide', delete: 'column.delete',
};

const hasHint = (column: TableColumn): boolean => Boolean(column.description) || (column.options ?? []).length > 0 || column.multiple === true;

const hintAnchor = (model: Pick<Model, 'key'>, colId: string): string => `native-table-${model.key}-hint-trigger-${colId}`;

const hintContent = (h: H, t: Translate, column: TableColumn): ReadonlyArray<Html | string> => {
  const options = column.options ?? [];

  return [h.div([h.Class('flex flex-col gap-1.5')], [
    h.p([h.Class('font-medium text-foreground')], [column.name]),
    h.p([h.Class('text-[11px] text-muted')], [`${t(typeLabelKey(column.type))}${column.multiple ? ` · ${t('column.multiple')}` : ''}`]),
    ...(column.description ? [h.p([h.Class('text-muted')], [column.description])] : []),
    ...(options.length > 0 ? [h.ul([h.Class('mt-0.5 flex flex-col gap-1 border-t border-border pt-1.5')], options.map(option => h.li([h.Key(option.value), h.Class('flex items-start gap-1.5')], [
      h.span([h.Class(`mt-1 inline-block size-2.5 shrink-0 rounded-full ${swatchClass(option.color)}`)], []),
      h.span([h.Class('min-w-0')], [h.span([h.Class('text-foreground')], [option.value]), ...(option.description ? [h.span([h.Class('text-muted')], [` — ${option.description}`])] : [])]),
    ])))] : []),
  ])];
};

const hintButton = (h: H, model: Model, t: Translate, column: TableColumn): Html => h.button([
  h.Id(hintAnchor(model, column.id)), h.Type('button'), h.DataAttribute('grid-control', ''), h.AriaLabel(t('column.hint', { name: column.name })),
  h.Class('shrink-0 rounded p-0.5 text-muted hover:text-foreground focus-visible:outline focus-visible:outline-1 focus-visible:outline-focus'),
  ...hintTrigger(h, model, `column:${column.id}`),
], [icon(h, 'info', 11)]);

const columnMenu = (h: H, model: Model, t: Translate, column: TableColumn): Html | null => h.span([h.Key('menu'), h.DataAttribute('grid-control', ''), h.Class('shrink-0')], [menu(h, {
  bundle: ColumnMenu, model: model.columnMenus[column.id] ?? FoldkitMenu.init({ id: columnMenuId(model, column.id) }),
  toParentMessage: message => Message.GotColumnMenu({ colId: column.id, message }),
  items: COLUMN_ACTIONS, itemLabel: action => t(ACTION_KEY[action]), isDestructive: action => action === 'delete',
  triggerLabel: t('column.menu', { name: column.name }), trigger: icon(h, 'more', 13),
})]);

/** The handle sits inside the header's right edge. A drag moves the width by the pointer distance; the arrow keys move it by 16 px. */
const resizeHandle = (h: H, t: Translate, column: TableColumn): Html => h.button([
  h.Key('resize'), h.Type('button'), h.DataAttribute('grid-control', ''), h.DataAttribute('resize-handle', ''),
  h.AriaLabel(t('column.resize', { name: column.name })), h.Title(t('column.resize', { name: column.name })),
  h.Class('group/resize absolute inset-y-0 right-0 z-30 w-2 cursor-col-resize touch-none bg-transparent focus-visible:outline-none'),
  h.OnPointerDown((_type, button, _sx, _sy, _stamp, clientX) => button === 0 ? Option.some(Message.StartedResize({ colId: column.id, x: clientX })) : Option.none()),
  h.OnKeyDownPreventDefault(key => Match.value(key).pipe(
    Match.when('ArrowRight', () => Option.some(Message.ResizedByKey({ colId: column.id, delta: KEYBOARD_STEP }))),
    Match.when('ArrowLeft', () => Option.some(Message.ResizedByKey({ colId: column.id, delta: -KEYBOARD_STEP }))),
    Match.orElse(() => Option.none()),
  )),
], [h.span([h.Class('pointer-events-none absolute inset-y-1 left-1/2 w-px -translate-x-1/2 bg-surface-muted transition-colors group-hover/resize:w-0.5 group-hover/resize:bg-accent group-focus-visible/resize:w-0.5 group-focus-visible/resize:bg-accent')], [])]);

/** One column header: the type icon, the name, the sort arrow, the hint, and for an editor the column menu and the resize handle. */
export const headerCell = (h: H, model: Model, t: Translate, box: ColumnBox, index: number, sortDir: 'asc' | 'desc' | undefined): ReadonlyArray<Html | null> => {
  const column = box.column;

  const cell = h.div([
    h.Key(column.id), h.Role('columnheader'), h.Attribute('aria-colindex', String(index + 2)), h.DataAttribute('grid-head', ''), h.DataAttribute('col-id', column.id),
    h.Class(`fk-grid__head gap-1${box.frozen ? ' fk-grid__cell--frozen' : ' relative'}`), h.Style({ width: `${box.width}px`, ...(box.frozen ? { left: `${box.left}px` } : {}) }),
  ], [
    h.span([h.Class('shrink-0 text-muted')], [icon(h, column.type, 13)]),
    h.span([h.Class('fk-grid__text min-w-0 flex-1 text-xs font-medium')], [column.name]),
    ...(sortDir ? [h.span([h.AriaHidden(true), h.Class('shrink-0 text-[10px] text-muted')], [sortDir === 'asc' ? '↑' : '↓'])] : []),
    ...(hasHint(column) ? [hintButton(h, model, t, column)] : []),
    ...(model.canEdit ? [columnMenu(h, model, t, column), resizeHandle(h, t, column)] : []),
  ]);

  return [cell, hasHint(column) ? tooltip(h, model, { hint: `column:${column.id}`, anchorId: hintAnchor(model, column.id), wide: (column.options ?? []).length > 0, content: hintContent(h, t, column) }) : null];
};
