import { Option } from 'effect';
import { type Html } from 'foldkit/html';
import { TABLE_COLORS, type TableColor, swatchClass } from '../../../tables/colors';
import { COLUMN_TYPES, hasOptions, supportsMultiple, typeLabelKey } from '../../../tables/columnTypes';
import { button } from '../../fk/kit/button';
import { modal } from '../../fk/kit/modal';
import { select } from '../../fk/kit/select';
import { COLOR_GRID_COLUMNS, colorButtonId, swatchId } from './columnEditor';
import { INPUT_CLASS } from './fields';
import { icon } from './icons';
import { Message } from './message';
import { type Editor, type EditorOption, type Model } from './model';
import { type H, type Translate } from './viewTypes';

const FIELD = 'flex flex-col gap-1 text-xs text-muted';

const checkbox = (h: H, label: string, on: boolean, flag: 'multiple' | 'allowCreate' | 'time'): Html => h.label([h.Class('flex items-center gap-2 text-xs')], [
  h.input([h.Type('checkbox'), h.Checked(on), h.OnChange(() => Message.ToggledEditorFlag({ flag, on: !on }))]), h.span([], [label]),
]);

const colorGrid = (h: H, model: Model, t: Translate, option: EditorOption, index: number): Html => h.div([
  h.Role('listbox'), h.AriaLabel(t('column.optionColor')), h.Class('mt-1 grid w-full grid-cols-7 gap-1 rounded-md border border-border bg-surface p-1.5'),
  h.OnKeyDownPreventDefault(key => key === 'ArrowRight' ? Option.some(Message.MovedColor({ key: option.key, delta: 1 }))
    : key === 'ArrowLeft' ? Option.some(Message.MovedColor({ key: option.key, delta: -1 }))
    : key === 'ArrowDown' ? Option.some(Message.MovedColor({ key: option.key, delta: COLOR_GRID_COLUMNS }))
    : key === 'ArrowUp' ? Option.some(Message.MovedColor({ key: option.key, delta: -COLOR_GRID_COLUMNS }))
    : key === 'Escape' ? Option.some(Message.ToggledColorGrid({ key: option.key })) : Option.none()),
], TABLE_COLORS.map((color: TableColor, at) => h.button([
  h.Key(color), h.Id(swatchId(model, option.key, at)), h.Type('button'), h.Role('option'), h.AriaSelected(color === option.color),
  h.AriaLabel(t(`color.${color}`)), h.Title(t(`color.${color}`)), h.Tabindex(model.editor?.colorOpen?.index === at ? 0 : -1),
  h.Class(`flex size-7 items-center justify-center rounded ${color === option.color ? 'ring-2 ring-focus' : 'hover:bg-surface-muted'}`),
  h.OnClick(Message.PickedColor({ key: option.key, color })),
], [h.span([h.AriaHidden(true), h.Class(`h-4 w-4 rounded-sm ${swatchClass(color)}`)], [])])));

const optionRow = (h: H, model: Model, t: Translate, option: EditorOption, index: number, open: boolean): Html => h.div([h.Key(`option-${option.key}`), h.Class('flex flex-wrap items-center gap-1.5')], [
  h.input([h.Type('text'), h.Value(option.value), h.AriaLabel(t('column.optionValue')), h.Placeholder(t('column.optionValue')), h.Class(`${INPUT_CLASS} min-w-[7rem] flex-[2]`),
    h.OnInput(text => Message.ChangedOptionField({ key: option.key, field: 'value', text }))]),
  h.input([h.Type('text'), h.Value(option.description), h.AriaLabel(t('column.optionDescription')), h.Placeholder(t('column.optionDescription')), h.Class(`${INPUT_CLASS} min-w-[6rem] flex-1 text-muted`),
    h.OnInput(text => Message.ChangedOptionField({ key: option.key, field: 'description', text }))]),
  h.button([
    h.Id(colorButtonId(model, option.key)), h.Type('button'), h.AriaHasPopup('listbox'), h.AriaExpanded(open),
    h.AriaLabel(`${t('column.optionColor')}: ${t(`color.${option.color}`)}`), h.Title(`${t('column.optionColor')}: ${t(`color.${option.color}`)}`),
    h.Class('inline-flex h-[26px] shrink-0 items-center gap-0.5 rounded border border-border px-1 hover:bg-surface-muted'), h.OnClick(Message.ToggledColorGrid({ key: option.key })),
  ], [h.span([h.AriaHidden(true), h.Class(`h-3.5 w-3.5 rounded-sm ${swatchClass(option.color)}`)], []), h.span([h.Class('text-muted')], [icon(h, 'down', 10)])]),
  button(h, { size: 'sm', variant: 'ghost', isIconOnly: true, onClick: Message.RemovedOption({ key: option.key }), attributes: [h.AriaLabel(t('column.optionRemove'))] }, [icon(h, 'trash', 12)]),
  ...(open ? [colorGrid(h, model, t, option, index)] : []),
]);

const losses = (h: H, t: Translate, editor: Editor): Html | null =>
  editor.multipleLoss === 0 && editor.typeLoss === 0 ? null : h.p([h.Role('alert'), h.Class('flex items-start gap-1.5 rounded-md border border-warning bg-warning-muted px-2 py-1.5 text-xs text-warning')], [
    h.span([], [
      ...(editor.multipleLoss > 0 ? [t('column.multipleLoss', { n: editor.multipleLoss })] : []),
      ...(editor.multipleLoss > 0 && editor.typeLoss > 0 ? [' '] : []),
      ...(editor.typeLoss > 0 ? [t('column.typeLoss', { n: editor.typeLoss })] : []),
    ]),
  ]);

const formulaFields = (h: H, model: Model, t: Translate, editor: Editor): Html => h.div([h.Key('formula'), h.Class('flex flex-col gap-2')], [
  h.label([h.Class(FIELD)], [t('formula.expression'), h.textarea([
    h.Value(editor.formula), h.Rows(3), h.Placeholder(t('formula.placeholder')), h.Class('kit-well px-3 py-2 font-mono text-body'),
    h.OnInput(text => Message.ChangedEditorField({ field: 'formula', text })),
  ])]),
  h.div([h.Role('group'), h.AriaLabel(t('formula.insertColumn')), h.Class('flex flex-wrap items-center gap-1')],
    (model.doc?.columns ?? []).filter(column => column.id !== editor.original.id).map(column =>
      button(h, { size: 'sm', variant: 'ghost', onClick: Message.InsertedFormulaText({ text: column.id }) }, [column.name]))),
  ...((model.workbook?.sheets ?? []).some(sheet => sheet.id !== model.pageId) ? [h.div([h.Role('group'), h.AriaLabel(t('formula.insertSheet')), h.Class('flex flex-wrap items-center gap-1')],
    (model.workbook?.sheets ?? []).filter(sheet => sheet.id !== model.pageId).map(sheet =>
      button(h, { size: 'sm', variant: 'ghost', onClick: Message.InsertedFormulaSheet({ id: sheet.id, title: sheet.title }) }, [sheet.title])))] : []),
]);

const fields = (h: H, model: Model, t: Translate, editor: Editor): ReadonlyArray<Html | null> => {
  const type = editor.type as typeof COLUMN_TYPES[number];

  return [
    h.label([h.Class(FIELD)], [t('column.name'), h.input([
      h.Type('text'), h.Value(editor.name), h.DataAttribute('editor-name', ''), h.Autocomplete('off'), h.Class('kit-well h-9 px-3 text-body'),
      h.OnInput(text => Message.ChangedEditorField({ field: 'name', text })),
    ])]),
    select(h, {
      id: `native-table-${model.key}-editor-type`, label: t('column.type'), value: editor.type, size: 'sm',
      options: COLUMN_TYPES.map(item => ({ value: item, label: t(typeLabelKey(item)) })),
      onChange: text => Message.ChangedEditorField({ field: 'type', text }),
    }),
    ...(type === 'formula' ? [formulaFields(h, model, t, editor)] : []),
    h.label([h.Class(FIELD)], [t('column.description'), h.textarea([
      h.Rows(2), h.Value(editor.description), h.Placeholder(t('column.descriptionHint')), h.Class('kit-well px-3 py-2 text-body'),
      h.OnInput(text => Message.ChangedEditorField({ field: 'description', text })),
    ])]),
    ...(supportsMultiple(type) ? [checkbox(h, t('column.allowMultiple'), editor.multiple, 'multiple')] : []),
    ...(type === 'select' ? [checkbox(h, t('column.allowCreate'), editor.allowCreate, 'allowCreate')] : []),
    ...(type === 'date' ? [checkbox(h, t('column.withTime'), editor.time, 'time')] : []),
    ...(hasOptions(type) ? [h.div([h.Class('flex flex-col gap-1.5')], [
      h.p([h.Class('text-xs text-muted')], [t('column.options')]),
      ...editor.options.map((option, index) => optionRow(h, model, t, option, index, editor.colorOpen?.key === option.key)),
      button(h, { size: 'sm', variant: 'ghost', onClick: Message.AddedOption() }, [icon(h, 'plus', 12), t('column.optionAdd')]),
    ])] : []),
    losses(h, t, editor),
  ];
};

/** The column editor: one dialog with the name, type, hint, the settings of the type and the option list. */
export const columnEditorDialog = (h: H, model: Model, t: Translate): Html | null => {
  const editor = model.editor;

  return modal(h, {
    model: model.editorDialog, toParentMessage: message => Message.GotEditorDialog({ message }), isOpen: editor !== null,
    title: editor ? t('column.editTitle', { name: editor.original.name }) : '', description: '',
    body: editor ? [h.div([h.Class('mt-1 flex flex-col gap-3')], fields(h, model, t, editor))] : [], closeLabel: t('common.close'),
    footer: closeButton => [
      button(h, { size: 'sm', attributes: closeButton }, [t('common.cancel')]),
      button(h, { size: 'sm', variant: 'primary', isDisabled: !editor || editor.name.trim() === '', onClick: Message.SavedEditor() }, [t('common.save')]),
    ],
  });
};
