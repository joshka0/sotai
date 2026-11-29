import { Match, Option, Predicate } from 'effect';
import { type Html } from 'foldkit/html';
import { swatchClass } from '../../../tables/colors';
import { INPUT_CLASS } from './fields';
import { icon } from './icons';
import { Message } from './message';
import { type Model, type PickerTarget } from './model';
import { pickerInputId } from './panel';
import { canCreate, pickerChoices, pickerSubject } from './picker';
import { type H, type Translate } from './viewTypes';

export const sameTarget = (a: PickerTarget | undefined, b: PickerTarget): boolean =>
  a !== undefined && Match.value(a).pipe(Match.tagsExhaustive({
    Rule: a => Predicate.isTagged(b, 'Rule') && a.index === b.index,
    Field: a => Predicate.isTagged(b, 'Field') && a.colId === b.colId,
    Bulk: () => Predicate.isTagged(b, 'Bulk'),
  }));

/**
 * The value picker, open inside its panel: a Search field first, then the options with colour and description.
 * A single-value picker closes on a pick. A multi-value picker stays open.
 */
export const pickerView = (h: H, model: Model, t: Translate, target: PickerTarget): Html | null => {
  const picker = model.picker;
  const subject = picker && pickerSubject(model, target);

  if (!picker || !subject || !sameTarget(picker.target, target)) return null;
  const { column, held } = subject;
  const choices = pickerChoices(model, picker);
  const creating = canCreate(model, picker);
  const holds = new Set(held);

  return h.div([h.Class('mt-1 w-full rounded-md border border-border bg-surface p-1'), h.DataAttribute('value-picker', '')], [
    h.input([
      h.Id(pickerInputId(model)), h.Type('text'), h.Value(picker.query), h.AriaLabel(t('picker.search')), h.Placeholder(t('picker.search')), h.Autocomplete('off'),
      h.Class(`${INPUT_CLASS} w-full`), h.OnInput(query => Message.ChangedPickerQuery({ query })),
      h.OnKeyDownPreventDefault(key => Match.value(key).pipe(
        Match.when('ArrowDown', () => Option.some(Message.MovedPicker({ delta: 1 }))),
        Match.when('ArrowUp', () => Option.some(Message.MovedPicker({ delta: -1 }))),
        Match.when('Enter', () => Option.some(Message.PickedHighlighted())),
        Match.orElse(() => Option.none()),
      )),
    ]),
    h.div([h.Role('listbox'), h.AriaMultiSelectable(column.multiple === true), h.AriaLabel(column.name), h.Class('max-h-48 overflow-y-auto py-1')], [
      ...(choices.length === 0 && !creating ? [h.p([h.Class('px-2 py-3 text-center text-xs text-muted')], [t('picker.empty')])] : []),
      ...choices.map((choice, at) => h.div([h.Key(choice.value), h.Class('flex items-start gap-1')], [
        h.button([
          h.Type('button'), h.Role('option'), h.AriaSelected(holds.has(choice.value)),
          h.Class(`flex min-w-0 flex-1 items-start gap-2 rounded px-2 py-1.5 text-left text-xs hover:bg-surface-muted${at === picker.active ? ' bg-surface-muted' : ''}`),
          h.OnClick(Message.ToggledPickerValue({ value: choice.value })),
        ], [
          h.span([h.Class('mt-0.5 flex w-3 shrink-0 justify-center text-accent')], holds.has(choice.value) ? [icon(h, 'checkbox', 12)] : []),
          ...(column.type === 'user' ? [] : [h.span([h.Class(`mt-1 inline-block size-2.5 shrink-0 rounded-sm ${swatchClass(choice.color)}`)], [])]),
          h.span([h.Class('min-w-0 flex-1')], [
            h.span([h.Class('block truncate text-foreground')], [choice.value]),
            ...(choice.description ? [h.span([h.Class('block truncate text-[11px] text-muted')], [choice.description])] : []),
            ...(choice.orphan ? [h.span([h.Class('block text-[11px] text-warning')], [t('cell.outOfList')])] : []),
          ]),
        ]),
        ...(choice.orphan && target._tag === 'Field' && model.canEdit ? [h.button([
          h.Type('button'), h.AriaLabel(t('picker.addToList')), h.Title(t('picker.addToList')), h.Class('mt-1 shrink-0 text-muted hover:text-foreground'),
          h.OnClick(Message.AddedToList({ value: choice.value })),
        ], [icon(h, 'plus', 12)])] : []),
      ])),
    ]),
    ...(creating ? [h.button([
      h.Type('button'), h.Class('flex w-full items-center gap-1.5 border-t border-border px-2 py-1.5 text-left text-xs text-accent hover:bg-surface-muted'),
      h.OnClick(Message.CreatedPickerValue()),
    ], [icon(h, 'plus', 12), t('picker.create', { value: picker.query.trim() })])] : []),
  ]);
};
