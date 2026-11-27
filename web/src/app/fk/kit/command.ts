import * as Dialog from '@foldkit/ui/dialog';
import { Effect, Option, Schema } from 'effect';
import { Command, Mount } from 'foldkit';
import { type Html, type HtmlBuilder } from 'foldkit/html';
import { defineMessageUnion } from 'foldkit/message';
import { defineView } from 'foldkit/submodel';
import { guardComposition } from './composition';

export const Model = Schema.Struct({ dialog: Dialog.Model, activeIndex: Schema.Number });

export type Model = typeof Model.Type;

export const Message = defineMessageUnion({
  GotDialog: { message: Dialog.Message },
  ChangedQuery: { query: Schema.String },
  ClearedQuery: {},
  MovedActive: { index: Schema.Number },
  PickedItem: { id: Schema.String },
  CompletedEffect: {},
});

export type Message = typeof Message.Type;

export type OutMessage =
  | Readonly<{ _tag: 'QueryChanged'; query: string }>
  | Readonly<{ _tag: 'Picked'; id: string }>
  | Readonly<{ _tag: 'Closed' }>;

type Result = Readonly<{ model: Model; commands?: ReadonlyArray<Command.Command<Message>>; outMessage?: OutMessage }>;

export type CommandItem<ParentMessage = Message> = Readonly<{
  id: string;
  label: string;
  detail?: string;
  icon?: Html;
  /** Replaces the label in the row; `label` stays the row's text for callers that filter. */
  content?: Html;
  /** A row that shows but cannot be highlighted or picked. */
  isDisabled?: boolean;
  /** A small button at the row's end, such as delete. A click on it does not pick the row. */
  action?: Readonly<{ label: string; onClick: ParentMessage; icon: Html }>;
}>;

export type CommandGroup<ParentMessage = Message> = Readonly<{ id: string; heading?: string; items: ReadonlyArray<CommandItem<ParentMessage>> }>;

export type ViewInputs<ParentMessage = Message> = Readonly<{
  ariaLabel: string;
  inputLabel: string;
  placeholder: string;
  clearLabel: string;
  query: string;
  groups: ReadonlyArray<CommandGroup<ParentMessage>>;
  emptyState: Html | string;
  /** After the box, before the clear button: a scope chip. */
  suffix?: Html;
  /** A band between the box and the list. */
  hint?: Html;
  /** Dialogs that open over the palette. */
  overlays?: ReadonlyArray<Html | null>;
}>;

export const inputId = (model: Model) => `${model.dialog.id}-input`;

const listId = (model: Model) => `${model.dialog.id}-list`;

const itemElementId = (model: Model, index: number) => `${model.dialog.id}-item-${index}`;

const FocusInput = Command.define('FocusCommandInput', {
  args: { id: Schema.String },
  messages: [Message.CompletedEffect],
  execute: ({ id }) => Effect.sync(() => {
    document.getElementById(id)?.focus();

    return Message.CompletedEffect();
  }),
});

const RevealItem = Command.define('RevealCommandItem', {
  args: { id: Schema.String },
  messages: [Message.CompletedEffect],
  execute: ({ id }) => Effect.sync(() => {
    document.getElementById(id)?.scrollIntoView({ block: 'nearest' });

    return Message.CompletedEffect();
  }),
});

export const GuardInput = Mount.define('CommandCompositionGuard', {
  messages: [Message.CompletedEffect],
  execute: ({ element }) => Effect.sync(() => {
    guardComposition(element);

    return Message.CompletedEffect();
  }),
});

const fromDialog = (model: Model, result: ReturnType<typeof Dialog.update>): Result => ({
  model: { ...model, dialog: result.model },
  commands: Command.mapMessages(result.commands, message => Message.GotDialog({ message })),
});

export const init = (id: string): Model => ({ dialog: Dialog.init({ id, focusSelector: `#${id}-input` }), activeIndex: 0 });

export const open = (model: Model): Result => fromDialog({ ...model, activeIndex: 0 }, Dialog.open(model.dialog));

/** Opens with nothing highlighted, so Enter picks nothing until the user moves or results arrive. */
export const openUnhighlighted = (model: Model): Result => fromDialog({ ...model, activeIndex: -1 }, Dialog.open(model.dialog));

export const highlightAt = (model: Model, index: number): Model => ({ ...model, activeIndex: index });

export const close = (model: Model): Result => {
  const result = Dialog.close(model.dialog);

  return { ...fromDialog(model, result), ...(result.outMessage?._tag === 'Closed' ? { outMessage: { _tag: 'Closed' } as const } : {}) };
};

export const update = (model: Model, message: Message): Result => {
  switch (message._tag) {
    case 'GotDialog': {
      const result = Dialog.update(model.dialog, message.message);

      return { ...fromDialog(model, result), ...(result.outMessage?._tag === 'Closed' ? { outMessage: { _tag: 'Closed' } as const } : {}) };
    }

    case 'ChangedQuery': return { model: { ...model, activeIndex: 0 }, outMessage: { _tag: 'QueryChanged', query: message.query } };
    case 'ClearedQuery': return {
      model: { ...model, activeIndex: 0 },
      commands: [FocusInput({ id: inputId(model) })],
      outMessage: { _tag: 'QueryChanged', query: '' },
    };
    case 'MovedActive': return { model: { ...model, activeIndex: message.index }, commands: [RevealItem({ id: itemElementId(model, message.index) })] };
    case 'PickedItem': return { model, outMessage: { _tag: 'Picked', id: message.id } };
    case 'CompletedEffect': return { model };
  }
};

/** The key's target among `count` items, wrapping at the ends; none for any other key or an empty list. */
export const nextIndex = (key: string, active: number, count: number): Option.Option<number> => {
  if (count === 0) return Option.none();

  if (key === 'ArrowDown') return Option.some(active + 1 >= count ? 0 : active + 1);

  if (key === 'ArrowUp') return Option.some(active - 1 < 0 ? count - 1 : active - 1);

  if (key === 'Home') return Option.some(0);

  if (key === 'End') return Option.some(count - 1);

  return Option.none();
};

const searchIcon = <P>(h: HtmlBuilder<P>): Html =>
  h.svg([h.AriaHidden(true), h.Class('kit-command__icon'), h.ViewBox('0 0 24 24'), h.Fill('none'), h.Stroke('currentColor'), h.StrokeWidth('2'), h.StrokeLinecap('round')], [
    h.path([h.D('m21 21-4.3-4.3')], []), h.circle([h.Cx('11'), h.Cy('11'), h.R('8')], []),
  ]);

const box = <P>(h: HtmlBuilder<P>, model: Model, inputs: ViewInputs<P>, ids: ReadonlyArray<string>, active: number, toParent: (message: Message) => P): Html =>
  h.div([h.Class('kit-command__box')], [
    searchIcon(h),
    h.input([
      h.Id(inputId(model)), h.Type('text'), h.Role('combobox'), h.AriaExpanded(true), h.AriaControls(listId(model)), h.AriaLabel(inputs.inputLabel),
      ...(ids.length > 0 && active >= 0 ? [h.AriaActiveDescendant(itemElementId(model, active))] : []),
      h.Autocomplete('off'), h.Placeholder(inputs.placeholder), h.Value(inputs.query), h.Class('kit-command__input'), h.OnMount(Mount.mapMessage(GuardInput(), toParent)),
      h.OnInput(query => toParent(Message.ChangedQuery({ query }))),
      h.OnKeyDownPreventDefault(key => {
        if (key === 'Enter') return active >= 0 && ids.length > 0 ? Option.some(toParent(Message.PickedItem({ id: ids[active]! }))) : Option.none();

        if (key === 'Escape' && inputs.query !== '') return Option.some(toParent(Message.ClearedQuery()));

        return Option.map(nextIndex(key, active, ids.length), index => toParent(Message.MovedActive({ index })));
      }),
    ]),
    ...(inputs.suffix ? [inputs.suffix] : []),
    ...(inputs.query === '' ? [] : [h.button([h.Type('button'), h.AriaLabel(inputs.clearLabel), h.Class('kit-command__clear'), h.OnClick(toParent(Message.ClearedQuery()))], [
      h.svg([h.AriaHidden(true), h.ViewBox('0 0 24 24'), h.Fill('none'), h.Stroke('currentColor'), h.StrokeWidth('2'), h.StrokeLinecap('round')], [h.path([h.D('M18 6 6 18')], []), h.path([h.D('m6 6 12 12')], [])]),
    ])]),
  ]);

/** A command palette: a search box over a list of grouped items, in a dialog. Focus stays in the box; the caller owns the query and the filtering. */
export const render = <P>(h: HtmlBuilder<P>, model: Model, inputs: ViewInputs<P>, toParent: (message: Message) => P): Html | null => {
  const groups = inputs.groups.filter(group => group.items.length > 0);
  const ids = groups.flatMap(group => group.items.filter(item => !item.isDisabled).map(item => item.id));
  const active = model.activeIndex < 0 ? -1 : Math.min(model.activeIndex, Math.max(ids.length - 1, 0));
  let index = -1;

  const row = (entry: CommandItem<P>): Html => {
    if (entry.isDisabled) return h.div([h.Key(entry.id), h.Role('option'), h.AriaDisabled(true), h.Class('kit-command__item kit-command__item--disabled')], [entry.content ?? entry.label]);
    index += 1;
    const position = index;

    return h.div([
      h.Key(entry.id), h.Id(itemElementId(model, position)), h.Role('option'), h.AriaSelected(position === active),
      h.Class(`kit-command__item ${position === active ? 'kit-command__item--active' : ''}`),
      h.OnMouseMove(toParent(Message.MovedActive({ index: position }))), h.OnClick(toParent(Message.PickedItem({ id: entry.id }))),
    ], [
      ...(entry.icon === undefined ? [] : [entry.icon]),
      entry.content ?? h.span([h.Class('truncate')], [entry.label]),
      ...(entry.detail === undefined ? [] : [h.span([h.Class('kit-command__detail')], [entry.detail])]),
      ...(entry.action === undefined ? [] : [h.button([
        h.Type('button'), h.AriaLabel(entry.action.label), h.Title(entry.action.label), h.Class('kit-command__clear'),
        h.OnClick(entry.action.onClick, { propagation: 'Stop' }),
      ], [entry.action.icon])]),
    ]);
  };

  return h.submodel({
    slotId: model.dialog.id,
    model: model.dialog,
    view: Dialog.view,
    toParentMessage: message => toParent(Message.GotDialog({ message })),
    viewInputs: {
      toView: ({ dialog, backdrop, panel, title, isVisible }) => h.dialog([...dialog, h.Class('kit-modal')], isVisible ? [
        h.div([...backdrop, h.Class('kit-command__backdrop')], []),
        h.div([h.Class('kit-command__container')], [
          h.div([...panel, h.Class('kit-command')], [
            h.h2([...title, h.Class('sr-only')], [inputs.ariaLabel]),
            box(h, model, inputs, ids, active, toParent),
            ...(inputs.hint ? [inputs.hint] : []),
            h.div([h.Id(listId(model)), h.Role('listbox'), h.AriaLabel(inputs.ariaLabel), h.Class('kit-command__list')], groups.length === 0
              ? [h.div([h.Class('kit-command__empty')], [inputs.emptyState])]
              : groups.map(group => h.div([
                h.Key(group.id), h.Role('group'), h.Class('kit-command__group'),
                ...(group.heading === undefined ? [] : [h.AriaLabel(group.heading)]),
              ], [
                ...(group.heading === undefined ? [] : [h.div([h.AriaHidden(true), h.Class('kit-command__heading')], [group.heading])]),
                ...group.items.map(row),
              ]))),
          ]),
        ]),
        ...(inputs.overlays ?? []),
      ] : []),
    },
  });
};

export const view = defineView<Model, Message, ViewInputs>((model, inputs, h: HtmlBuilder<Message>) => render(h, model, inputs, message => message));
