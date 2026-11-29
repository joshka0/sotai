import { type Html } from 'foldkit/html';
import { COLUMN_TYPES, typeLabelKey } from '../../../tables/columnTypes';
import { button } from '../../fk/kit/button';
import { modal } from '../../fk/kit/modal';
import { select } from '../../fk/kit/select';
import { compactSelect } from './fields';
import { icon } from './icons';
import { Message } from './message';
import { type Model } from './model';
import { PREVIEW_ROWS, bodyRows, chosenColumns } from './paste';
import { type H, type Translate } from './viewTypes';

const preview = (h: H, model: Model, t: Translate): ReadonlyArray<Html> => {
  const paste = model.paste;
  const existing = model.doc?.columns ?? [];

  if (!paste) return [];
  const creating = existing.length === 0;
  const columns = creating ? chosenColumns(paste) : paste.inferred;
  const rows = bodyRows(paste);

  return [
    h.div([h.Class('flex flex-wrap items-center gap-3')], [
      h.label([h.Class('flex items-center gap-2 text-xs')], [
        h.input([h.Type('checkbox'), h.Checked(paste.header), h.OnChange(() => Message.ToggledPasteHeader({ on: !paste.header }))]), h.span([], [t('paste.hasHeader')]),
      ]),
      ...(creating ? [] : [select(h, {
        id: `native-table-${model.key}-paste-mode`, label: t('paste.mode'), value: paste.mode, size: 'sm',
        options: [{ value: 'append', label: t('paste.modeAppend') }, { value: 'replace', label: t('paste.modeReplace') }],
        onChange: value => Message.ChangedPasteMode({ mode: value === 'replace' ? 'replace' : 'append' }),
      })]),
    ]),
    h.p([h.Class('text-xs text-muted')], [creating ? t('paste.willCreate') : t('paste.willMap', { n: existing.length })]),
    h.div([h.Class('overflow-x-auto rounded-md border border-border')], [h.table([h.Class('w-full border-collapse text-left text-xs')], [
      h.thead([], [h.tr([h.Class('border-b border-border bg-surface-muted')], columns.map((column, index) => h.th([h.Key(column.id), h.Class('p-2 align-top font-medium')], [
        h.span([h.Class('flex items-center gap-1')], [h.span([h.Class('text-muted')], [icon(h, column.type, 13)]), h.span([h.Class('truncate')], [creating ? column.name : existing[index]?.name ?? column.name])]),
        ...(creating ? [compactSelect(h, {
          label: t('paste.type', { name: column.name }), value: column.type, className: 'mt-1',
          choices: COLUMN_TYPES.map(type => ({ value: type, label: t(typeLabelKey(type)) })), onChange: type => Message.ChangedPasteType({ colId: column.id, type }),
        })] : []),
      ])))]),
      h.tbody([], rows.slice(0, PREVIEW_ROWS).map((line, rowIndex) => h.tr([h.Key(`row-${rowIndex}`), h.Class('border-b border-border last:border-0')], columns.map((column, index) =>
        h.td([h.Key(column.id), h.Class('max-w-[12rem] truncate p-2 text-muted')], [line[index] ?? ''])))),
      ),
    ])]),
    ...(rows.length > PREVIEW_ROWS ? [h.p([h.Class('text-xs text-muted')], [t('paste.more', { n: rows.length - PREVIEW_ROWS })])] : []),
  ];
};

/** The preview of a pasted block: what would be written, and where, before anything is. */
export const pasteDialog = (h: H, model: Model, t: Translate): Html | null => {
  const paste = model.paste;
  const rows = paste ? bodyRows(paste) : [];
  const columns = paste ? (model.doc?.columns.length === 0 ? chosenColumns(paste) : paste.inferred) : [];

  return modal(h, {
    model: model.pasteDialog, toParentMessage: message => Message.GotPasteDialog({ message }), isOpen: paste !== null,
    title: t('paste.title'), description: paste ? t('paste.summary', { rows: rows.length, columns: columns.length }) : '',
    body: [h.div([h.Class('mt-2 flex flex-col gap-3')], preview(h, model, t))], closeLabel: t('common.close'),
    footer: closeButton => [h.div([h.Class('flex justify-end gap-2')], [
      button(h, { size: 'sm', attributes: closeButton }, [t('common.cancel')]),
      button(h, { size: 'sm', variant: 'primary', isDisabled: rows.length === 0, onClick: Message.ConfirmedPaste() }, [t('paste.confirm')]),
    ])],
  });
};
