// Scene tests for the kit contract in docs/foldkit/kit-failures.md. Items that need real focus, paint order, scrolling
// or a native control (KB-01 Tab order, KB-02, KB-03 stale click, KB-04, KB-06, KS-02, KS-04, KS-05 hit test, KM-03..05,
// KM-07, KM-08, KN-*, KT-05 click) are owned by acceptance/kit.playwright.mjs. jsdom has no native dialog API.
import * as Dialog from '@foldkit/ui/dialog';
import { describe, test } from 'vitest';
import { all, change, click, Command, expect, expectAll, given, inside, keydown, Mount, role, scene, selector, text, within } from 'foldkit/scene';
import * as FoldkitTabs from '@foldkit/ui/tabs';
import { init, type Model, MODAL_BODY, MODAL_TITLE, update, view } from './harness';

const kit = { update, view };

const readout = (name: string) => selector(`output[data-readout="${name}"]`);

// The scene has no label-wraps-control name resolution: name checks of the selects are in the browser script.
const space = within(text('Space'), role('combobox'));

const lockedSpace = within(text('Locked space'), role('combobox'));

const FOCUS = '[data-foldkit-dialog-initial-focus]';

const dialogId = 'kit-dialog';

describe('button', () => {
  test('KB-01 a disabled button has the native disabled attribute', () => {
    scene(kit, given(init()),
      expect(role('button', { name: 'Disabled' })).toBeDisabled(),
      expect(role('button', { name: 'Skip' })).toBeEnabled());
  });

  test('KB-03 a click on an enabled button sends its message once', () => {
    scene(kit, given(init()),
      click(role('button', { name: 'Gated' })),
      expect(readout('clicks')).toHaveText('1'), expect(readout('staleClicks')).toHaveText('0'));
  });

  test.each([
    ['primary', 'button--primary', ['kit-button', 'kit-button--primary']],
    ['secondary', 'button--secondary', ['kit-button', 'kit-button--secondary']],
    ['danger', 'button--danger', ['kit-button', 'kit-button--danger']],
    ['ghost', 'button--ghost', ['kit-button']],
  ] as const)('KB-05 the %s variant has its HeroUI class and its kit class', (_variant, heroui, kitClasses) => {
    const name = { primary: 'Save', secondary: 'Cancel', danger: 'Delete', ghost: 'Skip' }[_variant];
    const target = role('button', { name });
    scene(kit, given(init()),
      expect(target).toHaveClass('button'), expect(target).toHaveClass(heroui),
      ...kitClasses.map(c => expect(target).toHaveClass(c)),
      ...(['primary', 'secondary', 'danger'] as const).filter(v => v !== _variant).map(v => expect(target).not.toHaveClass(`kit-button--${v}`)));
  });

  test('KB-05 the ghost variant carries no kit variant class', () => {
    scene(kit, given(init()),
      expect(role('button', { name: 'Skip' })).not.toHaveClass('kit-button--primary'),
      expect(role('button', { name: 'Skip' })).not.toHaveClass('kit-button--secondary'),
      expect(role('button', { name: 'Skip' })).not.toHaveClass('kit-button--danger'));
  });

  test('KB-07 attributes from attributes reach the button', () => {
    scene(kit, given(init()),
      expect(role('button', { name: 'Custom label' })).toHaveAttr('data-extra', 'yes'));
  });
});

describe('select', () => {
  test('KS-01 the select has the role combobox under its label text', () => {
    scene(kit, given(init()), expect(space).toExist(), expect(lockedSpace).toExist());
  });

  test('KS-03 a change sends onChange once, with the option value', () => {
    scene(kit, given(init()),
      change(space, 'wiki'),
      expect(readout('space')).toHaveText('wiki'), expect(readout('spaceChanges')).toHaveText('1'));
  });

  test('KS-04 a disabled select has the native disabled attribute', () => {
    scene(kit, given(init()), expect(lockedSpace).toBeDisabled(), expect(space).toBeEnabled());
  });

  test('KS-05 the chevron is hidden from assistive technology', () => {
    scene(kit, given(init()),
      expect(selector('.kit-select__indicator')).toHaveAttr('aria-hidden', 'true'));
  });

  test('KS-06 an option with the empty value can be selected', () => {
    scene(kit, given(init()),
      expect(readout('space')).toHaveText('eng'),
      change(space, ''),
      expect(readout('space')).toHaveText(''), expect(readout('spaceChanges')).toHaveText('1'));
  });
});

const openDialog = () => [
  click(role('button', { name: 'Open modal' })),
  Command.expectExact(Dialog.ShowDialog({ id: dialogId, focusSelector: FOCUS })),
  Command.resolveAllExact([Dialog.ShowDialog({ id: dialogId, focusSelector: FOCUS }), Dialog.Message.SucceededShowDialog()]),
  Mount.resolveAll([Dialog.AcquireResources({ id: dialogId, focusSelector: FOCUS }), Dialog.Message.SucceededAcquireResources()]),
  Command.expectNone(),
];

const closed = () => [
  Command.resolveAllExact([Dialog.CloseDialog({ id: dialogId }), Dialog.Message.CompletedCloseDialog()]),
  Mount.expectEnded(Dialog.AcquireResources({ id: dialogId, focusSelector: FOCUS })),
  Command.expectNone(),
];

describe('modal', () => {
  test('KM-01 the dialog has the role dialog, named by its title and described by its description', () => {
    scene(kit, given(init()), ...openDialog(),
      expect(role('dialog', { name: MODAL_TITLE })).toExist(),
      expect(role('dialog', { name: MODAL_TITLE })).toHaveAccessibleDescription(MODAL_BODY));
  });

  test('KM-02 nothing of the panel renders while the dialog is closed', () => {
    scene(kit, given(init()),
      expect(text(MODAL_TITLE)).not.toExist(), expect(text(MODAL_BODY)).not.toExist(),
      expect(role('button', { name: 'Close' })).not.toExist(), expect(role('button', { name: 'Delete forever' })).not.toExist());
  });

  test('KM-02 nothing of the panel renders while isOpen is false, although the dialog is open', () => {
    scene(kit, given(init()), ...openDialog(),
      expect(text(MODAL_TITLE)).toExist(),
      click(role('button', { name: 'Forbid modal' })),
      expect(text(MODAL_TITLE)).not.toExist(), expect(text(MODAL_BODY)).not.toExist(),
      expect(role('button', { name: 'Close' })).not.toExist(), expect(role('button', { name: 'Delete forever' })).not.toExist());
  });

  test.each([['the close button', 'Close'], ['a footer button with the close attributes', 'Cancel']] as const)('KM-06 %s closes the dialog', (_name, buttonName) => {
    scene(kit, given(init()), ...openDialog(),
      inside(role('dialog', { name: MODAL_TITLE }), click(role('button', { name: buttonName }))),
      ...closed(),
      expect(text(MODAL_TITLE)).not.toExist(), expect(text(MODAL_BODY)).not.toExist());
  });

  test('KM-06 a footer button without the close attributes does not close the dialog', () => {
    scene(kit, given(init()), ...openDialog(),
      inside(role('dialog', { name: MODAL_TITLE }), click(role('button', { name: 'Delete forever' }))),
      expect(readout('footerClicks')).toHaveText('1'), expect(text(MODAL_TITLE)).toExist(), Command.expectNone());
  });
});

describe('menu', () => {
  test('KN-01 the trigger is named by the trigger label although its content is an icon', () => {
    scene(kit, given(init()),
      expect(role('button', { name: 'More' })).toHaveAccessibleName('More'));
  });
});

const strip = role('tablist', { name: 'Sections' });

const disabledStrip = role('tablist', { name: 'Sections with a disabled tab' });

const tab = (name: string | RegExp) => role('tab', { name });

const first = (name: string | RegExp) => within(strip, tab(name));

const focusAndSelect = (index: number, value: string) => [
  Command.resolveAllExact([FoldkitTabs.FocusTab({ id: 'kit-tabs', index }), FoldkitTabs.Message.CompletedFocusTab()]),
  expect(readout('tab')).toHaveText(value),
];

describe('tabs', () => {
  test('KT-01 the list is a tablist named by ariaLabel and each tab has the role tab', () => {
    scene(kit, given(init()),
      expect(role('tablist', { name: 'Sections' })).toExist(),
      expectAll(all.role('tab')).toHaveCount(6),
      inside(role('tablist', { name: 'Sections' }), expectAll(all.role('tab')).toHaveCount(3)));
  });

  test('KT-02 only the selected tab is selected and holds the indicator', () => {
    scene(kit, given(init()),
      inside(role('tablist', { name: 'Sections' }),
        expect(tab(/^People/)).toHaveAttr('aria-selected', 'true'), expect(tab(/^People/)).toHaveAttr('data-selected', 'true'),
        expect(tab(/^Matrix/)).toHaveAttr('aria-selected', 'false'), expect(tab(/^Matrix/)).not.toHaveAttr('data-selected'),
        expect(tab(/^Spaces/)).toHaveAttr('aria-selected', 'false'), expect(tab(/^Spaces/)).not.toHaveAttr('data-selected'),
        expectAll(all.selector('.tabs__indicator')).toHaveCount(1),
        inside(tab(/^People/), expect(selector('.tabs__indicator')).toExist()),
        inside(tab(/^Matrix/), expect(selector('.tabs__indicator')).not.toExist())));
  });

  test('KT-03 ArrowRight moves focus and selection to the next tab', () => {
    scene(kit, given(init()),
      keydown(first(/^People/), 'ArrowRight'), ...focusAndSelect(1, 'matrix'),
      expect(first(/^Matrix/)).toHaveAttr('aria-selected', 'true'));
  });

  test('KT-03 ArrowRight on the last tab wraps to the first', () => {
    const model: Model = { ...init(), tab: 'spaces' };
    scene(kit, given(model), keydown(first(/^Spaces/), 'ArrowRight'), ...focusAndSelect(0, 'people'));
  });

  test('KT-03 ArrowLeft moves back, and on the first tab wraps to the last', () => {
    const model: Model = { ...init(), tab: 'matrix' };
    scene(kit, given(model), keydown(first(/^Matrix/), 'ArrowLeft'), ...focusAndSelect(0, 'people'),
      keydown(first(/^People/), 'ArrowLeft'), ...focusAndSelect(2, 'spaces'));
  });

  test('KT-05 a disabled tab has data-disabled and the arrow keys skip it', () => {
    scene(kit, given(init()),
      inside(role('tablist', { name: 'Sections with a disabled tab' }), expect(tab(/^Matrix/)).toHaveAttr('data-disabled', 'true'),
        expect(tab(/^People/)).not.toHaveAttr('data-disabled'),
        expect(tab(/^Spaces/)).not.toHaveAttr('data-disabled')),
      keydown(within(disabledStrip, tab(/^People/)), 'ArrowRight'),
      Command.resolveAllExact([FoldkitTabs.FocusTab({ id: 'kit-disabled-tabs', index: 2 }), FoldkitTabs.Message.CompletedFocusTab()]),
      expect(readout('disabledTab')).toHaveText('spaces'));
  });

  test('KT-06 a count follows the label, is part of the name, 0 renders and undefined renders nothing', () => {
    scene(kit, given(init()),
      inside(role('tablist', { name: 'Sections' }),
        expect(tab(/^People\s*0$/)).toExist(), expect(tab(/^Matrix\s*12$/)).toExist(),
        expect(tab('Spaces')).toExist(),
        inside(tab('Spaces'), expect(selector('span.text-muted')).not.toExist()),
        inside(tab(/^People/), expect(selector('span.text-muted')).toHaveText('0'))));
  });

  test('KT-07 the selected tab follows the parent value, not only the last click', () => {
    scene(kit, given(init()),
      click(role('button', { name: 'Model tab matrix' })),
      inside(role('tablist', { name: 'Sections' }),
        expect(tab(/^Matrix/)).toHaveAttr('aria-selected', 'true'), expect(tab(/^Matrix/)).toHaveAttr('data-selected', 'true'),
        expect(tab(/^People/)).toHaveAttr('aria-selected', 'false'), expect(tab(/^People/)).not.toHaveAttr('data-selected'),
        inside(tab(/^Matrix/), expect(selector('.tabs__indicator')).toExist())));
  });
});

