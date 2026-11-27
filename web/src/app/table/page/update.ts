import { cancelledHeightDrag, endedHeightDrag, LoadGridHeight, movedHeightDrag, pressedHeightKey, resetGridHeight, startedHeightDrag } from './gridHeight';
import { clickedAddSheet, loadedSheets, LoadWorkbook, receivedDoc, tickedSheets } from './workbook';
import * as Dialog from '@foldkit/ui/dialog';
import * as FoldkitMenu from '@foldkit/ui/menu';
import * as FoldkitTabs from '@foldkit/ui/tabs';
import i18next from 'i18next';
import '../../../tables/i18n/register';
import { STANDALONE_LANGUAGE } from '../../../i18n/standalone';
import { makeEmptyRow } from '../../../tables/patch';
import { type CellRect, pasteAt, pickLabel, rangeText } from '../grid/cells';
import { layoutColumns } from '../grid/layout';
import { addedOption, changedEditorField, changedOptionField, gotEditorDialog, movedColor, pickedColor, removedOption, savedEditor, toggledColorGrid, toggledEditorFlag, insertedFormulaSheet, insertedFormulaText } from './columnEditor';
import { endedResize, gotColumnMenu, headerDoublePressed, movedResize, resizedByKey, startedResize } from './columnHeader';
import { changedAddName, movedAddType, pickedColumnType } from './addColumn';
import { changedAskName, confirmedAsk, createdView, gotDialog } from './ask';
import { CreateRows, LoadMentionable, WriteClipboard } from './command';
import { resetDraft, syncDraft, updateView } from './draft';
import { addedFilter, changedFilterColumn, changedFilterJoiner, changedFilterOperator, changedFilterValue, clearedFilters, removedFilter } from './filterPanel';
import { addedToList, changedPickerQuery, createdPickerValue, movedPicker, openedPicker, pickedHighlighted, toggledPickerValue } from './picker';
import { blurredFieldText, changedFieldText, closedRow, navigatedRow, openedRow, writeField } from './rowPanel';
import { appliedBulk, askedDeleteSelected, changedBulkColumn, changedBulkValue, clearedSelection, exportedSelection, openedBulk } from './selection';
import { changedExportScope, clearedExportFeedback, endedExport, requestedExport, toggledIncludeIds } from './exportMenu';
import { changedPasteMode, changedPasteType, confirmedPaste, gotPasteDialog, pastedOutsideGrid, toggledPasteHeader } from './paste';
import { closedTableMenu, openedTableMenu, pickedMenuItem, pressedMenuKey } from './tableMenu';
import { CopyRowLink } from './fileCommand';
import { resolvedLink } from './link';
import { addedEditorOption, changedLinkField, clickedCreate } from './cellEditors';
import { hidAllColumns, showedAllColumns, toggledColumn } from './columnsPanel';
import { closePanel, closedPicker, pressedEscape, pressedOutside, toggledPanel } from './panel';
import { addedSort, changedSortColumn, changedSortDir, movedSort, removedSort } from './sortPanel';
import { askedSaveAsNew, gotAddViewMenu, gotTabs, gotViewMenu, loadedDraft, savedChanges } from './views';
import { columnOf, commit, keyInEdit, keyInGrid, startEdit, toggleCheckbox } from './editing';
import { Message } from './message';
import { type Model, selectionRect, sortActive } from './model';
import { project } from './project';
import { type Result, applied, chain, withFocus } from './result';

/** The page starts with the two names it gives new things, read once from the bundle: `update` stays pure. */
export const init = (key: string, pageId: string, space: string | null, locale: string = STANDALONE_LANGUAGE): Result => {
  const t = i18next.getFixedT(locale, 'tables');

  return {
    model: {
      key, space, sheets: {}, sheetsKey: '', nowMs: 0, workbook: null, sheetFailed: false, pageId, status: 'loading', canEdit: false, seeded: false, doc: null, saved: null, view: null, columns: [], rows: [],
      activeViewId: '', draft: null, draftFor: null, labels: { newView: String(t('view.newName')), newColumn: String(t('column.newName')), newSheet: String(t('sheets.newSheet')), columnWord: String(t('paste.columnWord')) },
      tabs: FoldkitTabs.init({ id: `${key}-views`, activationMode: 'Automatic' }), viewMenu: FoldkitMenu.init({ id: `${key}-view-menu` }),
      addViewMenu: FoldkitMenu.init({ id: `${key}-add-view-menu` }), dialog: Dialog.init({ id: `${key}-dialog`, focusSelector: '[data-ask-name]' }), ask: null,
      resize: null, gridHeight: null, heightDrag: null, columnMenus: {}, addName: '', addType: 0, editor: null, editorDialog: Dialog.init({ id: `${key}-editor`, focusSelector: '[data-editor-name]' }),
      panel: null, picker: null, hint: null, openRow: null, locale, phone: false, linkRow: null, linkHandled: null, linkNotice: null, ignoreFilters: false, invalidReason: '', fieldText: null, bulk: { column: '', value: null },
      exportState: { scope: 'view', includeIds: false, pending: null, failed: null, done: null, generation: 0 },
      paste: null, pasteDialog: Dialog.init({ id: `${key}-paste` }), menu: null,
      layout: { boxes: [], width: 0, frozenWidth: 0 }, mentionable: [], search: '', scrollTop: 0, scrollLeft: 0,
      viewportWidth: 0, viewportHeight: 0, active: null, range: null, dragging: false, edit: null, selected: [], notice: null,
    },
    commands: [LoadGridHeight({ pageId }), ...(space === null ? [] : [LoadMentionable({ space }), LoadWorkbook({ space, pageId })])],
  };
};

export const update = (model: Model, message: Message): Result => Message.match<Result>(message, {
  LoadedPage: ({ isTable, canEdit, mentionable }) => ({ model: { ...model, status: isTable ? 'ready' : 'notTable', canEdit, mentionable } }),
  FailedPage: () => ({ model: { ...model, status: 'unavailable' } }),
  DocChanged: ({ doc, seeded, invalid, reason, nowMs }) => {
    if (invalid) return { model: { ...project(model, null, model.search), status: 'invalid', seeded, invalidReason: reason ?? '' } };
    const received = receivedDoc(model, doc, nowMs ?? model.nowMs);

    return chain(chain({ ...received, model: { ...received.model, seeded } }, syncDraft), resolvedLink);
  },
  Scrolled: ({ top, left }) => top === model.scrollTop && left === model.scrollLeft ? { model } : { model: { ...model, scrollTop: top, scrollLeft: left } },
  Resized: ({ width, height }) => {
    const sized = { ...model, viewportWidth: width, viewportHeight: height };

    return { model: model.view ? { ...sized, layout: layoutColumns(model.columns, model.view, width) } : sized };
  },
  CellPressed: ({ rowId, colId, shift, onCheckbox }) => {
    const cell = { rowId, colId };
    const committed = commit(model);
    const pressed = { ...committed.model, dragging: true };
    const placed: Model = shift && pressed.active ? { ...pressed, range: { anchor: pressed.range?.anchor ?? pressed.active, focus: cell } } : { ...pressed, active: cell, range: null };
    const result = onCheckbox ? toggleCheckbox(placed, cell) : { model: placed };

    return { model: result.model, commands: [...(committed.commands ?? []), ...(result.commands ?? [])] };
  },
  CellEntered: ({ rowId, colId }) => {
    if (!model.dragging || !model.active || model.edit) return { model };
    const focus = { rowId, colId };
    const single = model.active.rowId === rowId && model.active.colId === colId;

    return { model: { ...model, range: single ? null : { anchor: model.active, focus } } };
  },
  CellDoublePressed: ({ rowId, colId }) => startEdit(model, { rowId, colId }, null),
  PointerReleased: () => ({ model: { ...model, dragging: false } }),
  KeyPressed: ({ key, shift, mod, inEditor }) => {
    // Keys typed before the editor takes focus arrive on the grid, and still belong to the edit.
    if (inEditor) return keyInEdit(model, key, shift, mod);

    if (model.edit) {
      if (key.length === 1) return mod ? { model } : { model: { ...model, edit: { ...model.edit, draft: model.edit.draft + key } } };

      return key === 'Enter' || key === 'Tab' || key === 'Escape' ? keyInEdit(model, key, shift, mod) : { model };
    }

    if (mod && key === 'Enter' && model.active) return openedRow(model, model.active.rowId);

    return keyInGrid(model, key, shift, mod);
  },
  CopyRequested: () => {
    const rect = selectionRect(model);

    return rect ? { model: { ...model, notice: null }, commands: [WriteClipboard({ text: rangeText(model.rows, model.columns, rect) })] } : { model };
  },
  Pasted: ({ text }) => {
    const rect: CellRect | null = selectionRect(model);

    if (!model.canEdit || !rect || !model.doc || text === '') return { model };
    const { patches, created } = pasteAt(model.doc, model.rows, model.columns, rect.top, rect.left, text, !sortActive(model));
    const written = applied(model, patches);

    return { model: written.model, commands: [
      ...(written.commands ?? []),
      ...(created.length > 0 ? [CreateRows({ key: model.key, at: model.doc.rows.length, rows: created })] : []),
    ] };
  },
  ChangedDraft: ({ draft }) => model.edit ? { model: { ...model, edit: { ...model.edit, draft, optionIndex: 0, moved: false } } } : { model },
  PickedOption: ({ value }) => {
    const edit = model.edit;
    const column = edit && columnOf(model, edit.colId);

    if (!edit || !column) return { model };

    if (column.multiple !== true) {
      // A pick of the value the cell holds clears it.
      const draft = edit.draft === value ? '' : pickLabel(column, edit.draft, value, model.mentionable);

      return withFocus(commit({ ...model, edit: { ...edit, draft } }));
    }

    // A multi-value picker toggles the value, writes it, and stays open for the next one.
    const draft = pickLabel(column, edit.draft, value, model.mentionable);
    const written = commit({ ...model, edit: { ...edit, draft } });

    return { model: { ...written.model, edit: { ...edit, draft, optionIndex: 0, moved: false } }, commands: written.commands };
  },
  ToggledRow: ({ rowId }) => ({ model: { ...model, selected: model.selected.includes(rowId) ? model.selected.filter(id => id !== rowId) : [...model.selected, rowId] } }),
  ToggledAll: () => ({ model: { ...model, selected: model.selected.length === model.rows.length ? [] : model.rows.map(row => row.id) } }),
  ClickedAddRow: () => {
    if (!model.canEdit || !model.doc || sortActive(model)) return { model };

    return { model, commands: [CreateRows({ key: model.key, at: model.doc.rows.length, rows: [makeEmptyRow(model.doc, '').values] })] };
  },
  ChangedSearch: ({ search }) => ({ model: project(model, model.doc, search) }),
  CopyFailed: () => ({ model: { ...model, notice: 'copyFailed' } }),
  GotTabs: ({ message: inner }) => gotTabs(model, inner),
  GotViewMenu: ({ message: inner }) => gotViewMenu(model, inner),
  GotAddViewMenu: ({ message: inner }) => gotAddViewMenu(model, inner),
  GotDialog: ({ message: inner }) => gotDialog(model, inner),
  ChangedAskName: ({ name }) => changedAskName(model, name),
  ConfirmedAsk: () => confirmedAsk(model),
  ClickedSaveChanges: () => savedChanges(model),
  ClickedSaveAsNew: () => askedSaveAsNew(model),
  ClickedResetDraft: () => resetDraft(model),
  LoadedDraft: ({ viewId, draft }) => loadedDraft(model, viewId, draft),
  CreatedView: ({ view }) => createdView(model, view),
  ToggledPanel: ({ panel }) => toggledPanel(model, panel),
  OpenedPanel: () => openedBulk(model),
  PressedEscape: () => pressedEscape(model),
  PressedOutside: ({ focusable }) => pressedOutside(model, focusable),
  ClosedPanel: () => closePanel(model, true),
  AddedFilter: () => addedFilter(model),
  ChangedFilterColumn: ({ index, column }) => changedFilterColumn(model, index, column),
  ChangedFilterOperator: ({ index, operator }) => changedFilterOperator(model, index, operator),
  ChangedFilterValue: ({ index, value }) => changedFilterValue(model, index, value),
  ChangedFilterJoiner: ({ op }) => changedFilterJoiner(model, op),
  RemovedFilter: ({ index }) => removedFilter(model, index),
  ClearedFilters: () => clearedFilters(model),
  OpenedPicker: ({ target }) => openedPicker(model, target),
  ChangedPickerQuery: ({ query }) => changedPickerQuery(model, query),
  MovedPicker: ({ delta }) => movedPicker(model, delta),
  ToggledPickerValue: ({ value }) => toggledPickerValue(model, value),
  CreatedPickerValue: () => createdPickerValue(model),
  AddedToList: ({ value }) => addedToList(model, value),
  PickedHighlighted: () => pickedHighlighted(model),
  AddedSort: () => addedSort(model),
  ChangedSortColumn: ({ index, column }) => changedSortColumn(model, index, column),
  ChangedSortDir: ({ index, dir }) => changedSortDir(model, index, dir),
  MovedSort: ({ index, delta }) => movedSort(model, index, delta),
  RemovedSort: ({ index }) => removedSort(model, index),
  ToggledColumn: ({ column, visible }) => toggledColumn(model, column, visible),
  ShowedAllColumns: () => showedAllColumns(model),
  HidAllColumns: () => hidAllColumns(model),
  ChangedRowHeight: ({ rowHeight }) => updateView(model, { rowHeight }),
  ClearedSearch: () => ({ model: project(model, model.doc, '') }),
  StartedResize: ({ colId, x }) => startedResize(model, colId, x),
  MovedResize: ({ x }) => movedResize(model, x),
  EndedResize: () => endedResize(model),
  ResizedByKey: ({ colId, delta }) => resizedByKey(model, colId, delta),
  LoadedGridHeight: ({ height }) => ({ model: { ...model, gridHeight: height } }),
  StartedHeightDrag: ({ y }) => startedHeightDrag(model, y),
  MovedHeightDrag: ({ y }) => movedHeightDrag(model, y),
  EndedHeightDrag: () => endedHeightDrag(model),
  CancelledHeightDrag: () => cancelledHeightDrag(model),
  ResetGridHeight: () => resetGridHeight(model),
  PressedHeightKey: ({ key }) => pressedHeightKey(model, key),
  HeaderDoublePressed: ({ colId }) => headerDoublePressed(model, colId),
  GotColumnMenu: ({ colId, message: inner }) => gotColumnMenu(model, colId, inner),
  ChangedAddName: ({ name }) => changedAddName(model, name),
  MovedAddType: ({ delta }) => movedAddType(model, delta),
  PickedColumnType: ({ type }) => pickedColumnType(model, type),
  GotEditorDialog: ({ message: inner }) => gotEditorDialog(model, inner),
  ChangedEditorField: ({ field, text }) => changedEditorField(model, field, text),
  ToggledEditorFlag: ({ flag, on }) => toggledEditorFlag(model, flag, on),
  ChangedOptionField: ({ key, field, text }) => changedOptionField(model, key, field, text),
  AddedOption: () => addedOption(model),
  RemovedOption: ({ key }) => removedOption(model, key),
  ToggledColorGrid: ({ key }) => toggledColorGrid(model, key),
  MovedColor: ({ key, delta }) => movedColor(model, key, delta),
  PickedColor: ({ key, color }) => pickedColor(model, key, color),
  SavedEditor: () => savedEditor(model),
  ShownHint: ({ hint }) => ({ model: { ...model, hint } }),
  HidHint: () => model.hint === null ? { model } : { model: { ...model, hint: null } },
  PressedEscapeInRow: () => model.picker ? closedPicker(model) : closedRow(model),
  OpenedRow: ({ rowId }) => openedRow(model, rowId),
  ClosedRow: () => closedRow(model),
  NavigatedRow: ({ delta }) => navigatedRow(model, delta),
  CopiedRowLink: () => model.openRow === null ? { model } : { model, commands: [CopyRowLink({ rowId: model.openRow })] },
  ChangedField: ({ colId, value }) => writeField(model, colId, value),
  ChangedFieldText: ({ colId, text }) => changedFieldText(model, colId, text),
  BlurredFieldText: () => blurredFieldText(model),
  ClearedSelection: () => clearedSelection(model),
  ClickedExportSelection: () => exportedSelection(model),
  ClickedDeleteSelected: () => askedDeleteSelected(model),
  ChangedBulkColumn: ({ column }) => changedBulkColumn(model, column),
  ChangedBulkValue: ({ value }) => changedBulkValue(model, value),
  AppliedBulk: () => appliedBulk(model),
  ChangedExportScope: ({ scope }) => changedExportScope(model, scope),
  ToggledIncludeIds: ({ on }) => toggledIncludeIds(model, on),
  RequestedExport: ({ format }) => requestedExport(model, format),
  FinishedExport: ({ format }) => endedExport(model, format, false),
  FailedExport: ({ format }) => endedExport(model, format, true),
  ClearedExportFeedback: ({ generation }) => clearedExportFeedback(model, generation),
  PastedOutsideGrid: ({ text }) => pastedOutsideGrid(model, text),
  ToggledPasteHeader: ({ on }) => toggledPasteHeader(model, on),
  ChangedPasteMode: ({ mode }) => changedPasteMode(model, mode),
  ChangedPasteType: ({ colId, type }) => changedPasteType(model, colId, type),
  ConfirmedPaste: () => confirmedPaste(model),
  GotPasteDialog: ({ message: inner }) => gotPasteDialog(model, inner),
  OpenedTableMenu: ({ x, y, target, rowId, colId }) => openedTableMenu(model, { x, y, target, rowId, colId }),
  ClosedTableMenu: () => closedTableMenu(model, false),
  PressedMenuKey: ({ key }) => pressedMenuKey(model, key),
  PickedMenuItem: ({ item }) => pickedMenuItem(model, item),
  ChangedLinkField: ({ field, text }) => changedLinkField(model, field, text),
  ClickedCreate: () => clickedCreate(model),
  AddedEditorOption: ({ value }) => addedEditorOption(model, value),
  LoadedMentionable: ({ mentionable }) => ({ model: { ...model, mentionable } }),
  LoadedWorkbook: ({ workbook }) => ({ model: { ...model, workbook } }),
  LoadedSheets: ({ sheets }) => loadedSheets(model, sheets),
  TickedSheets: () => tickedSheets(model),
  ClickedAddSheet: () => clickedAddSheet(model),
  FailedAddSheet: () => ({ model: { ...model, sheetFailed: true } }),
  InsertedFormulaText: ({ text }) => insertedFormulaText(model, text),
  InsertedFormulaSheet: ({ id, title }) => insertedFormulaSheet(model, id, title),
  ChangedLocale: ({ locale: next, newView, newColumn, newSheet, columnWord }) => ({ model: { ...model, locale: next, labels: { newView, newColumn, newSheet, columnWord } } }),
  ChangedPhone: ({ phone }) => ({ model: { ...model, phone } }),
  LinkedRow: ({ rowId }) => resolvedLink({ ...model, linkRow: rowId, linkNotice: rowId === null ? null : model.linkNotice }),
  ClickedApplyFilters: () => ({ model: project({ ...model, ignoreFilters: false, linkNotice: null }, model.doc, model.search) }),
  Completed: () => ({ model }),
});
