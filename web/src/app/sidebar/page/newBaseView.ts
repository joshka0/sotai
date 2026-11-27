import { Option } from 'effect';
import { type ChildAttribute, type Html } from 'foldkit/html';
import { button } from '../../fk/kit/button';
import { isValidFileName } from '../slugUtils';
import { baseLocations, basesText, filterLocations, labelOf } from './baseRules';
import { SelectOnFocus } from './createMount';
import { icon } from './icons';
import { Message } from './message';
import { type Dialogs, type Model } from './model';
import { type H } from './viewTypes';

type NewBase = Extract<Dialogs, { _tag: 'NewBase' }>;

const NAME_ID = 'sidebar-newbase-name';

const HINT_ID = 'sidebar-newbase-name-hint';

const MUTED = 'text-muted';

const locationList = (h: H, model: Model, dialog: NewBase, rootLabel: string): Html => {
  const t = basesText(model.context.locale);
  const shown = filterLocations(baseLocations(model.tree, rootLabel), dialog.filter);

  return h.div([h.Class('rounded-md border border-border')], [
    h.label([h.Class('flex items-center gap-2 border-b border-border px-2 py-1')], [
      icon(h, 'search', 'size-3.5 shrink-0 opacity-50'),
      h.input([h.Type('text'), h.Value(dialog.filter), h.Placeholder(t('new.searchLocations')), h.AriaLabel(t('new.searchLocations')), h.Class('min-w-0 flex-1 bg-transparent outline-none'),
        h.OnInput(value => Message.EditedBaseField({ field: 'filter', value })),
        // A filter has no Enter action: Enter must not make the base.
        h.OnKeyDownPreventDefault(key => key === 'Enter' ? Option.some(Message.EffectFinished()) : Option.none())]),
    ]),
    shown.length === 0 ? h.p([h.Class(`px-2.5 py-2 text-xs ${MUTED}`)], [t('new.noLocations')])
      : h.div([h.Role('listbox'), h.AriaLabel(t('new.location')), h.Class('max-h-48 overflow-y-auto')], shown.map(place => h.button([
        h.Key(place.dir || '.'), h.Type('button'), h.Role('option'), h.AriaSelected(place.dir === dialog.dir), h.OnClick(Message.PickedBaseDir({ dir: place.dir })),
        h.Class(`flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-sm hover:bg-surface-muted ${place.dir === dialog.dir ? 'bg-surface-muted font-medium' : ''}`),
        h.Style({ paddingLeft: `${(dialog.filter ? 0 : place.depth) * 14}px` }),
      ], [
        icon(h, 'folder', 'size-3.5 shrink-0 opacity-60'), h.span([h.Class('truncate')], [place.label]),
        ...(place.dir === '' ? [] : [h.span([h.Class(`ml-auto max-w-[45%] shrink-0 truncate text-xs ${MUTED}`)], [place.dir])]),
      ]))),
  ]);
};

const scope = (h: H, t: ReturnType<typeof basesText>, dialog: NewBase, location: string): Html => dialog.dir === ''
  ? h.div([h.Class('flex flex-col gap-1.5')], [
    h.p([h.Class(MUTED)], [t('new.startingPoint')]),
    h.p([h.Class('flex items-start gap-2 text-foreground')], [icon(h, 'database', 'mt-0.5 size-3.5 shrink-0 opacity-60'), t('new.scopeRoot')]),
  ])
  : h.div([h.Role('radiogroup'), h.AriaLabel(t('new.startingPoint')), h.Class('flex flex-col gap-1.5')], [
    h.span([h.Class(MUTED)], [t('new.startingPoint')]),
    ...([[true, t('new.scopeFolder', { location })], [false, t('new.scopeAll')]] as const).map(([scoped, label]) => h.label([h.Key(String(scoped)), h.Class('flex items-center gap-2')], [
      h.input([h.Type('radio'), h.Name('sidebar-newbase-scope'), h.Checked(dialog.scoped === scoped), h.Disabled(dialog.pending), h.OnChange(() => Message.ChoseBaseScope({ scoped }))]), label])),
  ]);

/** A name, a location with a searchable list, what the base lists, and a failure. */
export const newBaseBody = (h: H, model: Model, dialog: NewBase): ReadonlyArray<Html> => {
  const t = basesText(model.context.locale);
  const rootLabel = t('new.rootLabel');
  const valid = isValidFileName(dialog.name, 'base');
  const location = labelOf(model.tree, dialog.dir, rootLabel);

  return [h.div([h.Class('flex flex-col gap-3 text-sm')], [
    h.div([h.Class('flex flex-col gap-1')], [
      h.label([h.For(NAME_ID), h.Class(MUTED)], [t('new.name')]),
      h.input([
        h.Id(NAME_ID), h.Type('text'), h.Autofocus(true), h.Value(dialog.name), h.Maxlength(120), h.Disabled(dialog.pending), h.AriaInvalid(!valid), h.AriaDescribedBy(HINT_ID),
        h.OnMount(SelectOnFocus()), h.OnInput(value => Message.EditedBaseField({ field: 'name', value })),
        h.OnKeyDownPreventDefault(key => key === 'Enter' ? Option.some(Message.SubmittedDialog()) : Option.none()),
        h.Class('kit-well h-9 w-full px-3 text-body outline-none aria-[invalid=true]:border-danger disabled:cursor-not-allowed'),
      ]),
      h.span([h.Id(HINT_ID), h.Class(`text-xs ${valid ? MUTED : 'text-danger'}`)], [valid ? t('new.nameHint') : t('new.nameInvalid')]),
    ]),
    h.div([h.Class('flex flex-col gap-1')], [
      h.span([h.Class(MUTED)], [t('new.location')]),
      h.button([h.Type('button'), h.AriaExpanded(dialog.picking), h.Disabled(dialog.pending), h.OnClick(Message.ToggledBasePicker()),
        h.Class('flex items-center gap-2 rounded-md border border-border bg-surface px-2 py-1.5 text-left hover:bg-surface-muted disabled:cursor-not-allowed')], [
        icon(h, 'folder', 'size-3.5 shrink-0 opacity-60'),
        h.span([h.Class('min-w-0 flex-1 truncate')], [h.span([h.Class('font-medium')], [location]), ...(dialog.dir === '' ? [] : [h.span([h.Class(`ml-2 text-xs ${MUTED}`)], [dialog.dir])])]),
        h.span([h.Class(`inline-flex shrink-0 items-center gap-0.5 text-xs ${MUTED}`)], [t('new.change'), icon(h, 'chevronDown', `size-3 ${dialog.picking ? 'rotate-180' : ''}`)]),
      ]),
      ...(dialog.picking ? [locationList(h, model, dialog, rootLabel)] : []),
    ]),
    h.div([h.Class('flex flex-col gap-1.5')], [scope(h, t, dialog, location), h.p([h.Class(`text-xs ${MUTED}`)], [t('new.viewHint')])]),
    ...(dialog.error ? [h.p([h.Role('alert'), h.Class('text-xs text-danger')], [dialog.error])] : []),
  ])];
};

/** Cancel, and Create with a spinner while the request runs. */
export const newBaseFooter = (h: H, model: Model, dialog: NewBase, closeButton: ReadonlyArray<ChildAttribute>): ReadonlyArray<Html> => {
  const t = basesText(model.context.locale);

  return [
    button(h, { variant: 'ghost', attributes: closeButton }, [t('editor.cancel')]),
    button(h, { variant: 'primary', isDisabled: !isValidFileName(dialog.name, 'base') || dialog.pending, onClick: Message.SubmittedDialog(), attributes: [h.AriaBusy(dialog.pending)] },
      [...(dialog.pending ? [icon(h, 'spinner', 'size-3.5 animate-spin')] : []), dialog.pending ? t('new.creating') : t('new.create')]),
  ];
};
