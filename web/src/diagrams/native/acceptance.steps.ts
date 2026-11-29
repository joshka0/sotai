import { onTestFinished, vi, type Mock } from 'vitest';
import * as Y from 'yjs';
import { WebsocketProvider } from 'y-websocket';
import type { ExcalidrawElement } from '@excalidraw/element/types';
import { boardRoots } from '../boardYdoc';
import type { BoardCollabSession, BoardRoomOptions } from '../boardRoom';

export const rooms: { session: BoardCollabSession; close: Mock<() => void>; options: BoardRoomOptions }[] = [];

export let seed: readonly ExcalidrawElement[] = [];

export function seedRoom(elements: readonly ExcalidrawElement[]) {
  seed = elements;
}

export function openFixtureRoom(options: BoardRoomOptions) {
  const doc = new Y.Doc();
  const roots = boardRoots(doc);
  doc.transact(() => {
    for (const element of seed) roots.elements.set(element.id, structuredClone(element));
  }, 'fixture seed');
  // Real Yjs/provider event semantics; no network or BroadcastChannel in this fixture.
  const provider = new WebsocketProvider('ws://example.invalid/collab', options.pageId, doc, { connect: false, disableBc: true });
  provider.synced = true;
  const session: BoardCollabSession = { pageId: options.pageId, doc, ...roots, provider, awareness: provider.awareness, user: options.getIdentity() };

  const close = vi.fn(() => {
    provider.destroy();
    doc.destroy();
  });

  rooms.push({ session, close, options });
  options.onReady(session);

  return close;
}

export function clearRooms() {
  for (const room of rooms) if (!room.close.mock.calls.length) room.close();
  rooms.length = 0;
  seed = [];
}

export function browserEnvironment() {
  const cleared = vi.fn();

  // jsdom has no drawing surface. Pixel fidelity stays in the real browser gate.
  const context = {
    setTransform() {},
    clearRect: cleared,
    fillRect() {},
    save() {},
    restore() {},
    setLineDash() {},
    strokeRect() {},
    beginPath() {},
    ellipse() {},
    rect() {},
    stroke() {},
    moveTo() {},
    lineTo() {},
    closePath() {},
    measureText: (text: string) => ({ width: text.length * 10 }),
  };

  // The cast is only the absent browser API, never a board model or server fixture.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, 'clientWidth', 'get').mockReturnValue(800);
  vi.spyOn(HTMLCanvasElement.prototype, 'clientHeight', 'get').mockReturnValue(600);
  vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 800, 600));
  const captured = new Set<number>();
  const pointerMethods = ['setPointerCapture', 'hasPointerCapture', 'releasePointerCapture'] as const;
  const descriptors = pointerMethods.map((name) => [name, Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, name)] as const);
  onTestFinished(() => {
    for (const [name, descriptor] of descriptors) {
      if (descriptor) Object.defineProperty(HTMLCanvasElement.prototype, name, descriptor);
      else Reflect.deleteProperty(HTMLCanvasElement.prototype, name);
    }
  });
  HTMLCanvasElement.prototype.setPointerCapture = (id) => {
    captured.add(id);
  };

  HTMLCanvasElement.prototype.hasPointerCapture = (id) => captured.has(id);
  HTMLCanvasElement.prototype.releasePointerCapture = (id) => {
    captured.delete(id);
  };

  class FixturePointerEvent extends MouseEvent {
    readonly pointerId: number;
    readonly isPrimary: boolean;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 1;
      this.isPrimary = init.isPrimary ?? true;
    }
  }

  vi.stubGlobal('PointerEvent', FixturePointerEvent);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
      unobserve() {}
    },
  );
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent: () => true,
  }));
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => setTimeout(() => callback(performance.now()), 0));
  vi.stubGlobal('cancelAnimationFrame', (id: ReturnType<typeof setTimeout>) => clearTimeout(id));

  return { cleared, captured };
}

export function pointer(canvas: HTMLCanvasElement, type: string, x: number, y: number, id = 1) {
  canvas.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: id, isPrimary: true, button: 0 }));
}
