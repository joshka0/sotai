import * as Dialog from '@foldkit/ui/dialog';
import { type Html, type HtmlBuilder } from 'foldkit/html';
import { defineView } from 'foldkit/submodel';
import { button } from '../../fk/kit/button';
import * as Palette from '../../fk/kit/command';
import { modal } from '../../fk/kit/modal';
import { fuzzyFilter } from '../fuzzy';
import { SEARCH_OPERATORS } from '../searchOperators';
import { icon, type IconName } from './icons';
import { Message } from './message';
import { type Model, type SearchHit, canEdit, hasQuery, spaceName } from './model';
import { canSave } from './update';

type Translate = (key: string, options?: Record<string, unknown>) => string;

type Group = Palette.CommandGroup<Message>;

const KIND_ICON: Readonly<Record<string, IconName>> = { table: 'table', board: 'board', form: 'form', pdf: 'pdf', office: 'office', base: 'database', folder: 'folder' };

const hitRow = (model: Model, hit: SearchHit, h: HtmlBuilder<Message>): Html => {
  const tags = hit.tags ?? [];

  return h.span([h.Class('flex min-w-0 flex-1 flex-col')], [
    h.span([h.Class('flex items-center gap-2')], [
      h.span([h.Class('min-w-0 truncate')], [hit.title]),
      h.span([h.Class('shrink-0 text-xs text-muted')], [spaceName(model, hit.space)]),
      ...(tags.length === 0 ? [] : [h.span([h.Class('ml-auto hidden shrink-0 items-center gap-1 sm:flex')], [
        ...tags.slice(0, 3).map(tag => h.span([h.Key(tag), h.Class('rounded-full bg-surface-muted px-1.5 py-0.5 text-[11px] text-muted')], [`#${tag}`])),
        ...(tags.length > 3 ? [h.span([h.Class('text-[11px] text-muted')], [`+${tags.length - 3}`])] : []),
      ])]),
    ]),
    h.span([h.Class('block truncate text-xs text-muted')], [hit.snippet]),
  ]);
};

const actions = (model: Model, t: Translate): ReadonlyArray<{ id: string; label: string; icon: IconName }> => [
  ...(canEdit(model) ? [
    { id: 'doc', label: t('switcher.createPage'), icon: 'fileText' as const },
    { id: 'board', label: t('switcher.createBoard'), icon: 'board' as const },
    { id: 'table', label: t('switcher.createTable'), icon: 'table' as const },
    { id: 'form', label: t('switcher.createForm'), icon: 'form' as const },
    { id: 'new-base', label: t('switcher.createBase'), icon: 'database' as const },
    { id: 'new-task-board', label: t('switcher.createTaskBoard'), icon: 'taskBoard' as const },
  ] : []),
  { id: 'cycle-theme', label: t('switcher.cycleTheme', { theme: t(`settings.theme.${model.theme}`) }), icon: 'theme' as const },
  { id: 'help', label: t('auth.userMenu.help'), icon: 'help' as const },
  { id: 'tours', label: t('tours.menuLabel'), icon: 'help' as const },
];

const groups = (model: Model, t: Translate, h: HtmlBuilder<Message>): ReadonlyArray<Group> => {
  const searching = model.search._tag === 'Running';
  const hits = model.search._tag === 'Done' ? model.search.hits : [];

  const saved: Group = { id: 'saved', heading: t('search.saved.title'), items: hasQuery(model) ? [] : model.saved.map(search => {
    const scope = search.space === null ? t('search.saved.allSpaces') : search.space !== model.space ? spaceName(model, search.space) : undefined;

    return {
      id: `saved:${search.id}`, label: search.name, icon: icon(h, 'bookmark'),
      content: h.span([h.Class('flex min-w-0 flex-1 flex-col')], [
        h.span([h.Class('flex items-center gap-2')], [h.span([h.Class('min-w-0 truncate')], [search.name]), ...(scope ? [h.span([h.Class('shrink-0 text-xs text-muted')], [scope])] : [])]),
        h.span([h.Class('block truncate font-mono text-xs text-muted')], [search.query]),
      ]),
      action: { label: t('search.saved.delete', { name: search.name }), onClick: Message.OpenedDelete({ search }), icon: icon(h, 'x', 'size-3') },
    };
  }) };

  const recents: Group = { id: 'recent', heading: t('switcher.recent'), items: fuzzyFilter(model.query, model.recents, page => page.title).map(page => ({
    id: `recent:${page.space}:${page.id}`, label: page.title,
    icon: page.icon ? h.span([h.AriaHidden(true)], [page.icon]) : icon(h, 'clock'),
  })) };

  const results: Group = { id: 'results', heading: searching ? t('switcher.searching') : t('switcher.searchResults'), items: !hasQuery(model) ? [] : [
    ...(hits.length === 0 && !searching ? [{
      id: 'no-results', label: t('switcher.noResults', { query: model.query.trim() }), isDisabled: true,
      content: h.span([h.DataAttribute('testid', 'empty-state'), h.Class('kit-empty-state w-full')], [t('switcher.noResults', { query: model.query.trim() })]),
    }] : []),
    ...hits.map(hit => ({ id: `hit:${hit.id}`, label: `${hit.title} ${spaceName(model, hit.space)}`, icon: icon(h, KIND_ICON[hit.kind ?? ''] ?? 'fileText'), content: hitRow(model, hit, h) })),
    ...(canSave(model) ? [
      { id: 'save-search', label: t('search.saved.save'), icon: icon(h, 'bookmarkPlus') },
      ...(model.space !== '' && canEdit(model) ? [{ id: 'save-base', label: t('switcher.saveAsBase'), icon: icon(h, 'database') }] : []),
    ] : []),
  ] };

  const actionGroup: Group = { id: 'actions', heading: t('switcher.actions'), items: fuzzyFilter(model.query, actions(model, t), action => action.label).map(action => ({
    id: `action:${action.id}`, label: action.label, icon: icon(h, action.icon),
  })) };

  return [saved, recents, results, actionGroup];
};

const scopeChip = (model: Model, t: Translate, h: HtmlBuilder<Message>): Html | undefined => {
  if (model.searchSpace !== '') return h.button([
    h.Type('button'), h.Title(t('search.saved.resetScope')), h.AriaLabel(t('search.saved.resetScope')), h.OnClick(Message.ChangedScope({ space: '' })),
    h.Class('flex shrink-0 items-center gap-1 rounded-full bg-surface-muted px-2 py-0.5 text-xs text-muted'),
  ], [spaceName(model, model.searchSpace), icon(h, 'x', 'size-2.5')]);

  if (model.space === '') return undefined;

  return h.button([
    h.Type('button'), h.AriaPressed('false'), h.OnClick(Message.ChangedScope({ space: model.space })),
    h.Class('flex shrink-0 items-center gap-1 rounded-full border border-border px-2 py-0.5 text-xs text-muted hover:bg-surface-muted'),
  ], [t('search.saved.onlySpace', { space: spaceName(model, model.space) })]);
};

const operatorHint = (t: Translate, h: HtmlBuilder<Message>): Html => h.div([
  h.AriaLabel(t('search.operators.label')), h.Class('flex flex-wrap items-center gap-x-1.5 gap-y-1 border-b border-border px-3.5 py-1.5 text-xs text-muted'),
], [
  h.span([], [t('search.operators.title')]),
  ...SEARCH_OPERATORS.map(operator => h.button([
    h.Key(operator.id), h.Type('button'), h.Tabindex(-1), h.Title(t(`search.operators.${operator.id}`)),
    h.OnClick(Message.PickedOperator({ id: operator.id })),
    h.Class('rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[11px] text-foreground'),
  ], [operator.label])),
]);

const saveDialog = (model: Model, t: Translate, h: HtmlBuilder<Message>): Html | null => modal(h, {
  model: model.saveDialog,
  toParentMessage: (message: Dialog.Message) => Message.GotSaveDialog({ message }),
  isOpen: true,
  title: t('search.saved.dialogTitle'),
  description: model.query.trim(),
  closeLabel: t('ui.close'),
  body: [
    h.label([h.Class('kit-field mt-3')], [
      t('search.saved.nameLabel'),
      h.input([h.Value(model.saveName), h.Class('kit-well h-9 px-3 text-body'), h.OnInput(value => Message.ChangedSaveName({ value }))]),
    ]),
    ...(model.searchSpace === '' ? [] : [h.label([h.Class('mt-3 flex items-center gap-2 text-sm')], [
      h.input([h.Type('checkbox'), h.Checked(model.savePinned), h.OnChange(() => Message.ChangedSavePinned({ value: !model.savePinned }))]),
      spaceName(model, model.searchSpace),
    ])]),
  ],
  footer: closeButton => [
    button(h, { attributes: closeButton }, [t('ui.cancel')]),
    button(h, { variant: 'primary', isDisabled: model.saveName.trim() === '' || model.savePending, onClick: Message.SubmittedSave() }, [model.savePending ? t('ui.pleaseWait') : t('search.saved.saveAction')]),
  ],
});

const deleteDialog = (model: Model, t: Translate, h: HtmlBuilder<Message>): Html | null => modal(h, {
  model: model.deleteDialog,
  toParentMessage: (message: Dialog.Message) => Message.GotDeleteDialog({ message }),
  isOpen: model.deleting !== null,
  title: t('search.saved.deleteTitle'),
  description: t('search.saved.deleteBody', { name: model.deleting?.name ?? '' }),
  closeLabel: t('ui.close'),
  footer: closeButton => [
    button(h, { attributes: closeButton }, [t('ui.cancel')]),
    button(h, { variant: 'danger', isDisabled: model.deletePending, onClick: Message.ConfirmedDelete() }, [model.deletePending ? t('ui.pleaseWait') : t('ui.delete')]),
  ],
});

export const view = defineView<Model, Message, Readonly<{ t: Translate }>>((model, { t }, h: HtmlBuilder<Message>) => {
  const chip = scopeChip(model, t, h);
  const showHint = !hasQuery(model) || model.query.includes(':');

  return h.div([h.Style({ display: 'contents' })], [
    Palette.render(h, model.palette, {
      ariaLabel: t('switcher.label'), inputLabel: t('switcher.placeholder'), placeholder: t('switcher.placeholder'), clearLabel: t('publicSite.search.clear'),
      query: model.query, groups: groups(model, t, h), emptyState: t('switcher.emptyHint'),
      ...(chip ? { suffix: chip } : {}), ...(showHint ? { hint: operatorHint(t, h) } : {}),
      overlays: [saveDialog(model, t, h), deleteDialog(model, t, h)],
    }, message => Message.GotPalette({ message })),
  ]);
});
