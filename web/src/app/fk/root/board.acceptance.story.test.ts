// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { given, message, model, story, Command } from 'foldkit/story';
import { Message as B } from '../../../diagrams/native/model';
import { Message as SessionMessage } from '../session/message';
import { Message } from './message';
import { update } from './update';
import { boardEvent, boardOf, boardRoot } from './board.acceptance.steps';

const actions = (result: ReturnType<typeof update>) => (result.commands ?? []).filter((c) => c.name === 'RunNativeBoardAction').map((c) => c.args);

test.each(['rectangle', 'diamond', 'ellipse'] as const)('BRD-163/164 native %s drag commits only at matching pointer up', (tool) => {
  let root = boardRoot({ mode: 'edit', tool });

  const send = (msg: Parameters<typeof boardEvent>[1]) => {
    const r = update(root, boardEvent(root, msg));
    root = r.model;

    return r;
  };

  expect(actions(send(B.PointerDown({ pointerId: 3, point: { x: 50, y: 40 }, hit: null })))).toEqual([
    expect.objectContaining({ action: { _tag: 'Project' } }),
  ]);
  expect(actions(send(B.PointerMove({ pointerId: 3, point: { x: 20, y: 10 } })))).toHaveLength(1);
  expect(actions(send(B.PointerUp({ pointerId: 7, point: { x: 500, y: 500 } })))).toEqual([]);
  expect(boardOf(root).gesture?.pointerId).toBe(3);
  expect(actions(send(B.PointerUp({ pointerId: 3, point: { x: 20, y: 10 } })))).toEqual([
    expect.objectContaining({ action: { _tag: 'Create', shape: tool, start: { x: 50, y: 40 }, end: { x: 20, y: 10 } } }),
    expect.objectContaining({ action: { _tag: 'Project' } }),
  ]);
  expect(boardOf(root).gesture).toBeNull();
});

test('BRD-163 selecting and dragging submits one move with the original target', () => {
  const root = boardRoot({ mode: 'edit', gesture: { pointerId: 2, target: 'shape', start: { x: 5, y: 8 }, current: { x: 9, y: 11 } } });
  const result = update(root, boardEvent(root, B.PointerUp({ pointerId: 2, point: { x: 25, y: 38 } })));
  expect(actions(result)).toEqual([
    expect.objectContaining({ action: { _tag: 'Move', id: 'shape', dx: 20, dy: 30, pointer: { x: 25, y: 38 } } }),
    expect.objectContaining({ action: { _tag: 'Project' } }),
  ]);
});

test.each(['view', 'unavailable', 'checking'] as const)('BRD-258/261 native %s permission cannot admit a stale pointer or undo', (permission) => {
  const root = boardRoot({ mode: 'edit', canUndo: true, page: { ...boardOf(boardRoot()).page!, permission } });

  for (const msg of [B.PointerDown({ pointerId: 1, point: { x: 2, y: 3 }, hit: 'shape' }), B.Undo(), B.Redo()]) {
    const result = update(root, boardEvent(root, msg));
    expect(result.model).toBe(root);
    expect(actions(result)).toEqual([]);
  }
});

test.each(['rectangle', 'select'] as const)('BRD-059/261 in-progress %s handoff cancels the gesture before role completion', (tool) => {
  const root = boardRoot({
    mode: 'edit',
    tool,
    selected: 'shape',
    canUndo: true,
    gesture: { pointerId: 1, target: tool === 'select' ? 'shape' : null, start: { x: 0, y: 0 }, current: { x: 50, y: 60 } },
  });

  const handoff = update(root, boardEvent(root, B.PageHandoff({ id: 'server-board' })));
  expect(boardOf(handoff.model)).toMatchObject({
    mode: 'view',
    selected: null,
    gesture: null,
    page: { id: 'server-board', source: 'server', permission: 'checking' },
  });
  expect(actions(handoff)).toEqual([expect.objectContaining({ action: { _tag: 'Project' } })]);
  const late = update(handoff.model, boardEvent(handoff.model, B.PointerUp({ pointerId: 1, point: { x: 100, y: 100 } })));
  expect(late.model).toBe(handoff.model);
  expect(actions(late)).toEqual([]);
  const checked = update(late.model, boardEvent(late.model, B.PermissionChanged({ id: 'server-board', attempt: 1, permission: 'edit' })));
  expect(boardOf(checked.model)).toMatchObject({ mode: 'view', gesture: null, page: { permission: 'edit' } });
});

test('BRD-259 handoff rejects stale role results and requires a fresh explicit Edit action', () => {
  const root = update(boardRoot(), boardEvent(boardRoot(), B.PageHandoff({ id: 'server-board' }))).model;

  for (const msg of [
    B.PermissionChanged({ id: 'board-a', attempt: 1, permission: 'edit' }),
    B.PermissionChanged({ id: 'server-board', attempt: 0, permission: 'edit' }),
  ]) {
    expect(update(root, boardEvent(root, msg)).model).toBe(root);
  }

  const denied = update(root, boardEvent(root, B.PermissionChanged({ id: 'server-board', attempt: 1, permission: 'view' }))).model;
  expect(update(denied, boardEvent(denied, B.SetMode({ mode: 'edit' }))).model).toBe(denied);
});

test.each([{ generation: 99 }, { lifetime: 99 }, { attempt: 99 }])('BRD-236/259 stale board callbacks cannot change current state: %j', (stamp) => {
  const root = boardRoot({ mode: 'edit' });
  story(
    update,
    given(root),
    message(boardEvent(root, B.Failed(), stamp)),
    message(boardEvent(root, B.HistoryChanged({ canUndo: true, canRedo: true, skipped: 9, historyRevision: boardOf(root).historyRevision + 1 }), stamp)),
    model((current) => expect(current).toBe(root)),
    Command.expectNone(),
  );
});

test.each(['Unauthorized', 'Logout'] as const)('BRD-236 %s retires the native child before a late gesture can commit', (reason) => {
  const root = boardRoot({ mode: 'edit', tool: 'ellipse', gesture: { pointerId: 1, target: null, start: { x: 0, y: 0 }, current: { x: 30, y: 40 } } });
  const retired = update(root, Message.Session({ message: SessionMessage[reason]({ generation: 1 }) })).model;
  expect(retired.child._tag).toBe('None');
  expect(retired.session).toBeNull();
  expect(update(retired, boardEvent(root, B.PointerUp({ pointerId: 1, point: { x: 30, y: 40 } }))).model).toBe(retired);
});
