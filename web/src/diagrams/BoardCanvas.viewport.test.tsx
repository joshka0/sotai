// @vitest-environment jsdom
/** Viewport restore, first-open fit-to-screen and viewport persistence of BoardCanvas. Shared mocks and mount helpers: BoardCanvas.viewport.harness.tsx. */
import { act } from '@testing-library/react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { installViewportHooks, state, buildFakeSession, stubFetch, flushAll, fitCalls, seedScene, renderBoard, mountReady } from './BoardCanvas.viewport.harness';

installViewportHooks();

describe('BoardCanvas viewport restore (a saved viewport always wins over fit-to-screen)', () => {
  it('reads the stored viewport for this exact pageId', async () => {
    await mountReady('board-42');
    expect(state.viewport.readStoredViewport).toHaveBeenCalledWith('board-42');
  });

  it('folds a stored viewport into initialData.appState (restored-scene branch) and never calls scrollToContent', async () => {
    state.viewport.stored = { scrollX: 111, scrollY: -222, zoom: 1.5 };
    seedScene('board-1', [{ id: 'a', x: 100, y: 300 }]); // inside what that viewport shows

    await mountReady();

    const appState = state.lastExcalidrawProps.initialData?.appState as Record<string, unknown>;
    expect(appState).toMatchObject({
      scrollX: 111,
      scrollY: -222,
      zoom: { value: 1.5 },
    });
    expect(state.fakeApi.scrollToContent).not.toHaveBeenCalled();
  });

  it('folds a stored viewport into initialData.appState even for a brand-new (empty Y.Doc) board', async () => {
    state.viewport.stored = { scrollX: 5, scrollY: 6, zoom: 0.8 };

    await mountReady();

    const appState = state.lastExcalidrawProps.initialData?.appState as Record<string, unknown>;
    expect(appState).toMatchObject({ scrollX: 5, scrollY: 6, zoom: { value: 0.8 } });
    expect(state.fakeApi.scrollToContent).not.toHaveBeenCalled();
  });
});

describe('BoardCanvas fit-to-screen on first open (no stored viewport yet)', () => {
  /**
   * QA-3 finding №2 — the regression this whole block exists for. The old
   * implementation fired off an effect keyed on the imperative API arriving
   * and gave up (permanently — it cleared its one-shot flag first) when the
   * scene was still empty at that instant, which in a real browser it always
   * is. Note what this test deliberately does NOT do: it never makes
   * `getSceneElements()` return anything. The fit has to happen off the
   * scene Excalidraw actually reports through onChange, so an implementation
   * that reads the API at handover time cannot pass this.
   */
  it('fits once the scene arrives through onChange, even though the API was handed over with an empty scene', async () => {
    state.viewport.stored = null;
    state.fakeApi.getSceneElements.mockReturnValue([]);
    seedScene('board-1', [{ id: 'a' }]);

    await mountReady();

    // 1x1 element in a 1200x800 canvas: nothing to shrink, so it opens at 100%, centred — and never
    // goes through the library's scrollToContent({ fitToViewport }), which has no upper cap.
    expect(fitCalls()).toHaveLength(1);
    expect(fitCalls()[0].appState).toEqual({ zoom: { value: 1 }, scrollX: 599.5, scrollY: 399.5 });
    expect(state.fakeApi.scrollToContent).not.toHaveBeenCalled();
  });

  it('fits exactly once, however many onChange events follow', async () => {
    state.viewport.stored = null;
    seedScene('board-1', [{ id: 'a' }]);
    await mountReady();

    act(() => {
      state.lastExcalidrawProps.onChange?.(
        [{ id: 'a' }],
        { scrollX: 0, scrollY: 0, zoom: { value: 1 }, width: 1200, height: 800 },
        {},
      );
    });

    expect(fitCalls()).toHaveLength(1);
  });

  it('waits for a measured canvas — an onChange carrying a 0x0 appState never triggers a fit', async () => {
    state.viewport.stored = null;
    state.canvasSize = { width: 0, height: 0 }; // Excalidraw's own pre-layout state
    seedScene('board-1', [{ id: 'a' }]);

    await mountReady();

    expect(fitCalls()).toHaveLength(0);
  });

  it('never fits a genuinely empty/new board (nothing in the Y.Doc at all)', async () => {
    state.viewport.stored = null;

    await mountReady();

    expect(fitCalls()).toHaveLength(0);
  });

  it('never calls scrollToContent when the restored scene has zero elements — an empty canvas is never fed to fit-to-screen', async () => {
    state.viewport.stored = null;
    state.fakeApi.getSceneElements.mockReturnValue([]);
    // an empty Y.Doc — the default from mountReady's own fallback session.

    await mountReady();

    expect(fitCalls()).toHaveLength(0);
  });

  it('a stored viewport still wins: content loads through onChange and no fit happens', async () => {
    state.viewport.stored = { scrollX: 9, scrollY: 9, zoom: 1.25 };
    seedScene('board-1', [{ id: 'a' }]);

    await mountReady();

    expect(fitCalls()).toHaveLength(0);
    expect(state.fakeApi.scrollToContent).not.toHaveBeenCalled();
  });
});

describe('BoardCanvas viewport persistence wiring', () => {
  it('forwards scrollX/scrollY/zoom.value from onChange to the persister on every change (pan/zoom, not just element edits)', async () => {
    seedScene('board-1', [{ id: 'a' }]);
    await mountReady();

    act(() => {
      state.lastExcalidrawProps.onChange?.([], { scrollX: 10, scrollY: 20, zoom: { value: 2 } }, {});
    });

    expect(state.viewport.persisterNotifyChange).toHaveBeenCalledWith({ scrollX: 10, scrollY: 20, zoom: 2 });
  });

  it('flushes the viewport persister on unmount, same as the autosave scheduler', async () => {
    stubFetch();
    state.collabSession = buildFakeSession('board-1');
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(renderBoard('board-1'));
      await flushAll();
    });

    expect(state.viewport.persisterFlush).not.toHaveBeenCalled();
    act(() => root.unmount());
    expect(state.viewport.persisterFlush).toHaveBeenCalledTimes(1);
    container.remove();
  });
});
