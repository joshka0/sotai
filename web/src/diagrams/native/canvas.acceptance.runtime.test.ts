// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { installSession } from '../../app/fk/session/unauthorized';
import { waitFor } from '@testing-library/dom';
import { mountBoardCanvas } from './canvas';
import { Message, CanvasAction, update, type Model } from './model';
import type { BoardSurface } from './port';
import { browserEnvironment, clearRooms, openFixtureRoom, pointer, rooms, seedRoom } from './acceptance.steps';
import { readyBoard } from '../../app/fk/root/board.acceptance.steps';
import { rectangle, element, arrow, textElement } from '../board.acceptance.steps';
import { createBoardEditor } from './editor';
import { createLocalPage, localPageMeta, removeLocalPage, resetLocalPagesForTests, updateLocalPage } from '../../app/offline/localPages';
import { emitLocalPageSynced } from '../../app/offline/events';

vi.mock('../boardRoom', async () => ({ openBoardRoom: (await import('./acceptance.steps')).openFixtureRoom }));

vi.mock('@excalidraw/element', async (original) => ({ ...(await original<typeof import('@excalidraw/element')>()), renderElement: vi.fn() }));

vi.mock('roughjs/bin/rough', () => ({ default: { canvas: () => ({}) } }));

let environment: ReturnType<typeof browserEnvironment>;

beforeEach(() => {
  installSession({ instance: 'browser-fixture', generation: 1 }, () => {}, 'owner');
});

beforeEach(() => {
  environment = browserEnvironment();
  resetLocalPagesForTests({ getAll: async () => [], put: async () => {}, delete: async () => {} });
});

afterEach(() => {
  clearRooms();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  resetLocalPagesForTests();
});

function mounted(pageId = 'canvas-board', initial: Model = readyBoard({ mode: 'edit', tool: 'rectangle' })) {
  const canvas = document.createElement('canvas');
  document.body.append(canvas);
  const abort = new AbortController();
  let model = initial;
  const messages: Message[] = [];
  const ready = vi.fn();
  const failed = vi.fn();
  let active: BoardSurface | null = null;

  const surface = mountBoardCanvas(canvas, {
    pageId,
    space: 'eng',
    identity: { id: 'owner', name: 'Casey', color: '#123456', colorLight: '#abcdef' },
    signal: abort.signal,
    onReady: ready,
    onFailed: failed,
    onLink: vi.fn(),
    onMessage: (message) => {
      messages.push(message);
      model = update(model, message);
      active?.perform(CanvasAction.Project(), model);
    },
  });

  active = surface;
  surface.perform(CanvasAction.Project(), model);
  surface.setLive(true);

  return {
    canvas,
    abort,
    surface,
    messages,
    ready,
    failed,
    model: () => model,
    close() {
      surface.close();
      canvas.remove();
    },
  };
}

test('BRD-163/164 canvas pointer adapter emits a gesture and the editor writes one undoable shape', async () => {
  const f = mounted();

  try {
    await waitFor(() => expect(f.ready).toHaveBeenCalledOnce());
    pointer(f.canvas, 'pointerdown', 40, 50);
    pointer(f.canvas, 'pointermove', 140, 150);
    pointer(f.canvas, 'pointerup', 140, 150);
    expect(f.messages.map((m) => m._tag)).toEqual(['ConnectionChanged', 'CameraChanged', 'InitialScene', 'PointerDown', 'PointerMove', 'PointerUp']);
    expect(rooms[0].session.elements.size).toBe(0);
    // The release stages the write and names it; the root commits it by that number.
    const release = f.messages.at(-1);
    const accepted = release?._tag === 'PointerUp' ? release.accepted : undefined;
    expect(accepted).toEqual(expect.any(Number));
    expect(f.surface.perform(CanvasAction.Create({ shape: 'rectangle', start: { x: 40, y: 50 }, end: { x: 140, y: 150 } }), f.model(), accepted)).toEqual({
      type: 'history',
      canUndo: true,
      canRedo: false,
      skipped: 0,
    });
    expect([...rooms[0].session.elements.values()]).toEqual([expect.objectContaining({ type: 'rectangle', x: 40, y: 50, width: 100, height: 100 })]);
    expect(f.surface.perform(CanvasAction.Undo(), f.model())).toMatchObject({ canUndo: false, canRedo: true, skipped: 0 });
    expect([...rooms[0].session.elements.values()]).toEqual([expect.objectContaining({ isDeleted: true })]);
    expect(f.surface.perform(CanvasAction.Redo(), f.model())).toMatchObject({ canUndo: true, canRedo: false });
  } finally {
    f.close();
  }
});

test('BRD-247 peer edit survives the canvas Undo and reports the skipped element', async () => {
  seedRoom([rectangle('a')]);
  const f = mounted('conflict', readyBoard({ mode: 'edit' }));

  try {
    await waitFor(() => expect(f.ready).toHaveBeenCalledOnce());
    const room = rooms[0].session;
    f.surface.perform(CanvasAction.Move({ id: 'a', dx: 30, dy: 0 }), f.model());
    room.doc.transact(() => room.elements.set('a', { ...element(room.elements, 'a'), x: 99, version: 99 }), 'peer wire');
    const peer = structuredClone(room.elements.toJSON());
    expect(f.surface.perform(CanvasAction.Undo(), f.model())).toEqual({ type: 'history', canUndo: false, canRedo: false, skipped: 1 });
    expect(room.elements.toJSON()).toEqual(peer);
  } finally {
    f.close();
  }
});

test('BRD-257 editor commits no Yjs transaction when a bound-arrow measurement fails', () => {
  seedRoom([
    rectangle('a', { boundElements: [{ type: 'arrow', id: 'arrow' }] }),
    rectangle('b', { x: 300 }),
    arrow('arrow', {
      startBinding: { elementId: 'a', focus: 0, gap: 5 },
      endBinding: { elementId: 'b', focus: 0, gap: 5 },
      boundElements: [{ type: 'text', id: 'label' }],
    }),
    textElement('label', { containerId: 'arrow', text: 'Label', originalText: 'Label' }),
  ]);

  const close = openFixtureRoom({
    pageId: 'metrics',
    collabUrl: 'ws://example.invalid/collab',
    getSpace: () => 'eng',
    getIdentity: () => ({ name: 'Casey', color: '#123456', colorLight: '#abcdef' }),
    onReady() {},
  });

  const room = rooms[0].session;
  const editor = createBoardEditor(room, { getLineWidth: () => NaN }, { getLineWidth: () => 10 }, () => {});
  const before = structuredClone(room.elements.toJSON());
  const updates = vi.fn();
  room.doc.on('update', updates);
  editor.setLive(true);

  try {
    expect(editor.perform(CanvasAction.Move({ id: 'a', dx: 40, dy: 20 }), readyBoard({ mode: 'edit' }))).toEqual({ type: 'failed', reason: 'failed' });
    expect(updates).not.toHaveBeenCalled();
    expect(room.elements.toJSON()).toEqual(before);
    expect(editor.perform(CanvasAction.Undo(), readyBoard({ mode: 'edit' }))).toEqual({ type: 'history', canUndo: false, canRedo: false, skipped: 0 });
  } finally {
    editor.close();
    close();
  }
});

test('BRD-059/261 handoff during capture blocks the old pointer and writes until permission projection', async () => {
  const local = await createLocalPage({ space: 'eng', parentPath: '', title: 'Handoff', kind: 'board' });
  const f = mounted(local.id);

  try {
    await waitFor(() => expect(f.ready).toHaveBeenCalledOnce());
    pointer(f.canvas, 'pointerdown', 10, 10);
    await emitLocalPageSynced({ ...localPageMeta(local), id: 'server-canvas' }, local.id);
    expect(f.model()).toMatchObject({ mode: 'view', gesture: null, page: { id: 'server-canvas', permission: 'checking' } });
    pointer(f.canvas, 'pointerup', 120, 120);
    expect(f.messages.map((m) => m._tag)).toEqual(['ConnectionChanged', 'CameraChanged', 'InitialScene', 'PointerDown', 'PageHandoff']);
    const edit = readyBoard({ mode: 'edit' });
    expect(f.surface.perform(CanvasAction.Create({ shape: 'ellipse', start: { x: 0, y: 0 }, end: { x: 50, y: 50 } }), edit)).toEqual({
      type: 'failed',
      reason: 'failed',
    });
    expect(rooms[0].session.elements.size).toBe(0);
    expect(rooms).toHaveLength(1);
    const denied = update(f.model(), Message.PermissionChanged({ id: 'server-canvas', attempt: 1, permission: 'view' }));
    f.surface.perform(CanvasAction.Project(), denied);
    expect(f.surface.perform(CanvasAction.Create({ shape: 'ellipse', start: { x: 0, y: 0 }, end: { x: 50, y: 50 } }), denied)).toEqual({
      type: 'failed',
      reason: 'failed',
    });
    expect(rooms[0].session.elements.size).toBe(0);
  } finally {
    f.close();
  }
});

test('BRD-265 mount after assignment waits for local handoff removal and opens only the assigned room', async () => {
  const local = await createLocalPage({ space: 'eng', parentPath: '', title: 'Assigned', kind: 'board' });
  await emitLocalPageSynced({ ...localPageMeta(local), id: 'assigned-canvas' }, local.id);
  const f = mounted(local.id);

  try {
    expect(rooms).toHaveLength(0);
    expect(f.ready).not.toHaveBeenCalled();
    await removeLocalPage(local.id);
    await waitFor(() => expect(f.ready).toHaveBeenCalledOnce());
    expect(rooms.map((r) => r.options.pageId)).toEqual(['assigned-canvas']);
    expect(f.messages.map((m) => m._tag)).toEqual(['PageHandoff', 'ConnectionChanged', 'CameraChanged', 'InitialScene']);
  } finally {
    f.close();
  }
});

test('BRD-268 stalled handoff fails at 30 seconds and removes its wait and listeners', async () => {
  vi.useFakeTimers();
  const local = await createLocalPage({ space: 'eng', parentPath: '', title: 'Stalled', kind: 'board' });
  await emitLocalPageSynced(localPageMeta(local), local.id);
  const f = mounted(local.id);

  try {
    await vi.advanceTimersByTimeAsync(29_999);
    expect(f.failed).not.toHaveBeenCalled();
    expect(rooms).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(f.failed).toHaveBeenCalledOnce();
    expect(f.ready).not.toHaveBeenCalled();
    await removeLocalPage(local.id);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(rooms).toHaveLength(0);
    expect(f.failed).toHaveBeenCalledOnce();
  } finally {
    f.close();
  }
});

test('BRD-265 failed local handoff fails immediately without opening an obsolete room', async () => {
  const local = await createLocalPage({ space: 'eng', parentPath: '', title: 'Refused', kind: 'board' });
  await emitLocalPageSynced(localPageMeta(local), local.id);
  await updateLocalPage(local.id, { state: 'failed', error: 'Permission refused' });
  const f = mounted(local.id);

  try {
    expect(f.failed).toHaveBeenCalledOnce();
    expect(rooms).toHaveLength(0);
  } finally {
    f.close();
  }
});

test('BRD-236 withdrawal releases capture, clears pixels, closes once and rejects queued pointer and room callbacks', async () => {
  const f = mounted();

  try {
    await waitFor(() => expect(f.ready).toHaveBeenCalledOnce());
    pointer(f.canvas, 'pointerdown', 10, 10);
    const before = f.messages.length;
    f.abort.abort();
    pointer(f.canvas, 'pointerup', 90, 90);
    rooms[0].session.provider.emit('sync', [true]);
    expect(f.messages).toHaveLength(before);
    expect(rooms[0].close).toHaveBeenCalledOnce();
    expect(f.canvas.hasPointerCapture(1)).toBe(false);
    expect(environment.cleared).toHaveBeenCalledWith(0, 0, f.canvas.width, f.canvas.height);
    expect(f.surface.perform(CanvasAction.Create({ shape: 'rectangle', start: { x: 0, y: 0 }, end: { x: 10, y: 10 } }), f.model())).toEqual({
      type: 'failed',
      reason: 'failed',
    });
    f.close();
    expect(rooms[0].close).toHaveBeenCalledOnce();
  } finally {
    f.close();
  }
});
