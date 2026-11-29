// @vitest-environment jsdom
/** BoardCanvas initial framing is robust against a late or missing layout. Shared mocks and mount helpers: BoardCanvas.viewport.harness.tsx. */
import { act } from '@testing-library/react';
import { describe, expect, it, vi, afterEach } from 'vitest';
import { installViewportHooks, state, fitCalls, seedScene, mountReady } from './BoardCanvas.viewport.harness';

installViewportHooks();

describe('BoardCanvas initial framing is robust (prod, 16.10.2026: 3000% for everyone, 10% for the owner)', () => {
  /** jsdom has no layout; these tests give the container a size on demand and a controllable ResizeObserver. */
  const observers: Array<() => void> = [];
  let containerSize = { width: 0, height: 0 };

  function installLayout(size: { width: number; height: number }) {
    containerSize = size;
    observers.length = 0;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(cb: () => void) {
          observers.push(cb);
        }
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
      () => ({ x: 0, y: 0, top: 0, left: 0, right: containerSize.width, bottom: containerSize.height, ...containerSize, toJSON: () => ({}) }) as DOMRect,
    );
  }

  afterEach(() => {
    vi.restoreAllMocks();
    observers.length = 0;
  });

  it('does not fit into a container that has no layout yet, and fits as soon as it gets one (resize observer)', async () => {
    installLayout({ width: 0, height: 0 }); // hidden tab / collapsed container: Excalidraw still reports the window size
    state.viewport.stored = null;
    seedScene('board-1', [
      { id: 'a', x: 0, y: 0, width: 2000, height: 500 },
      { id: 'b', x: 2000, y: 0, width: 2000, height: 500 },
    ]);

    await mountReady();
    expect(fitCalls()).toHaveLength(0);

    containerSize = { width: 800, height: 600 };
    act(() => observers.forEach((cb) => cb()));

    expect(fitCalls()).toHaveLength(1);
    const { zoom, scrollX, scrollY } = fitCalls()[0].appState;
    expect(zoom.value).toBeCloseTo((800 * 0.92) / 4000, 6); // exact fit, not floored to a 10% step
    expect(scrollX).toBeCloseTo(400 / zoom.value - 2000, 6);
    expect(scrollY).toBeCloseTo(300 / zoom.value - 250, 6);
  });

  it('keeps following the canvas while it settles after the fit, and stops once the viewer touches it', async () => {
    installLayout({ width: 700, height: 600 });
    state.viewport.stored = null;
    seedScene('board-1', [{ id: 'a', x: 0, y: 0, width: 3000, height: 500 }]);
    const container = await mountReady();
    expect(fitCalls()).toHaveLength(1);

    containerSize = { width: 1200, height: 600 }; // e.g. the app sidebar finished closing
    act(() => observers.forEach((cb) => cb()));
    expect(fitCalls()).toHaveLength(2);
    expect(fitCalls()[1].appState.zoom.value).toBeCloseTo((1200 * 0.92) / 3000, 6);

    act(() => {
      container.firstElementChild!.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    });
    containerSize = { width: 900, height: 600 };
    act(() => observers.forEach((cb) => cb()));
    expect(fitCalls()).toHaveLength(2); // the viewer's own framing is left alone
  });

  it('opens a degenerate scene (everything at one point, zero-size shapes) at 100%, never at the library maximum', async () => {
    installLayout({ width: 1000, height: 700 });
    state.viewport.stored = null;
    seedScene('board-1', [
      { id: 'a', x: 1535, y: 327, width: 0, height: 0 },
      { id: 'b', x: 1535, y: 327, width: 0, height: 0 },
    ]);

    await mountReady();

    expect(fitCalls()).toHaveLength(1);
    expect(fitCalls()[0].appState.zoom.value).toBe(1);
  });

  it('a very wide board opens at the exact fit, bounded below by 10%', async () => {
    installLayout({ width: 744, height: 712 });
    state.viewport.stored = null;
    seedScene('board-1', [{ id: 'a', x: 0, y: 0, width: 4364, height: 1055 }]);

    await mountReady();

    expect(fitCalls()[0].appState.zoom.value).toBeCloseTo((744 * 0.92) / 4364, 6); // 0.157; the library would floor it to 0.1
  });

  it('does not save the viewport before the automatic fit has happened', async () => {
    installLayout({ width: 0, height: 0 });
    state.viewport.stored = null;
    seedScene('board-1', [{ id: 'a', x: 0, y: 0, width: 100, height: 100 }]);

    await mountReady();
    expect(state.viewport.persisterNotifyChange).not.toHaveBeenCalled();

    containerSize = { width: 800, height: 600 };
    act(() => observers.forEach((cb) => cb()));
    act(() => {
      state.lastExcalidrawProps.onChange?.(
        [{ id: 'a' }],
        { scrollX: 1, scrollY: 2, zoom: { value: 1 }, width: 800, height: 600 },
        {},
      );
    });
    expect(state.viewport.persisterNotifyChange).toHaveBeenCalledWith({ scrollX: 1, scrollY: 2, zoom: 1 });
  });

  it('ignores a saved viewport that looks at empty space and fits the board instead', async () => {
    installLayout({ width: 800, height: 600 });
    state.viewport.stored = { scrollX: -90000, scrollY: 40000, zoom: 1 };
    seedScene('board-1', [{ id: 'a', x: 0, y: 0, width: 400, height: 300 }]);

    await mountReady();

    const appState = state.lastExcalidrawProps.initialData?.appState as Record<string, unknown>;
    expect(appState.zoom).toBeUndefined();
    expect(fitCalls()).toHaveLength(1);
  });
});
