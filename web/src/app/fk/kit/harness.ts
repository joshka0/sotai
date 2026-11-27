// Test harness for the kit acceptance tests (kit.scene.test.ts, acceptance/kit.playwright.mjs). It is a tiny Foldkit
// app that mounts every kit component with the inputs the contract in docs/foldkit/kit-failures.md talks about.
// It holds no product logic: the update only records what the kit sent, so a test can read it back from the view.
import * as Dialog from '@foldkit/ui/dialog';
import * as FoldkitMenu from '@foldkit/ui/menu';
import * as FoldkitTabs from '@foldkit/ui/tabs';
import { Schema } from 'effect';
import { Command } from 'foldkit';
import { type Html, type HtmlBuilder } from 'foldkit/html';
import { defineMessageUnion } from 'foldkit/message';
import { button } from './button';
import * as Palette from './command';
import { menu } from './menu';
import { modal } from './modal';
import { select } from './select';
import { tabs } from './tabs';

export const TAB_VALUES = ['people', 'matrix', 'spaces'] as const;

export type TabValue = typeof TAB_VALUES[number];

export const TAB_LABEL: Record<TabValue, string> = { people: 'People', matrix: 'Matrix', spaces: 'Spaces' };

export const TAB_COUNT: Record<TabValue, number | undefined> = { people: 0, matrix: 12, spaces: undefined };

export const MENU_ITEMS = ['Rename', 'Move', 'Duplicate', 'Delete'] as const;

export type MenuValue = typeof MENU_ITEMS[number];

export const SPACE_OPTIONS = [{ value: '', label: 'All spaces' }, { value: 'eng', label: 'Engineering' }, { value: 'wiki', label: 'Wiki' }];

export const MODAL_TITLE = 'Delete forever?';

export const MODAL_BODY = 'This page cannot be restored.';

// The command palette's items. The caller owns filtering: `paletteGroups` filters by the query and by the list mode.
export type PaletteMode = 'normal' | 'long' | 'short';

const PAGES = [
  { group: 'Recent', id: 'p1', label: 'Work plan', detail: 'eng' },
  { group: 'Recent', id: 'p2', label: 'Release notes', detail: 'eng' },
  { group: 'Pages', id: 'p3', label: 'Onboarding guide', detail: 'wiki' },
  { group: 'Pages', id: 'p4', label: 'Incident review', detail: 'ops' },
];

const LONG_PAGES = Array.from({ length: 60 }, (_, i) => ({ group: 'Long', id: `long-${i + 1}`, label: `Long page ${String(i + 1).padStart(2, '0')}`, detail: 'eng' }));

export const paletteGroups = (query: string, mode: PaletteMode): ReadonlyArray<Palette.CommandGroup> => {
  const pages = mode === 'long' ? LONG_PAGES : mode === 'short' ? PAGES.slice(0, 2) : PAGES;
  const matching = pages.filter(page => page.label.toLowerCase().includes(query.toLowerCase()));
  const groups = [...new Set(pages.map(page => page.group))];

  // 'Archive' never has items: an empty group must render nothing.
  return [...groups, 'Archive'].map(group => ({ id: group, heading: group, items: matching.filter(page => page.group === group).map(({ id, label, detail }) => ({ id, label, detail })) }));
};

const TabsOne = FoldkitTabs.create<TabValue>();

const TabsTwo = FoldkitTabs.create<TabValue>();

const MenuBundle = FoldkitMenu.create<MenuValue>();

export const Message = defineMessageUnion({
  GotDialog: { message: Dialog.Message },
  GotMenu: { message: FoldkitMenu.Message },
  GotTabs: { message: FoldkitTabs.Message },
  GotDisabledTabs: { message: FoldkitTabs.Message },
  ChangedSpace: { value: Schema.String },
  ChangedDisabledSpace: { value: Schema.String },
  SetSpace: { value: Schema.String },
  SetTab: { value: Schema.String },
  OpenModal: {},
  AllowModal: { isAllowed: Schema.Boolean },
  Clicked: {},
  DisabledClicked: {},
  Enable: {},
  Disable: {},
  Submitted: {},
  ModalFooterClicked: {},
  OpenPalette: {},
  GotPalette: { message: Palette.Message },
  SetPaletteMode: { mode: Schema.Literals(['normal', 'long', 'short']) },
});

export type Message = typeof Message.Type;

export const Model = Schema.Struct({
  dialog: Dialog.Model,
  menu: FoldkitMenu.Model,
  tabs: FoldkitTabs.Model,
  disabledTabs: FoldkitTabs.Model,
  tab: Schema.String,
  disabledTab: Schema.String,
  space: Schema.String,
  enabled: Schema.Boolean,
  isModalAllowed: Schema.Boolean,
  clicks: Schema.Number,
  staleClicks: Schema.Number,
  disabledClicks: Schema.Number,
  spaceChanges: Schema.Number,
  disabledSpaceChanges: Schema.Number,
  submits: Schema.Number,
  footerClicks: Schema.Number,
  chosen: Schema.Array(Schema.String),
  palette: Palette.Model,
  query: Schema.String,
  paletteMode: Schema.Literals(['normal', 'long', 'short']),
  picked: Schema.Array(Schema.String),
});

export type Model = typeof Model.Type;

export const init = (): Model => ({
  dialog: Dialog.init({ id: 'kit-dialog' }),
  menu: FoldkitMenu.init({ id: 'kit-menu' }),
  tabs: FoldkitTabs.init({ id: 'kit-tabs' }),
  disabledTabs: FoldkitTabs.init({ id: 'kit-disabled-tabs' }),
  tab: 'people', disabledTab: 'people', space: 'eng', enabled: true, isModalAllowed: true,
  clicks: 0, staleClicks: 0, disabledClicks: 0, spaceChanges: 0, disabledSpaceChanges: 0, submits: 0, footerClicks: 0, chosen: [],
  palette: Palette.init('kit-palette'), query: '', paletteMode: 'normal', picked: [],
});

type Result = Readonly<{ model: Model; commands?: ReadonlyArray<Command.Command<Message>> }>;

export const update = (model: Model, message: Message): Result => {
  switch (message._tag) {
    case 'GotDialog': {
      const result = Dialog.update(model.dialog, message.message);

      return { model: { ...model, dialog: result.model }, commands: Command.mapMessages(result.commands, inner => Message.GotDialog({ message: inner })) };
    }

    case 'OpenModal': {
      const result = Dialog.open(model.dialog);

      return { model: { ...model, dialog: result.model }, commands: Command.mapMessages(result.commands, inner => Message.GotDialog({ message: inner })) };
    }

    case 'GotMenu': {
      const result = MenuBundle.update(model.menu, message.message);
      const chosen = result.outMessage?._tag === 'Selected' ? [...model.chosen, result.outMessage.value] : model.chosen;

      return { model: { ...model, menu: result.model, chosen }, commands: Command.mapMessages(result.commands, inner => Message.GotMenu({ message: inner })) };
    }

    case 'GotTabs': {
      const result = TabsOne.update(model.tabs, message.message);
      const tab = result.outMessage?._tag === 'Selected' ? result.outMessage.value : model.tab;

      return { model: { ...model, tabs: result.model, tab }, commands: Command.mapMessages(result.commands, inner => Message.GotTabs({ message: inner })) };
    }

    case 'GotDisabledTabs': {
      const result = TabsTwo.update(model.disabledTabs, message.message);
      const disabledTab = result.outMessage?._tag === 'Selected' ? result.outMessage.value : model.disabledTab;

      return { model: { ...model, disabledTabs: result.model, disabledTab }, commands: Command.mapMessages(result.commands, inner => Message.GotDisabledTabs({ message: inner })) };
    }

    case 'OpenPalette': {
      const result = Palette.open(model.palette);

      return { model: { ...model, palette: result.model, query: '' }, commands: Command.mapMessages(result.commands ?? [], inner => Message.GotPalette({ message: inner })) };
    }

    case 'GotPalette': {
      const result = Palette.update(model.palette, message.message);
      const commands = Command.mapMessages(result.commands ?? [], inner => Message.GotPalette({ message: inner }));

      // The palette closes nothing by itself: a pick is only recorded.
      if (result.outMessage?._tag === 'QueryChanged') return { model: { ...model, palette: result.model, query: result.outMessage.query }, commands };

      if (result.outMessage?._tag === 'Picked') return { model: { ...model, palette: result.model, picked: [...model.picked, result.outMessage.id] }, commands };

      return { model: { ...model, palette: result.model }, commands };
    }

    case 'SetPaletteMode': return { model: { ...model, paletteMode: message.mode } };
    case 'ChangedSpace': return { model: { ...model, space: message.value, spaceChanges: model.spaceChanges + 1 } };
    case 'ChangedDisabledSpace': return { model: { ...model, disabledSpaceChanges: model.disabledSpaceChanges + 1 } };
    case 'SetSpace': return { model: { ...model, space: message.value } };
    case 'SetTab': return { model: { ...model, tab: message.value } };
    case 'AllowModal': return { model: { ...model, isModalAllowed: message.isAllowed } };
    case 'Enable': return { model: { ...model, enabled: true } };
    case 'Disable': return { model: { ...model, enabled: false } };
    // The update decides what a click does: a click on the gated button counts as stale while the model is disabled.
    case 'Clicked': return { model: model.enabled ? { ...model, clicks: model.clicks + 1 } : { ...model, staleClicks: model.staleClicks + 1 } };
    case 'DisabledClicked': return { model: { ...model, disabledClicks: model.disabledClicks + 1 } };
    case 'Submitted': return { model: { ...model, submits: model.submits + 1 } };
    case 'ModalFooterClicked': return { model: { ...model, footerClicks: model.footerClicks + 1 } };
  }
};

const readout = (h: HtmlBuilder<Message>, name: string, value: string | number): Html =>
  h.p([], [`${name}: `, h.output([h.DataAttribute('readout', name)], [String(value)])]);

// The app never scrolls its window (styles.css sets overflow hidden on html and body); each page scrolls in its own container.
export const view = (model: Model, h: HtmlBuilder<Message>): Html => h.div([h.Class('h-screen overflow-y-auto')], [h.div([h.Class('flex flex-col items-start gap-4 p-4')], [
  h.div([h.Class('flex gap-2')], [
    button(h, { variant: 'primary', attributes: [h.DataAttribute('part', 'primary')] }, ['Save']),
    button(h, { variant: 'secondary', attributes: [h.DataAttribute('part', 'secondary')] }, ['Cancel']),
    button(h, { variant: 'danger', attributes: [h.DataAttribute('part', 'danger')] }, ['Delete']),
    button(h, { variant: 'ghost', attributes: [h.DataAttribute('part', 'ghost')] }, ['Skip']),
    button(h, { isDisabled: true, onClick: Message.DisabledClicked(), attributes: [h.DataAttribute('part', 'disabled')] }, ['Disabled']),
    button(h, { isDisabled: !model.enabled, onClick: Message.Clicked(), attributes: [h.DataAttribute('part', 'gated')] }, ['Gated']),
    button(h, { attributes: [h.AriaLabel('Custom label'), h.DataAttribute('part', 'attributes'), h.DataAttribute('extra', 'yes')] }, ['Attributes']),
  ]),
  h.div([h.Class('flex gap-2')], [
    h.button([h.Type('button'), h.Id('enable'), h.OnClick(Message.Enable())], ['Enable gated']),
    h.button([h.Type('button'), h.Id('disable'), h.OnClick(Message.Disable())], ['Disable gated']),
    h.button([h.Type('button'), h.Id('set-eng'), h.OnClick(Message.SetSpace({ value: 'eng' }))], ['Model space eng']),
    h.button([h.Type('button'), h.Id('set-wiki'), h.OnClick(Message.SetSpace({ value: 'wiki' }))], ['Model space wiki']),
    h.button([h.Type('button'), h.Id('set-matrix'), h.OnClick(Message.SetTab({ value: 'matrix' }))], ['Model tab matrix']),
    h.button([h.Type('button'), h.Id('allow-modal'), h.OnClick(Message.AllowModal({ isAllowed: true }))], ['Allow modal']),
    h.button([h.Type('button'), h.Id('palette-normal'), h.OnClick(Message.SetPaletteMode({ mode: 'normal' }))], ['Palette normal']),
    h.button([h.Type('button'), h.Id('palette-long'), h.OnClick(Message.SetPaletteMode({ mode: 'long' }))], ['Palette long']),
    h.button([h.Type('button'), h.Id('palette-short'), h.OnClick(Message.SetPaletteMode({ mode: 'short' }))], ['Palette short']),
    h.button([h.Type('button'), h.Id('forbid-modal'), h.OnClick(Message.AllowModal({ isAllowed: false }))], ['Forbid modal']),
  ]),
  h.form([h.Id('form'), h.OnSubmit(Message.Submitted())], [button(h, { attributes: [h.DataAttribute('part', 'in-form')] }, ['Inside form'])]),
  select(h, { id: 'kit-space', label: 'Space', value: model.space, options: SPACE_OPTIONS, onChange: value => Message.ChangedSpace({ value }) }),
  select(h, { id: 'kit-space-disabled', label: 'Locked space', value: model.space, options: SPACE_OPTIONS, isDisabled: true, onChange: value => Message.ChangedDisabledSpace({ value }) }),
  tabs(h, {
    bundle: TabsOne, model: model.tabs, toParentMessage: message => Message.GotTabs({ message }),
    tabs: TAB_VALUES, selected: model.tab as TabValue, ariaLabel: 'Sections', tabLabel: value => TAB_LABEL[value], tabCount: value => TAB_COUNT[value],
  }),
  tabs(h, {
    bundle: TabsTwo, model: model.disabledTabs, toParentMessage: message => Message.GotDisabledTabs({ message }),
    tabs: TAB_VALUES, selected: model.disabledTab as TabValue, ariaLabel: 'Sections with a disabled tab', tabLabel: value => TAB_LABEL[value],
    isTabDisabled: (value: TabValue) => value === 'matrix',
  }),
  menu(h, {
    bundle: MenuBundle, model: model.menu, toParentMessage: message => Message.GotMenu({ message }),
    items: MENU_ITEMS, itemLabel: item => item, isDestructive: item => item === 'Delete', triggerLabel: 'More', trigger: h.span([], ['⋯']),
  }),
  button(h, { onClick: Message.OpenModal(), attributes: [h.DataAttribute('part', 'open')] }, ['Open modal']),
  modal(h, {
    model: model.dialog, toParentMessage: message => Message.GotDialog({ message }), isOpen: model.isModalAllowed, title: MODAL_TITLE, description: MODAL_BODY, closeLabel: 'Close',
    footer: closeButton => [h.div([h.Class('flex justify-end gap-2')], [
      button(h, { attributes: [...closeButton, h.DataAttribute('part', 'footer-cancel')] }, ['Cancel']),
      button(h, { variant: 'danger', onClick: Message.ModalFooterClicked(), attributes: [h.DataAttribute('part', 'footer-delete')] }, ['Delete forever']),
    ])],
  }),
  button(h, { onClick: Message.OpenPalette(), attributes: [h.DataAttribute('part', 'palette')] }, ['Open palette']),
  h.submodel({
    slotId: 'kit-palette-host',
    model: model.palette,
    view: Palette.view,
    toParentMessage: (inner: Palette.Message) => Message.GotPalette({ message: inner }),
    viewInputs: {
      ariaLabel: 'Quick switcher', inputLabel: 'Search pages', placeholder: 'Search pages', clearLabel: 'Clear', query: model.query,
      groups: paletteGroups(model.query, model.paletteMode), emptyState: 'No pages',
    },
  }),
  readout(h, 'query', model.query), readout(h, 'picked', model.picked.join(',')),
  readout(h, 'clicks', model.clicks), readout(h, 'staleClicks', model.staleClicks), readout(h, 'disabledClicks', model.disabledClicks),
  readout(h, 'spaceChanges', model.spaceChanges), readout(h, 'disabledSpaceChanges', model.disabledSpaceChanges),
  readout(h, 'space', model.space), readout(h, 'tab', model.tab), readout(h, 'disabledTab', model.disabledTab),
  readout(h, 'submits', model.submits), readout(h, 'footerClicks', model.footerClicks), readout(h, 'chosen', model.chosen.join(',')),
  h.div([h.Id('tall'), h.Style({ height: '2400px', width: '10px' })], []),
])]);
