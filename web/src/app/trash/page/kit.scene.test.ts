// KP-01: the kit contract (docs/foldkit/kit-failures.md) holds on the Trash page where it uses a kit component.
// Browser-only items (focus trap, Escape, backdrop, paint order, scroll lock) run on kit-proof-trash.html in
// web/src/app/fk/kit/acceptance/kit.playwright.mjs. The Trash page has no tabs or menu.
import { beforeAll, describe, test } from 'vitest';
import i18next from 'i18next';
import { change, click, Command, expect, given, inside, role, scene, selector, text } from 'foldkit/scene';
import { LoadList } from './command';
import { closePurgeConfirmation, filters, kindFilter, makeTrashListFixture, readyTrashModel, resolveTrashList, showPurgeConfirmation, trashScene } from './acceptance.steps';

beforeAll(async () => { await i18next.changeLanguage('en'); });

const deleteForever = role('button', { name: /^\s*Delete forever\s*$/ });

describe('buttons on the Trash page', () => {
  test('KP-01 KB-05 Restore is secondary, Empty trash is danger, Delete forever is danger', () => {
    scene(trashScene, given(readyTrashModel()),
      inside(role('row', { name: /Work plan/ }),
        expect(role('button', { name: /^\s*Restore\s*$/ })).toHaveClass('button--secondary'),
        expect(role('button', { name: /^\s*Restore\s*$/ })).toHaveClass('kit-button--secondary'),
        expect(deleteForever).toHaveClass('button--danger'), expect(deleteForever).toHaveClass('kit-button--danger')),
      expect(role('button', { name: /^\s*Empty trash\s*$/ })).toHaveClass('button--danger'),
      expect(role('button', { name: /^\s*Empty trash\s*$/ })).toHaveClass('kit-button--danger'));
  });

  test('KP-01 KB-05 the retention Save button is primary', () => {
    scene(trashScene, given(readyTrashModel({ isAdmin: true, retentionDays: 30 })),
      expect(role('button', { name: 'Save' })).toHaveClass('button--primary'),
      expect(role('button', { name: 'Save' })).toHaveClass('kit-button--primary'));
  });

  test('KP-01 KB-01 Empty trash is natively disabled when the trash is empty and enabled otherwise', () => {
    scene(trashScene, given(readyTrashModel({ list: { _tag: 'Ready', data: makeTrashListFixture({ items: [], total: 0 }), refreshing: false, failed: false } })),
      expect(role('button', { name: /^\s*Empty trash\s*$/ })).toBeDisabled());
    scene(trashScene, given(readyTrashModel()), expect(role('button', { name: /^\s*Empty trash\s*$/ })).toBeEnabled());
  });
});

describe('selects on the Trash page', () => {
  test('KP-01 KS-06 the "All types" option (empty value) can be selected again after a type was chosen', () => {
    const chosen = { ...filters, kind: 'folder' };
    scene(trashScene, given(readyTrashModel({ filters: chosen })),
      change(kindFilter, ''), Command.expectExact(LoadList({ filters, generation: 2 })),
      resolveTrashList(makeTrashListFixture(), filters), Command.expectNone());
  });

  test('KP-01 KS-05 each filter select hides its chevron from assistive technology', () => {
    scene(trashScene, given(readyTrashModel()),
      inside(selector('label.kit-field'), expect(selector('.kit-select__indicator')).toHaveAttr('aria-hidden', 'true')));
  });
});

describe('the confirmation dialog on the Trash page', () => {
  test('KP-01 KM-01 the dialog is named by its title and described by its text', () => {
    scene(trashScene, given(readyTrashModel()),
      inside(role('row', { name: /Work plan/ }), click(deleteForever)), ...showPurgeConfirmation(),
      expect(role('dialog', { name: 'Delete forever?' })).toHaveAccessibleDescription('"Work plan" will be deleted permanently, with no way to restore it.'));
  });

  test('KP-01 KM-02 no part of the dialog renders before it is opened', () => {
    scene(trashScene, given(readyTrashModel()),
      expect(text('Delete forever?')).not.toExist(), expect(text('Empty the trash?')).not.toExist(),
      expect(role('button', { name: 'Close' })).not.toExist());
  });

  test('KP-01 KM-06 the close button closes the confirmation and performs no write', () => {
    scene(trashScene, given(readyTrashModel()),
      inside(role('row', { name: /Documentation/ }), click(deleteForever)), ...showPurgeConfirmation(),
      inside(role('dialog', { name: 'Delete forever?' }), click(role('button', { name: 'Close' }))),
      ...closePurgeConfirmation(), expect(role('dialog', { name: 'Delete forever?' })).not.toExist(), expect(text('Documentation')).toExist(), Command.expectNone());
  });
});

