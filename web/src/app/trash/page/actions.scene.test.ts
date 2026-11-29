import { beforeAll, test } from 'vitest';
import i18next from 'i18next';
import * as Dialog from '@foldkit/ui/dialog';
import { click, Command, expect, given, inside, label, role, scene, text, type } from 'foldkit/scene';
import { EmptyTrash, EmptiedToast, ErrorToast, Invalidate, LoadList, PurgeItem, RestoreItem, RestoredToast, RetentionToast, SaveRetention } from './command';
import { Message } from './message';
import { closeConfirmation, closePurgeConfirmation, confirmationEnded, dialogId, filters, folder, makeTrashListFixture, plan, readyTrashModel, restoreResult, showConfirmation, showPurgeConfirmation, purgeConfirmationEnded, trashScene } from './acceptance.steps';

beforeAll(async () => { await i18next.changeLanguage('en'); });

test('TR-13 restore targets the selected item, disables all restore controls and refreshes related data', () => {
  scene(trashScene, given(readyTrashModel()),
    inside(role('row', { name: /Work plan/ }), click(role('button', { name: /^\s*Restore\s*$/ }))),
    inside(role('row', { name: /Documentation/ }), expect(role('button', { name: /^\s*Restore\s*$/ })).toBeDisabled()),
    Command.expectExact(RestoreItem({ item: plan, locale: 'en' })),
    Command.resolveAllExact(
      [RestoreItem({ item: plan, locale: 'en' }), Message.Restored({ item: plan, result: restoreResult })],
      [LoadList({ filters, generation: 2 }), Message.LoadedList({ generation: 2, data: makeTrashListFixture({ items: [folder], total: 1 }) })],
      [Invalidate({ space: 'eng', spaces: true }), Message.Invalidated()],
      [RestoredToast({ item: plan, result: restoreResult, locale: 'en' }), Message.ToastSent()]),
    expect(text('Work plan')).not.toExist(), expect(text('Documentation')).toExist(), Command.expectNone(),
  );
});

test('TR-13 restore failure keeps the item recoverable and reports the localized error', () => {
  scene(trashScene, given(readyTrashModel()),
    inside(role('row', { name: /Work plan/ }), click(role('button', { name: /^\s*Restore\s*$/ }))),
    Command.resolveAllExact(
      [RestoreItem({ item: plan, locale: 'en' }), Message.FailedRestore({ text: "You don't have permission to do that.", denied: true })],
      [ErrorToast({ text: "You don't have permission to do that." }), Message.ToastSent()]),
    inside(role('row', { name: /Work plan/ }), expect(role('button', { name: /^\s*Restore\s*$/ })).toBeEnabled()),
    Command.expectNone(),
  );
});

test('TR-17 permanent delete waits for its item-specific confirmation; cancel performs no write', () => {
  scene(trashScene, given(readyTrashModel()),
    inside(role('row', { name: /Work plan/ }), click(role('button', { name: /^\s*Delete forever\s*$/ }))),
    ...showPurgeConfirmation(),
    inside(role('dialog', { name: 'Delete forever?' }),
      expect(text('"Work plan" will be deleted permanently, with no way to restore it.')).toExist(),
      type(role('textbox'), 'Work plan'),
      expect(role('button', { name: /^\s*Delete forever\s*$/ })).toBeEnabled(),
      expect(role('button', { name: 'Cancel' })).toBeEnabled(), click(role('button', { name: 'Cancel' }))),
    ...closePurgeConfirmation(), expect(role('dialog', { name: 'Delete forever?' })).not.toExist(), expect(text('Work plan')).toExist(), Command.expectNone(),
  );
});

test('TR-18 permanent delete is destructive, busy and keeps a usable cancel control', () => {
  scene(trashScene, given(readyTrashModel()),
    inside(role('row', { name: /Work plan/ }), click(role('button', { name: /^\s*Delete forever\s*$/ }))),
    ...showPurgeConfirmation(),
    inside(role('dialog'), type(role('textbox'), 'Work plan'), expect(role('button', { name: /^\s*Delete forever\s*$/ })).toHaveClass('button--danger'), expect(role('button', { name: /^\s*Delete forever\s*$/ })).toHaveClass('kit-button--danger'), click(role('button', { name: /^\s*Delete forever\s*$/ }))),
    inside(role('dialog'), expect(role('button', { name: 'Please wait…' })).toBeDisabled(), expect(role('button', { name: 'Cancel' })).toBeEnabled()),
    Command.expectExact(PurgeItem({ id: plan.id, locale: 'en' })),
    Command.resolveAllExact(
      [PurgeItem({ id: plan.id, locale: 'en' }), Message.Purged()],
      [LoadList({ filters, generation: 2 }), Message.LoadedList({ generation: 2, data: makeTrashListFixture({ items: [folder], total: 1 }) })],
      [Dialog.CloseDialog({ id: dialogId }), Dialog.Message.CompletedCloseDialog()],
      [Invalidate({ space: null, spaces: false }), Message.Invalidated()]),
    ...purgeConfirmationEnded(), expect(text('Work plan')).not.toExist(), expect(text('Documentation')).toExist(), Command.expectNone(),
  );
});

test('TR-19 permanent delete failure closes confirmation and keeps the row', () => {
  scene(trashScene, given(readyTrashModel()),
    inside(role('row', { name: /Work plan/ }), click(role('button', { name: /^\s*Delete forever\s*$/ }))), ...showPurgeConfirmation(),
    inside(role('dialog'), type(role('textbox'), 'Work plan'), click(role('button', { name: /^\s*Delete forever\s*$/ }))),
    Command.resolveAllExact(
      [PurgeItem({ id: plan.id, locale: 'en' }), Message.FailedPurge({ text: 'Failed to delete.', denied: false })],
      [Dialog.CloseDialog({ id: dialogId }), Dialog.Message.CompletedCloseDialog()],
      [ErrorToast({ text: 'Failed to delete.' }), Message.ToastSent()]),
    ...purgeConfirmationEnded(), expect(role('dialog', { name: 'Delete forever?' })).not.toExist(), expect(text('Work plan')).toExist(), Command.expectNone(),
  );
});

test('TR-17 empty confirms the current space and reports the server removed count', () => {
  const selected = { ...filters, space: 'eng' };
  scene(trashScene, given(readyTrashModel({ filters: selected, search: '?space=eng' })),
    click(role('button', { name: /^\s*Empty trash\s*$/ })), ...showConfirmation(),
    inside(role('dialog', { name: 'Empty the trash?' }),
      expect(text('Every trash item of the "eng" space will be deleted permanently.')).toExist(),
      click(role('button', { name: /^\s*Empty trash\s*$/ }))),
    Command.expectExact(EmptyTrash({ space: 'eng', locale: 'en' })),
    Command.resolveAllExact(
      [EmptyTrash({ space: 'eng', locale: 'en' }), Message.Emptied({ removed: 7 })],
      [LoadList({ filters: selected, generation: 2 }), Message.LoadedList({ generation: 2, data: makeTrashListFixture({ items: [], total: 0 }) })],
      [Dialog.CloseDialog({ id: dialogId }), Dialog.Message.CompletedCloseDialog()],
      [Invalidate({ space: null, spaces: false }), Message.Invalidated()],
      [EmptiedToast({ removed: 7, locale: 'en' }), Message.ToastSent()]),
    confirmationEnded(), expect(role('table')).not.toExist(), Command.expectNone(),
  );
});

test('TR-19 empty failure closes confirmation and reports the error without losing rows', () => {
  scene(trashScene, given(readyTrashModel()),
    click(role('button', { name: /^\s*Empty trash\s*$/ })), ...showConfirmation(),
    inside(role('dialog', { name: 'Empty the trash?' }), click(role('button', { name: /^\s*Empty trash\s*$/ }))),
    Command.resolveAllExact(
      [EmptyTrash({ space: '', locale: 'en' }), Message.FailedEmpty({ text: 'Failed to delete.', denied: false })],
      [Dialog.CloseDialog({ id: dialogId }), Dialog.Message.CompletedCloseDialog()],
      [ErrorToast({ text: 'Failed to delete.' }), Message.ToastSent()]),
    confirmationEnded(), expect(role('dialog', { name: 'Empty the trash?' })).not.toExist(),
    expect(text('Work plan')).toExist(), Command.expectNone(),
  );
});

test('TR-20 a non-admin sees no retention controls', () => {
  scene(trashScene, given(readyTrashModel()), expect(label('Keep deleted items (days)')).not.toExist(), Command.expectNone());
});

test.each([['45', 45], ['', null], ['0', null]] as const)('TR-20 saves retention input %j as %j', (input, retentionDays) => {
  scene(trashScene, given(readyTrashModel({ isAdmin: true, retentionDays: 30 })),
    expect(label('Keep deleted items (days)')).toHaveValue('30'), expect(role('button', { name: 'Save' })).toBeDisabled(),
    type(label('Keep deleted items (days)'), input), click(role('button', { name: 'Save' })),
    expect(role('button', { name: 'Save' })).toBeDisabled(),
    Command.expectExact(SaveRetention({ retentionDays, locale: 'en' })),
    Command.resolveAllExact(
      [SaveRetention({ retentionDays, locale: 'en' }), Message.SavedRetention({ retentionDays })],
      [RetentionToast({ locale: 'en' }), Message.ToastSent()]),
    expect(label('Keep deleted items (days)')).toHaveValue(retentionDays === null ? '' : String(retentionDays)),
    expect(role('button', { name: 'Save' })).toBeDisabled(), Command.expectNone(),
  );
});

test('TR-20 a retention save failure preserves the draft for retry', () => {
  scene(trashScene, given(readyTrashModel({ isAdmin: true, retentionDays: 30 })),
    type(label('Keep deleted items (days)'), '45'), click(role('button', { name: 'Save' })),
    Command.resolveAllExact(
      [SaveRetention({ retentionDays: 45, locale: 'en' }), Message.FailedRetention({ text: 'Failed to save the setting.', denied: false })],
      [ErrorToast({ text: 'Failed to save the setting.' }), Message.ToastSent()]),
    expect(label('Keep deleted items (days)')).toHaveValue('45'), expect(role('button', { name: 'Save' })).toBeEnabled(), Command.expectNone(),
  );
});
