import { Option } from 'effect';
import type { Html, HtmlBuilder } from 'foldkit/html';
import { ADD_ROW_BUTTON_CLASS, ADD_ROW_LINE_CLASS, ADD_ROW_LINE_PX, GRID_HANDLE_BAR_CLASS, GRID_HANDLE_CLASS, GRID_HEIGHT_KEYS, MAX_GRID_HEIGHT, MIN_GRID_HEIGHT } from '../../../tables/gridHeight';
import { addColumnButton } from './addColumn';
import { icon } from './icons';
import { Message } from './message';
import { type Model, sortActive } from './model';

type H = HtmlBuilder<Message>;

type Translate = (key: string, options?: Record<string, unknown>) => string;

/** Right under the last row of a short table, and at the bottom of the grid while the rows of a long one scroll. */
export const addRowLine = (h: H, model: Model, t: Translate): Html => {
  const locked = sortActive(model);

  return h.div([
    h.Key('add-row'), h.DataAttribute('grid-control', ''), h.DataAttribute('grid-add-row', ''), h.Class(`fk-grid__add-row ${ADD_ROW_LINE_CLASS}`),
    h.Style({ height: `${ADD_ROW_LINE_PX}px`, width: `${model.viewportWidth}px` }),
  ], [
    h.button([
      h.Type('button'), h.Class(ADD_ROW_BUTTON_CLASS), h.Disabled(locked), ...(locked ? [h.Title(t('toolbar.addRowSorted'))] : []),
      h.OnClick(Message.ClickedAddRow()),
    ], [icon(h, 'plus', 14), t('toolbar.addRow')]),
    addColumnButton(h, model, t, 'addColumnFull'),
  ]);
};

export const heightHandle = (h: H, model: Model, t: Translate): Html => h.div([
  h.Key('height-handle'), h.Role('separator'), h.Attribute('aria-orientation', 'horizontal'), h.AriaLabel(t('grid.resizeHeight')), h.Title(t('grid.resizeHeight')),
  h.Attribute('aria-valuemin', String(MIN_GRID_HEIGHT)), h.Attribute('aria-valuemax', String(MAX_GRID_HEIGHT)),
  ...(model.gridHeight === null ? [] : [h.Attribute('aria-valuenow', String(model.gridHeight))]),
  h.Tabindex(0), h.Class(GRID_HANDLE_CLASS),
  h.OnPointerDown((_type, button, _sx, _sy, _stamp, _x, y) => button === 0 ? Option.some(Message.StartedHeightDrag({ y })) : Option.none()),
  h.OnDoubleClick(Message.ResetGridHeight()),
  h.OnKeyDownPreventDefault(key => GRID_HEIGHT_KEYS.includes(key) ? Option.some(Message.PressedHeightKey({ key })) : Option.none()),
], [h.span([h.Class(GRID_HANDLE_BAR_CLASS), h.AriaHidden(true)], [])]);
