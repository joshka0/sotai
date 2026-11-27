// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { waitFor } from '@testing-library/dom';
import { mountBoardCanvas } from './canvas';
import { CanvasAction, update, type Model } from './model';
import type { BoardSurface } from './port';
import { readyBoard } from '../../app/fk/root/board.acceptance.steps';
import { browserEnvironment, clearRooms, pointer, rooms, seedRoom } from './acceptance.steps';
import { canvasEnvironment } from './batch3.acceptance.steps';
import { frame, rectangle } from '../board.acceptance.steps';
import { attachBoardInput } from './interaction';
import { prepareScene } from '../boardScene';
import { readStoredViewport } from '../boardViewport';

const encoding = vi.hoisted(() => ({ create: vi.fn() }));

vi.mock('./exportJob', () => ({ createBoardExport: encoding.create }));

vi.mock('../boardRoom', async () => ({ openBoardRoom: (await import('./acceptance.steps')).openFixtureRoom }));

vi.mock('./fonts', () => ({ loadBoardFonts: async () => [], inlineBoardFonts: () => '' }));

vi.mock('@excalidraw/element', async (original) => ({ ...(await original<typeof import('@excalidraw/element')>()), renderElement: vi.fn() }));

vi.mock('roughjs/bin/rough', () => ({ default: { canvas: () => ({}) } }));

beforeEach(() => {
  browserEnvironment();
  canvasEnvironment();
  localStorage.clear();
  encoding.create
    .mockReset()
    .mockImplementation(async (_scene: unknown, format: string) => new Blob([format], { type: `image/${format === 'svg' ? 'svg+xml' : 'png'}` }));
});

afterEach(() => {
  clearRooms();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

function mounted() {
  const canvas = document.createElement('canvas');
  document.body.append(canvas);
  const signal = new AbortController();
  const ready = vi.fn();
  const failed = vi.fn();
  let model: Model = readyBoard();
  let active: BoardSurface | null = null;

  const surface = mountBoardCanvas(canvas, {
    pageId: 'camera-mount',
    space: 'eng',
    identity: { name: 'Casey', color: '#123456', colorLight: '#abcdef' },
    signal: signal.signal,
    onReady: ready,
    onFailed: failed,
    onLink: vi.fn(),
    onMessage: (message) => {
      model = update(model, message);
      active?.perform(CanvasAction.Project(), model);
    },
  });

  active = surface;
  surface.perform(CanvasAction.Project(), model);
  surface.setLive(true);

  return {
    canvas,
    surface,
    ready,
    failed,
    model: () => model,
    close() {
      surface.close();
      canvas.remove();
    },
  };
}

test('BRD-036/050/093 native Mount pans and zooms in View mode without editing durable content', async () => {
  seedRoom([rectangle('shape')]);
  const f = mounted();

  try {
    await waitFor(() => expect(f.ready).toHaveBeenCalledOnce());
    const room = rooms[0].session;
    const before = structuredClone(room.elements.toJSON());
    f.canvas.dispatchEvent(new WheelEvent('wheel', { deltaX: 40, deltaY: 20, cancelable: true }));
    pointer(f.canvas, 'pointermove', 400, 300);
    await waitFor(() => expect(room.awareness.getLocalState()?.cursor).toMatchObject({ x: 90, y: 70 }));
    expect(f.surface.perform(CanvasAction.Camera({ operation: 'zoomIn' }), f.model())).toEqual({ type: 'projected' });
    expect(f.model().cameraZoom).toBeCloseTo(1.1);
    pointer(f.canvas, 'pointermove', 400, 300);
    await waitFor(() => expect(room.awareness.getLocalState()?.cursor).toMatchObject({ x: 90, y: 70 }));
    expect(room.elements.toJSON()).toEqual(before);
    expect(room.board.size).toBe(0);
    expect(room.files.size).toBe(0);
    f.close();
    expect(readStoredViewport('camera-mount')).toMatchObject({ zoom: 1.1 });
  } finally {
    f.close();
  }
});

test('BRD-093 native Fit and Reset restore usable framing after a camera change', async () => {
  seedRoom([rectangle('shape', { width: 2000, height: 1000 })]);
  const f = mounted();

  try {
    await waitFor(() => expect(f.ready).toHaveBeenCalledOnce());
    const initial = f.model().cameraZoom;
    expect(initial).toBeLessThan(1);
    f.surface.perform(CanvasAction.Camera({ operation: 'resetZoom' }), f.model());
    expect(f.model().cameraZoom).toBe(1);
    f.surface.perform(CanvasAction.Camera({ operation: 'fit' }), f.model());
    expect(f.model().cameraZoom).toBe(initial);
    expect(rooms[0].session.elements.size).toBe(1);
  } finally {
    f.close();
  }
});

test.each([false, true])('BRD-155 initial native fit follows layout settling only before user camera input: userChanged=%s', async (userChanged) => {
  let notify = () => {};

  vi.stubGlobal(
    'ResizeObserver',
    class implements ResizeObserver {
      constructor(callback: ResizeObserverCallback) {
        notify = () => callback([], this);
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  seedRoom([rectangle('shape', { width: 1000, height: 1000 })]);
  const f = mounted();
  let height = 200;
  vi.spyOn(f.canvas, 'clientHeight', 'get').mockImplementation(() => height);

  try {
    await waitFor(() => expect(f.ready).toHaveBeenCalledOnce());
    expect(f.model().cameraZoom).toBeCloseTo(0.184);

    if (userChanged) f.canvas.dispatchEvent(new WheelEvent('wheel', { deltaX: 20, deltaY: 20 }));
    height = 600;
    notify();
    await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    expect(f.model().cameraZoom, 'The loading row may change canvas height before the user takes control').toBeCloseTo(userChanged ? 0.184 : 0.552);
  } finally {
    f.close();
  }
});

test('BRD-051/052 Mount withdrawal clears awareness and ignores later pointer and wheel events', async () => {
  const f = mounted();

  try {
    await waitFor(() => expect(f.ready).toHaveBeenCalledOnce());
    const room = rooms[0].session;
    pointer(f.canvas, 'pointermove', 20, 30);
    await waitFor(() => expect(room.awareness.getLocalState()?.cursor).toMatchObject({ x: 20, y: 30 }));
    f.surface.setLive(false);
    expect(room.awareness.getLocalState()?.cursor).toBeNull();
    const zoom = f.model().cameraZoom;
    pointer(f.canvas, 'pointermove', 50, 60);
    f.canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: -10, ctrlKey: true }));
    expect(room.awareness.getLocalState()?.cursor).toBeNull();
    expect(f.model().cameraZoom).toBe(zoom);
  } finally {
    f.close();
  }
});

test('BRD-083/120 native hit testing rejects the clipped part of a frame member but accepts its visible stroke', () => {
  const canvas = document.createElement('canvas');
  const messages: unknown[] = [];
  const scene = prepareScene([{ ...frame('frame'), width: 100, height: 100 }, rectangle('child', { x: 80, y: 20, width: 100, height: 50, frameId: 'frame' })]);

  const input = attachBoardInput(canvas, {
    model: () => readyBoard({ mode: 'edit' }),
    scene: () => scene,
    viewport: () => ({ zoom: 1, scrollX: 0, scrollY: 0 }),
    live: () => true,
    startText: () => {},
    send: (message) => messages.push(message),
  });

  try {
    pointer(canvas, 'pointerdown', 180, 40);
    pointer(canvas, 'pointerup', 180, 40);
    expect(messages[0]).toMatchObject({ _tag: 'PointerDown', hit: null });
    pointer(canvas, 'pointerdown', 80, 40);
    expect(messages[2]).toMatchObject({ _tag: 'PointerDown', hit: 'child' });
  } finally {
    input.close();
  }
});

test.each(['svg', 'png'] as const)('BRD-176/179 native Mount downloads %s using the page path and leaves Yjs unchanged', async (format) => {
  seedRoom([rectangle('shape')]);
  const f = mounted();
  const files: { name: string; blob: Blob }[] = [];
  let output: Blob | null = null;
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL(blob: Blob) {
        output = blob;

        return 'blob:mount';
      }
      static revokeObjectURL() {}
    },
  );
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    if (!output) throw new Error('missing download blob');
    files.push({ name: this.download, blob: output });
  });

  try {
    await waitFor(() => expect(f.ready).toHaveBeenCalledOnce());
    const before = structuredClone(rooms[0].session.elements.toJSON());

    const model = readyBoard({
      page: { id: 'board-a', source: 'server', title: 'A different title', path: 'folder/private-plan.excalidraw.svg', icon: null, permission: 'view' },
    });

    expect(f.surface.perform(CanvasAction.Export({ format, attempt: 1 }), model)).toEqual({ type: 'projected' });
    await waitFor(() => expect(files).toHaveLength(1));
    expect(files[0].name).toBe(`private-plan.${format}`);
    expect(files[0].blob.type).toBe(format === 'svg' ? 'image/svg+xml' : 'image/png');
    expect(rooms[0].session.elements.toJSON()).toEqual(before);
  } finally {
    f.close();
  }
});

test('BRD-064/180 native Mount withdrawal cancels a pending export before a late encoder result', async () => {
  let resolve = (_value: Blob) => {};

  const pending = new Promise<Blob>((yes) => {
    resolve = yes;
  });

  encoding.create.mockReturnValue(pending);
  const download = vi.fn();
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = download;
      static revokeObjectURL() {}
    },
  );
  const f = mounted();

  try {
    await waitFor(() => expect(f.ready).toHaveBeenCalledOnce());
    f.surface.perform(CanvasAction.Export({ format: 'svg', attempt: 1 }), f.model());
    await waitFor(() => expect(encoding.create).toHaveBeenCalledOnce());
    f.surface.setLive(false);
    resolve(new Blob(['late private bytes']));
    await pending;
    await Promise.resolve();
    expect(download).not.toHaveBeenCalled();
  } finally {
    f.close();
  }
});
