import { expect, test } from 'vitest';
import { Command, given, message, model, story } from 'foldkit/story';
import { folderScreen, owner } from './acceptance.steps';
import { Message } from './message';
import type { Model } from './model';
import { update } from './update';

const step = (state: Model, next: Message) => update(state, next).model;

const sentWrites = (result: ReturnType<typeof update>) => (result.commands ?? []).map(command => command.name);

test.each<[string, Message, Record<string, boolean>]>([
  ['Delete after the node answer says remove is gone', Message.OpenDelete(), { create: true, move: true, delete: false }],
  ['Move after the node answer says move is gone', Message.OpenMove(), { create: true, move: false, delete: true }],
  ['New folder after the node answer says create is gone', Message.OpenNewFolder(), { create: false, move: true, delete: true }],
])('FV-12 and FV-13 %s: the open dialog closes and a submit writes nothing', async (_name, open, later) => {
  const start = await folderScreen('notes', { can: owner });
  const withDialog = step(start, open);
  expect(withDialog.panel._tag).not.toBe('None');
  const revoked = await folderScreen('notes', { can: later });
  const afterAnswer = update(withDialog, Message.GotAuthz({ id: 'dir:notes', authz: revoked.authz }));
  expect(afterAnswer.model.panel).toEqual({ _tag: 'None' });
  expect(sentWrites(update(afterAnswer.model, Message.Submit()))).toEqual([]);
});

test.each<[string, Message]>([
  ['Delete', Message.OpenDelete()], ['Move', Message.OpenMove()], ['New folder', Message.OpenNewFolder()],
])('FV-12 a failed node read closes an open %s dialog, and nothing can be submitted after it', async (_name, open) => {
  const start = await folderScreen('notes', { can: owner });
  const failed = update(step(start, open), Message.GotAuthz({ id: 'dir:notes', authz: { _tag: 'Failed' } }));
  expect(failed.model.panel).toEqual({ _tag: 'None' });
  expect(sentWrites(update(failed.model, Message.Submit()))).toEqual([]);
});

test.each<[string, Message]>([
  ['Delete', Message.OpenDelete()], ['Move', Message.OpenMove()], ['New folder', Message.OpenNewFolder()], ['New page', Message.OpenNewPage()], ['Access', Message.OpenAccess()],
])('FV-12 %s does nothing before the node answer arrives', async (_name, open) => {
  const start = await folderScreen('notes');
  expect(start.authz).toEqual({ _tag: 'Loading' });
  const result = update(start, open);
  expect(result.model).toEqual(start);
  expect(result.commands ?? []).toEqual([]);
  expect(result.outs ?? []).toEqual([]);
});

test('FV-12 a node answer for another folder cannot enable actions on this one', async () => {
  const start = await folderScreen('notes');
  const other = await folderScreen('docs', { can: owner });
  story(update, given(start), message(Message.GotAuthz({ id: 'dir:docs', authz: other.authz })), Command.expectNone(),
    model((result: Model) => { expect(result.authz).toEqual({ _tag: 'Loading' }); }));
});

test('FV-12 a different folder arriving in the same screen starts without its predecessor’s rights and closes its dialog', async () => {
  const start = step(await folderScreen('notes', { can: owner }), Message.OpenDelete());
  const docs = await folderScreen('docs');
  const next = update(start, Message.GotTree({ listing: docs.listing }));
  expect(next.model.authz).toEqual({ _tag: 'Loading' });
  expect(next.model.panel).toEqual({ _tag: 'None' });
  expect(sentWrites(update(next.model, Message.OpenDelete()))).toEqual([]);
});

test('FV-18 a tree refresh of the same folder keeps its rights and its open dialog', async () => {
  const start = step(await folderScreen('notes', { can: owner }), Message.OpenDelete());
  const refreshed = await folderScreen('notes');
  const next = update(start, Message.GotTree({ listing: refreshed.listing })).model;
  expect(next.authz).toEqual(start.authz);
  expect(next.panel).toEqual({ _tag: 'Delete' });
});

test('FV-16 Delete is not sent by opening the dialog, and a second submit while busy sends nothing', async () => {
  const opened = update(await folderScreen('notes', { can: owner }), Message.OpenDelete());
  expect(sentWrites(opened)).not.toContain('DeleteFolder');
  const first = update(opened.model, Message.Submit());
  expect(first.commands).toHaveLength(1);
  expect(first.commands?.[0]).toMatchObject({ name: 'DeleteFolder', args: { id: 'dir:notes' } });
  expect(first.model.busy).toBe(true);
  expect(sentWrites(update(first.model, Message.Submit()))).toEqual([]);
});

test('FV-17 a failed write ends the busy state, keeps the dialog and its input, and shows the text', async () => {
  let state = step(await folderScreen('notes', { can: owner }), Message.OpenNewFolder());
  state = step(state, Message.ChangedName({ value: 'Retros' }));
  state = step(state, Message.Submit());
  expect(state.busy).toBe(true);
  state = step(state, Message.WriteFailed({ text: 'Folder name taken' }));
  expect(state).toMatchObject({ busy: false, error: 'Folder name taken', panel: { _tag: 'NewFolder', name: 'Retros' } });
});

test('FV-15 Move only sends a destination the dialog offered', async () => {
  let state = step(await folderScreen('notes', { can: owner }), Message.OpenMove());
  state = step(state, Message.ChangedDestination({ value: 'dir:notes/archive' }));
  expect(state.panel).toEqual({ _tag: 'Move', destination: 'eng' });
  expect(sentWrites(update(state, Message.Submit()))).toEqual(['MoveFolder']);
  state = step(state, Message.ChangedDestination({ value: 'dir:notes' }));
  expect(state.panel).toEqual({ _tag: 'Move', destination: 'eng' });
});
