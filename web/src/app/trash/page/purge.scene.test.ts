// KP-04..KP-09: the typed-name confirmation of a permanent delete (docs/foldkit/kit-failures.md). The typed field's
// accessible name and Enter-to-confirm over the network run in the browser: web/src/app/fk/kit/acceptance/trash-purge.mjs.
import { beforeAll, describe, expect as vitestExpect, test } from 'vitest';
import i18next from 'i18next';
import { click, Command, expect, given, inside, keydown, role, scene, text, type, within } from 'foldkit/scene';
import { Command as StoryCommand, given as storyGiven, message, model as storyModel, story } from 'foldkit/story';
import * as Dialog from '@foldkit/ui/dialog';
import { ErrorToast, PurgeItem } from './command';
import { Message } from './message';
import type { Model } from './model';
import { update } from './update';
import { closePurgeConfirmation, dialogId, folder, makeTrashListFixture, plan, readyTrashModel, restricted, showConfirmation, showPurgeConfirmation, purgeConfirmationEnded, trashScene } from './acceptance.steps';

beforeAll(async () => { await i18next.changeLanguage('en'); });

// The field is the only textbox in the dialog. Its label text includes the hint, so the scene's exact label match cannot find it.
const field = within(role('dialog', { name: 'Delete forever?' }), role('textbox'));

const deleteForever = role('button', { name: /^\s*Delete forever\s*$/ });

const openFor = (row: RegExp) => [inside(role('row', { name: row }), click(deleteForever)), ...showPurgeConfirmation()];

const closeIt = () => [inside(role('dialog', { name: 'Delete forever?' }), click(role('button', { name: 'Cancel' }))), ...closePurgeConfirmation()];

describe('KP-04 Delete forever stays disabled until the typed text equals the shown name exactly', () => {
  test.each([
    ['empty', ''], ['a prefix', 'Work pla'], ['another case', 'work plan'], ['a trailing space', 'Work plan '], ['a leading space', ' Work plan'], ['a longer text', 'Work plan 2'],
  ])('KP-04 %s keeps it disabled', (_name, typed) => {
    scene(trashScene, given(readyTrashModel()), ...openFor(/Work plan/),
      inside(role('dialog', { name: 'Delete forever?' }),
        ...(typed === '' ? [] : [type(field, typed)]),
        expect(deleteForever).toBeDisabled()));
  });

  test('KP-04 the exact name enables it, and a later edit disables it again', () => {
    scene(trashScene, given(readyTrashModel()), ...openFor(/Work plan/),
      inside(role('dialog', { name: 'Delete forever?' }),
        type(field, 'Work plan'), expect(deleteForever).toBeEnabled(),
        type(field, 'Work plan!'), expect(deleteForever).toBeDisabled()));
  });

  test('KP-04 a restricted item asks for the restricted label and never shows its source title', () => {
    const list = makeTrashListFixture({ items: [restricted], total: 1 });
    scene(trashScene, given(readyTrashModel({ list: { _tag: 'Ready', data: list, refreshing: false, failed: false } })), ...openFor(/Restricted page/),
      inside(role('dialog', { name: 'Delete forever?' }),
        expect(text('Hidden source title')).not.toExist(),
        type(field, 'Hidden source title'), expect(deleteForever).toBeDisabled(),
        type(field, 'Restricted page'), expect(deleteForever).toBeEnabled()),
      expect(text('Hidden source title')).not.toExist());
  });
});

describe('KP-05/KP-06 a mismatching Confirm sends no purge', () => {
  const opened = (typedName: string, extra: Partial<Model> = {}): Model =>
    readyTrashModel({ confirmation: { _tag: 'Purge', item: plan }, purgeName: 'Work plan', typedName, ...extra });

  test.each([['empty', ''], ['a wrong text', 'Work plam']])('KP-05 a stale Confirm with %s text sends no purge', (_name, typed) => {
    story(update, storyGiven(opened(typed)), message(Message.Confirm()),
      storyModel((result: Model) => { vitestExpect(result.purgePending).toBe(false); }), StoryCommand.expectNone());
  });

  test('KP-05 Enter in the field with a wrong text sends no purge', () => {
    scene(trashScene, given(readyTrashModel()), ...openFor(/Work plan/),
      type(field, 'Work'), keydown(field, 'Enter'), Command.expectNone(),
      inside(role('dialog', { name: 'Delete forever?' }), expect(deleteForever).toBeDisabled()));
  });

  test('KP-06 Enter with the matching text starts one purge', () => {
    scene(trashScene, given(readyTrashModel()), ...openFor(/Work plan/),
      type(field, 'Work plan'), keydown(field, 'Enter'),
      Command.expectExact(PurgeItem({ id: plan.id, locale: 'en' })),
      expect(role('button', { name: 'Please wait…' })).toBeDisabled(),
      Command.resolveAllExact(
        [PurgeItem({ id: plan.id, locale: 'en' }), Message.FailedPurge({ text: 'Failed to delete.', denied: false })],
        [Dialog.CloseDialog({ id: dialogId }), Dialog.Message.CompletedCloseDialog()],
        [ErrorToast({ text: 'Failed to delete.' }), Message.ToastSent()]),
      ...purgeConfirmationEnded(), Command.expectNone());
  });

  test('KP-06 Confirm while a purge is running starts no second purge', () => {
    story(update, storyGiven(opened('Work plan', { purgePending: true })), message(Message.Confirm()),
      storyModel((result: Model) => { vitestExpect(result.purgePending).toBe(true); }), StoryCommand.expectNone());
  });
});

describe('KP-07 a typed name belongs to one dialog opening', () => {
  test('KP-07 opening the dialog for another item starts with an empty field that does not confirm it', () => {
    scene(trashScene, given(readyTrashModel()), ...openFor(/Work plan/),
      inside(role('dialog', { name: 'Delete forever?' }), type(field, 'Work plan'), expect(deleteForever).toBeEnabled()),
      ...closeIt(),
      ...openFor(/Documentation/),
      inside(role('dialog', { name: 'Delete forever?' }), expect(field).toHaveValue(''), expect(deleteForever).toBeDisabled(),
        type(field, 'Work plan'), expect(deleteForever).toBeDisabled(),
        type(field, 'Documentation'), expect(deleteForever).toBeEnabled()));
  });

  test('KP-07 reopening the same item starts empty again', () => {
    scene(trashScene, given(readyTrashModel()), ...openFor(/Work plan/),
      inside(role('dialog', { name: 'Delete forever?' }), type(field, 'Work plan')), ...closeIt(),
      ...openFor(/Work plan/),
      inside(role('dialog', { name: 'Delete forever?' }), expect(field).toHaveValue(''), expect(deleteForever).toBeDisabled()));
  });

  test('KP-07 a name typed for one item never confirms another, also without a close in between', () => {
    story(update, storyGiven(readyTrashModel({ confirmation: { _tag: 'Purge', item: plan }, purgeName: 'Work plan', typedName: 'Work plan' })),
      message(Message.OpenPurge({ item: folder, name: 'Documentation' })),
      StoryCommand.resolve(Dialog.ShowDialog({ id: dialogId, focusSelector: '[data-foldkit-dialog-initial-focus]' }), Dialog.Message.SucceededShowDialog()),
      message(Message.Confirm()),
      storyModel((result: Model) => { vitestExpect([result.typedName, result.purgePending]).toEqual(['', false]); }),
      StoryCommand.expectNone(),
    );
  });
});

describe('KP-08 the field has an accessible description that follows the match', () => {
  test('KP-08 the description changes when the name matches and changes back when it stops matching', () => {
    scene(trashScene, given(readyTrashModel()), ...openFor(/Work plan/),
      inside(role('dialog', { name: 'Delete forever?' }),
        expect(field).toHaveAccessibleDescription('Delete forever turns on when the name matches.'),
        type(field, 'Work plan'), expect(field).toHaveAccessibleDescription('Name matches. Delete forever is on.'),
        type(field, 'Work plan x'), expect(field).toHaveAccessibleDescription('Delete forever turns on when the name matches.')));
  });
});

describe('KP-09 Empty trash keeps its plain confirmation', () => {
  test('KP-09 no typed field, and the confirm button is enabled at once', () => {
    scene(trashScene, given(readyTrashModel()), click(role('button', { name: /^\s*Empty trash\s*$/ })), ...showConfirmation(),
      inside(role('dialog', { name: 'Empty the trash?' }),
        expect(field).not.toExist(), expect(role('textbox')).not.toExist(),
        expect(role('button', { name: /^\s*Empty trash\s*$/ })).toBeEnabled()));
  });

  test('KP-09 a purge dialog opened and closed before it leaves no typed field behind', () => {
    scene(trashScene, given(readyTrashModel()), ...openFor(/Work plan/),
      inside(role('dialog', { name: 'Delete forever?' }), type(field, 'Work plan')), ...closeIt(),
      click(role('button', { name: /^\s*Empty trash\s*$/ })), ...showConfirmation(),
      inside(role('dialog', { name: 'Empty the trash?' }), expect(field).not.toExist(), expect(role('button', { name: /^\s*Empty trash\s*$/ })).toBeEnabled()));
  });
});
