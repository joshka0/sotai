// Spike page for the Foldkit kit proof: the React kit and the Foldkit kit on one stylesheet. Remove with web/kit-proof.html.
import * as Dialog from '@foldkit/ui/dialog';
import * as FoldkitMenu from '@foldkit/ui/menu';
import * as FoldkitTabs from '@foldkit/ui/tabs';
import { Schema } from 'effect';
import { Command, Runtime } from 'foldkit';
import { type HtmlBuilder } from 'foldkit/html';
import { defineMessageUnion } from 'foldkit/message';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { initI18n } from '../../../../i18n';
import '../../../../styles.css';
import { initTheme } from '../../../../theme';
import { Button } from '../../../ui/Button';
import { CommandGroup, CommandItem, CommandPalette } from '../../../ui/Command';
import { Menu, MenuItem } from '../../../ui/Menu';
import { Modal } from '../../../ui/Modal';
import { Select } from '../../../ui/Select';
import { Tabs } from '../../../ui/Tabs';
import { button } from '../button';
import * as Palette from '../command';
import { menu } from '../menu';
import { modal } from '../modal';
import { select } from '../select';
import { tabs } from '../tabs';

const TAB_VALUES = ['people', 'matrix', 'spaces'] as const;

type TabValue = typeof TAB_VALUES[number];

const TAB_LABEL: Record<TabValue, string> = { people: 'People', matrix: 'Matrix', spaces: 'Spaces' };

const MENU_ITEMS = ['Rename', 'Move', 'Delete'] as const;

type MenuValue = typeof MENU_ITEMS[number];

const OPTIONS = [{ value: 'a', label: 'All spaces' }, { value: 'b', label: 'Engineering' }];

const TITLE = 'Delete forever?';

const BODY = 'This page cannot be restored.';

const PAGES = [
  { group: 'Recent', id: 'p1', label: 'Work plan', detail: 'eng' },
  { group: 'Recent', id: 'p2', label: 'Release notes', detail: 'eng' },
  { group: 'Pages', id: 'p3', label: 'Onboarding guide', detail: 'wiki' },
  { group: 'Pages', id: 'p4', label: 'Incident review', detail: 'ops' },
];

const matching = (query: string) => PAGES.filter(page => page.label.toLowerCase().includes(query.toLowerCase()));

function ReactKit() {
  const [tab, setTab] = useState<string>('people');
  const [open, setOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [query, setQuery] = useState('');

  return (
    <div className="flex flex-col items-start gap-4">
      <div className="flex gap-2">
        <Button variant="primary" data-part="primary">Save</Button>
        <Button data-part="secondary">Cancel</Button>
        <Button variant="danger" data-part="danger">Delete</Button>
        <Button isDisabled data-part="disabled">Disabled</Button>
        <Button size="sm" data-part="small">Small</Button>
      </div>
      <Select data-part="select" aria-label="Space">{OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}</Select>
      <Tabs items={TAB_VALUES.map(key => ({ key, label: TAB_LABEL[key] }))} active={tab} onSelect={setTab} />
      <Menu triggerLabel="More" trigger={<span>⋯</span>}>
        {close => MENU_ITEMS.map(item => <MenuItem key={item} destructive={item === 'Delete'} onSelect={close}>{item}</MenuItem>)}
      </Menu>
      <Button data-part="open" onPress={() => setOpen(true)}>Open modal</Button>
      <Button data-part="palette" onPress={() => setPaletteOpen(true)}>Open palette</Button>
      {paletteOpen && (
        <CommandPalette aria-label="Quick switcher" inputLabel="Search pages" placeholder="Search pages" clearLabel="Clear" query={query} onQueryChange={setQuery} onClose={() => setPaletteOpen(false)} onAction={() => setPaletteOpen(false)} icon={<span aria-hidden>⌕</span>} emptyState={<div className="p-6 text-center text-muted">No pages</div>}>
          {['Recent', 'Pages'].map(group => matching(query).some(page => page.group === group) && (
            <CommandGroup key={group} heading={group}>
              {matching(query).filter(page => page.group === group).map(page => <CommandItem key={page.id} id={page.id} textValue={page.label}>{page.label}</CommandItem>)}
            </CommandGroup>
          ))}
        </CommandPalette>
      )}
      {open && (
        <Modal title={TITLE} onClose={() => setOpen(false)} footer={<div className="flex justify-end gap-2"><Button onPress={() => setOpen(false)}>Cancel</Button><Button variant="danger">Delete forever</Button></div>}>
          <p>{BODY}</p>
        </Modal>
      )}
    </div>
  );
}

const ProofMenu = FoldkitMenu.create<MenuValue>();

const ProofTabs = FoldkitTabs.create<TabValue>();

const Message = defineMessageUnion({
  GotDialog: { message: Dialog.Message },
  GotMenu: { message: FoldkitMenu.Message },
  GotTabs: { message: FoldkitTabs.Message },
  ChangedSpace: { value: Schema.String },
  OpenModal: {},
  OpenPalette: {},
  GotPalette: { message: Palette.Message },
});

type Message = typeof Message.Type;

const Model = Schema.Struct({
  dialog: Dialog.Model,
  menu: FoldkitMenu.Model,
  tabs: FoldkitTabs.Model,
  tab: Schema.String,
  space: Schema.String,
  palette: Palette.Model,
  query: Schema.String,
});

type Model = typeof Model.Type;

type Result = Readonly<{ model: Model; commands?: ReadonlyArray<Command.Command<Message>> }>;

const update = (model: Model, message: Message): Result => {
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
      const result = ProofMenu.update(model.menu, message.message);

      return { model: { ...model, menu: result.model }, commands: Command.mapMessages(result.commands, inner => Message.GotMenu({ message: inner })) };
    }

    case 'GotTabs': {
      const result = ProofTabs.update(model.tabs, message.message);
      const tab = result.outMessage?._tag === 'Selected' ? result.outMessage.value : model.tab;

      return { model: { ...model, tabs: result.model, tab }, commands: Command.mapMessages(result.commands, inner => Message.GotTabs({ message: inner })) };
    }

    case 'OpenPalette': {
      const result = Palette.open(model.palette);

      return { model: { ...model, palette: result.model }, commands: Command.mapMessages(result.commands ?? [], inner => Message.GotPalette({ message: inner })) };
    }

    case 'GotPalette': {
      const result = Palette.update(model.palette, message.message);
      const commands = Command.mapMessages(result.commands ?? [], inner => Message.GotPalette({ message: inner }));

      if (result.outMessage?._tag === 'QueryChanged') return { model: { ...model, palette: result.model, query: result.outMessage.query }, commands };

      if (result.outMessage?._tag === 'Picked') {
        const closed = Palette.close(result.model);

        return { model: { ...model, palette: closed.model }, commands: [...commands, ...Command.mapMessages(closed.commands ?? [], inner => Message.GotPalette({ message: inner }))] };
      }

      return { model: { ...model, palette: result.model }, commands };
    }

    case 'ChangedSpace':
      return { model: { ...model, space: message.value } };
  }
};

const view = (model: Model, h: HtmlBuilder<Message>) => h.div([h.Class('flex flex-col items-start gap-4')], [
  h.div([h.Class('flex gap-2')], [
    button(h, { variant: 'primary', attributes: [h.DataAttribute('part', 'primary')] }, ['Save']),
    button(h, { attributes: [h.DataAttribute('part', 'secondary')] }, ['Cancel']),
    button(h, { variant: 'danger', attributes: [h.DataAttribute('part', 'danger')] }, ['Delete']),
    button(h, { isDisabled: true, attributes: [h.DataAttribute('part', 'disabled')] }, ['Disabled']),
    button(h, { size: 'sm', attributes: [h.DataAttribute('part', 'small')] }, ['Small']),
  ]),
  select(h, { id: 'proof-space', label: 'Space', value: model.space, options: OPTIONS, onChange: value => Message.ChangedSpace({ value }) }),
  tabs(h, {
    bundle: ProofTabs, model: model.tabs, toParentMessage: message => Message.GotTabs({ message }),
    tabs: TAB_VALUES, selected: model.tab as TabValue, ariaLabel: 'Sections', tabLabel: value => TAB_LABEL[value],
  }),
  menu(h, {
    bundle: ProofMenu, model: model.menu, toParentMessage: message => Message.GotMenu({ message }),
    items: MENU_ITEMS, itemLabel: item => item, isDestructive: item => item === 'Delete', triggerLabel: 'More', trigger: h.span([], ['⋯']),
  }),
  button(h, { onClick: Message.OpenModal(), attributes: [h.DataAttribute('part', 'open')] }, ['Open modal']),
  button(h, { onClick: Message.OpenPalette(), attributes: [h.DataAttribute('part', 'palette')] }, ['Open palette']),
  h.submodel({
    slotId: 'proof-palette-host',
    model: model.palette,
    view: Palette.view,
    toParentMessage: (inner: Palette.Message) => Message.GotPalette({ message: inner }),
    viewInputs: {
      ariaLabel: 'Quick switcher', inputLabel: 'Search pages', placeholder: 'Search pages', clearLabel: 'Clear', query: model.query, emptyState: 'No pages',
      groups: ['Recent', 'Pages'].map(group => ({ id: group, heading: group, items: matching(model.query).filter(page => page.group === group).map(page => ({ id: page.id, label: page.label, detail: page.detail })) })),
    },
  }),
  modal(h, {
    model: model.dialog, toParentMessage: message => Message.GotDialog({ message }), isOpen: true, title: TITLE, description: BODY, closeLabel: 'Close',
    footer: closeButton => [h.div([h.Class('flex justify-end gap-2')], [
      button(h, { attributes: closeButton }, ['Cancel']),
      button(h, { variant: 'danger' }, ['Delete forever']),
    ])],
  }),
]);

await initI18n();

initTheme();

createRoot(document.getElementById('react')!).render(<ReactKit />);

Runtime.embed(Runtime.makeElement({
  Model,
  init: () => ({
    model: {
      dialog: Dialog.init({ id: 'proof-dialog' }),
      menu: FoldkitMenu.init({ id: 'proof-menu' }),
      tabs: FoldkitTabs.init({ id: 'proof-tabs' }),
      tab: 'people',
      space: 'a',
      palette: Palette.init('proof-palette'),
      query: '',
    },
  }),
  update,
  view,
  container: document.getElementById('foldkit-mount')!,
}));
