import { Option } from 'effect';
import { type ChildAttribute, type Html } from 'foldkit/html';
import { button } from '../../fk/kit/button';
import { select } from '../../fk/kit/select';
import { icon } from './icons';
import { clashFor, KIND_CHOICES, placeFor, placesAndPages, type Place } from './createRules';
import { type PageKindChoice } from './createSchemas';
import { Message } from './message';
import { type Dialogs, type Model } from './model';
import { KIND_BUTTON_ID } from './updateCreate';
import { isGuest } from './selectors';
import { type H } from './viewTypes';

type CreatePage = Extract<Dialogs, { _tag: 'CreatePage' }>;

const NAME_ID = 'sidebar-create-name';

const HINT_ID = 'sidebar-create-hint';

const FOLD_ID = 'sidebar-create-fold';

// The React dialog drew all of its words as fixed English, and the bundles are over the file size limit: they have no
// keys yet. Add keys when the bundles are split.
const placeLabel = (space: string, place: Place): string => place.path ? `${space} › ${place.path.split('/').join(' › ')}` : `${space} (top level)`;

const alertIcon = (h: H): Html => h.svg([h.AriaHidden(true), h.Class('size-3.5 shrink-0'), h.ViewBox('0 0 24 24'), h.Fill('none'), h.Stroke('currentColor'), h.StrokeWidth('2'), h.StrokeLinecap('round'), h.StrokeLinejoin('round')], [
  h.path([h.D('m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3')], []), h.path([h.D('M12 9v4')], []), h.path([h.D('M12 17h.01')], []),
]);

/** One radio of the kind group. The arrow keys move and choose, as a radio group does. */
const kindButton = (h: H, dialog: CreatePage, choices: typeof KIND_CHOICES, kind: PageKindChoice, label: string): Html => {
  const kinds = choices.map(choice => choice.kind);
  const index = kinds.indexOf(dialog.kind);
  const step = (offset: number) => Option.fromNullOr(kinds[(index + offset + kinds.length) % kinds.length]).pipe(Option.map(next => Message.ChosePageKind({ kind: next, viaKey: true })));
  const selected = dialog.kind === kind;

  return button(h, { variant: selected ? 'primary' : 'secondary', size: 'sm', onClick: Message.ChosePageKind({ kind, viaKey: false }), attributes: [
    h.Id(KIND_BUTTON_ID(kind)), h.Key(kind), h.Role('radio'), h.AriaChecked(selected), h.Tabindex(selected ? 0 : -1),
    h.OnKeyDownPreventDefault(key => key === 'ArrowRight' || key === 'ArrowDown' ? step(1) : key === 'ArrowLeft' || key === 'ArrowUp' ? step(-1)
      : key === 'Home' ? Option.some(Message.ChosePageKind({ kind: kinds[0] ?? dialog.kind, viaKey: true }))
      : key === 'End' ? Option.some(Message.ChosePageKind({ kind: kinds[kinds.length - 1] ?? dialog.kind, viaKey: true })) : Option.none()),
  ] }, [label]);
};

/** The name with Create beside it, the reason or the clash under it, and the folded type and location. */
export const createPageBody = (h: H, model: Model, dialog: CreatePage): ReadonlyArray<Html> => {
  const space = model.context.space;
  const { places, pages } = placesAndPages(model.tree);
  const place = placeFor(dialog.kind, dialog.path, places);
  const title = dialog.name.trim();
  const clash = clashFor(pages, title, place.path);
  const where = place.path ? `${space} › ${place.path.split('/').join(' › ')}` : `${space}, top level`;
  // A guest creates only in the folder the dialog opened in: the server refuses the top level, the tasks folder and any
  // folder they may not create in, so neither the location nor the task board is offered (ADR 0038 "Guest view").
  const guest = isGuest(model);
  const choices = guest ? KIND_CHOICES.filter(choice => choice.kind !== 'taskboard') : KIND_CHOICES;
  const kindLabel = KIND_CHOICES.find(choice => choice.kind === dialog.kind)?.label ?? 'Page';

  return [h.div([h.Class('flex flex-col gap-2')], [
    h.label([h.For(NAME_ID), h.Class('text-body text-foreground')], ['Name']),
    h.div([h.Class('flex gap-2')], [
      h.input([
        h.Id(NAME_ID), h.Type('text'), h.Autofocus(true), h.Value(dialog.name), h.Placeholder('Page name'), h.AriaDescribedBy(HINT_ID), h.AriaInvalid(clash !== undefined),
        h.OnInput(value => Message.EditedPageName({ value })),
        h.OnKeyDownPreventDefault(key => key === 'Enter' ? Option.some(Message.SubmittedDialog()) : Option.none()),
        h.Class('kit-well h-10 min-w-0 flex-1 px-3 text-body outline-none aria-[invalid=true]:border-danger'),
      ]),
      button(h, { variant: 'primary', className: 'h-10', isDisabled: !title || clash !== undefined || dialog.pending, onClick: Message.SubmittedDialog() }, [dialog.pending ? 'Creating…' : 'Create']),
    ]),
    h.div([h.Id(HINT_ID), h.Class('flex flex-col gap-2')], [
      ...(title ? [] : [h.p([h.Class('m-0 text-small text-muted')], ['Create is off until you type a name.'])]),
      ...(clash ? [h.p([h.Role('alert'), h.Class('m-0 flex items-center gap-1.5 text-small text-danger')], [
        alertIcon(h), `A page named "${clash.title}" already exists in ${space}.`,
        h.button([h.Type('button'), h.OnClick(Message.OpenedExistingPage({ id: clash.id })), h.Class('underline')], ['Open it']),
      ])] : []),
      ...(dialog.error ? [h.p([h.Role('alert'), h.Class('m-0 text-small text-danger')], [dialog.error])] : []),
    ]),
    h.button([h.Type('button'), h.AriaExpanded(dialog.fold), h.AriaControls(FOLD_ID), h.OnClick(Message.ToggledPageFold()),
      h.Class('flex items-center gap-1.5 self-start whitespace-nowrap text-small text-accent')], [
      icon(h, dialog.fold ? 'chevronDown' : 'chevronRight', 'size-3.5 shrink-0'), 'Type and location',
      ...(dialog.fold ? [] : [h.span([h.Class('text-muted')], [`· ${kindLabel} · ${where}`])]),
    ]),
    ...(dialog.fold ? [h.div([h.Id(FOLD_ID), h.Class('flex flex-col gap-3 rounded-xl border border-edge bg-band p-3')], [
      h.div([h.Class('flex flex-col gap-2')], [
        h.span([h.AriaHidden(true), h.Class('text-body text-foreground')], ['Type']),
        h.div([h.Role('radiogroup'), h.AriaLabel('Type'), h.Class('flex flex-wrap gap-2')], choices.map(choice => kindButton(h, dialog, choices, choice.kind, choice.label))),
      ]),
      ...(dialog.kind === 'taskboard' || guest ? [] : [select(h, {
        id: 'sidebar-create-place', label: 'Location', value: place.path, className: 'w-full', onChange: path => Message.ChosePagePlace({ path }),
        options: places.map(entry => ({ value: entry.path, label: placeLabel(space, entry) })),
      })]),
    ])] : []),
  ])];
};

/** What the keyboard does now, and Cancel. */
export const createPageFooter = (h: H, model: Model, dialog: CreatePage, closeButton: ReadonlyArray<ChildAttribute>): ReadonlyArray<Html> => {
  const { places, pages } = placesAndPages(model.tree);
  const title = dialog.name.trim();
  const clash = clashFor(pages, title, placeFor(dialog.kind, dialog.path, places).path);

  return [h.div([h.Class('flex w-full items-center justify-between gap-3')], [
    h.span([h.Class('text-small text-muted')], [clash ? 'Pick another name to continue.' : title ? `Enter creates the ${dialog.kind === 'taskboard' ? 'task board' : 'page'}.` : 'Esc closes this dialog.']),
    button(h, { variant: 'ghost', attributes: closeButton }, ['Cancel']),
  ])];
};
