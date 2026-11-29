// Scene tests for the command palette contract (KC-*, docs/foldkit/kit-failures.md): what the rendered tree and the
// update promise. Focus, key walks, scrolling, paint order, IME and the 390px layout are in acceptance/command.mjs.
import * as Dialog from '@foldkit/ui/dialog';
import { describe, test } from 'vitest';
import { all, click, Command, expect, expectAll, expectIgnored, given, keydown, Mount, role, scene, selector, type, within } from 'foldkit/scene';
import { GuardInput, Message as PaletteMessage } from './command';
import { init, update, view } from './harness';

const kit = { update, view };

const readout = (name: string) => selector(`output[data-readout="${name}"]`);

const FOCUS = '#kit-palette-input';

const dialogId = 'kit-palette';

// The palette's panel scopes the queries: the page has other comboboxes (the selects) and a closed modal dialog.
const palette = selector('.kit-command');

const box = within(palette, role('combobox'));

const option = (name: string) => within(palette, role('option', { name: new RegExp(`^${name}`) }));

const selectedOptions = () => expectAll(all.selector('[role="option"][aria-selected="true"]'));

const openPalette = () => [
  click(role('button', { name: 'Open palette' })),
  Command.expectExact(Dialog.ShowDialog({ id: dialogId, focusSelector: FOCUS })),
  Command.resolveAllExact([Dialog.ShowDialog({ id: dialogId, focusSelector: FOCUS }), Dialog.Message.SucceededShowDialog()]),
  Mount.resolveAll(
    [Dialog.AcquireResources({ id: dialogId, focusSelector: FOCUS }), Dialog.Message.SucceededAcquireResources()],
    [GuardInput(), PaletteMessage.CompletedEffect()]),
  Command.expectNone(),
];

describe('roles and state', () => {
  test('KC-01 the palette has the role dialog with the given name', () => {
    scene(kit, given(init()), ...openPalette(),
      expect(role('dialog', { name: 'Quick switcher' })).toExist());
  });

  test('KC-01 the box is an expanded combobox with an accessible name', () => {
    scene(kit, given(init()), ...openPalette(),
      expect(box).toHaveAttr('aria-expanded', 'true'),
      expect(box).toHaveAccessibleName('Search pages'));
  });

  test('KC-04 only the active item has aria-selected=true, the first at open', () => {
    scene(kit, given(init()), ...openPalette(),
      selectedOptions().toHaveCount(1),
      expect(option('Work plan')).toHaveAttr('aria-selected', 'true'),
      expect(option('Release notes')).toHaveAttr('aria-selected', 'false'));
  });

  test('KC-04 with no items the box has no aria-activedescendant and no option is selected', () => {
    scene(kit, given(init()), ...openPalette(),
      expect(box).toHaveAttr('aria-activedescendant'),
      type(box, 'zzz'),
      expect(box).not.toHaveAttr('aria-activedescendant'),
      expectAll(all.selector('.kit-command [role="option"]')).toHaveCount(0));
  });

  test('KC-10 the empty state shows only while there are no items, and the list keeps its role', () => {
    scene(kit, given(init()), ...openPalette(),
      expect(within(palette, selector('.kit-command__empty'))).not.toExist(),
      type(box, 'zzz'),
      expect(within(palette, selector('.kit-command__empty'))).toHaveText('No pages'),
      expect(within(palette, role('listbox'))).toExist(),
      type(box, 'work'),
      expect(within(palette, selector('.kit-command__empty'))).not.toExist(),
      expect(within(palette, role('listbox'))).toExist());
  });

  test('KC-11 a group is a group named by its heading, and an empty group renders nothing', () => {
    scene(kit, given(init()), ...openPalette(),
      expect(within(palette, role('group', { name: 'Recent' }))).toExist(),
      expect(within(palette, role('group', { name: 'Pages' }))).toExist(),
      expectAll(all.role('group')).toHaveCount(2),
      expect(within(palette, role('group', { name: 'Archive' }))).not.toExist());
  });
});

describe('picking', () => {
  test('KC-05 Enter sends the active item once and closes nothing by itself', () => {
    scene(kit, given(init()), ...openPalette(),
      keydown(box, 'Enter'),
      expect(readout('picked')).toHaveText('p1'),
      expect(palette).toExist(), Command.expectNone());
  });

  test('KC-05 Enter with no items sends nothing', () => {
    scene(kit, given(init()), ...openPalette(),
      type(box, 'zzz'), keydown(box, 'Enter'), expectIgnored(),
      expect(readout('picked')).toHaveText(''), Command.expectNone());
  });

  test('KC-06 a click on an item sends that item once', () => {
    scene(kit, given(init()), ...openPalette(),
      click(option('Onboarding guide')),
      expect(readout('picked')).toHaveText('p3'), expect(palette).toExist(), Command.expectNone());
  });
});

describe('query', () => {
  // The case that moves the active index first (so "first item active" is not the default) is in acceptance/command.mjs.
  test('KC-07 changing the query sends it, and the first item of the new list is active', () => {
    scene(kit, given(init()), ...openPalette(),
      type(box, 'in'),
      expect(readout('query')).toHaveText('in'),
      expect(option('Onboarding guide')).toHaveAttr('aria-selected', 'true'),
      selectedOptions().toHaveCount(1));
  });
});

describe('clear button', () => {
  test('KC-08 the clear button shows only while the box has text', () => {
    scene(kit, given(init()), ...openPalette(),
      expect(within(palette, role('button', { name: 'Clear' }))).not.toExist(),
      type(box, 'work'),
      expect(within(palette, role('button', { name: 'Clear' }))).toExist());
  });
});
