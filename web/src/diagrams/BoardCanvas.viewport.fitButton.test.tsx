// @vitest-environment jsdom
/** The explicit fit-to-screen button of BoardCanvas. Shared mocks and mount helpers: BoardCanvas.viewport.harness.tsx. */
import { act } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { installViewportHooks, state, mountReady } from './BoardCanvas.viewport.harness';

installViewportHooks();

/** The explicit "Fit to screen" button — the only one of our own top-row controls carrying a plain aria-label (export uses aria-haspopup, mode toggle uses aria-pressed). */
function fitToScreenButton(container: HTMLElement): HTMLButtonElement {
  const found = container.querySelector('button[aria-label]') as HTMLButtonElement | null;

  if (!found) throw new Error('fit-to-screen button not found');

  return found;
}

describe('BoardCanvas explicit fit-to-screen button (owner report: no such control exists today)', () => {
  it('is rendered once the board is ready, even in the default view-only mode', async () => {
    const container = await mountReady();
    expect(fitToScreenButton(container)).not.toBeNull();
  });

  it('clicking it fits the scene with zoom bounds — animated, unlike the silent on-load fit', async () => {
    const el = { id: 'a', x: 0, y: 0, width: 100, height: 50 };
    state.fakeApi.getSceneElements.mockReturnValue([el]);
    const container = await mountReady();

    act(() => fitToScreenButton(container).click());

    // The library's fitToViewport has no upper cap and turns a degenerate scene into its 3000% ceiling,
    // so the button always passes explicit minZoom/maxZoom.
    expect(state.fakeApi.scrollToContent).toHaveBeenCalledWith([el], {
      fitToViewport: true,
      viewportZoomFactor: 0.92,
      minZoom: 0.1,
      maxZoom: 1,
      animate: true,
    });
  });

  it('hands the library only elements with real geometry', async () => {
    const good = { id: 'a', x: 0, y: 0, width: 100, height: 50 };
    const broken = { id: 'b', x: NaN, y: 0, width: 10, height: 10 };
    state.fakeApi.getSceneElements.mockReturnValue([good, broken]);
    const container = await mountReady();

    act(() => fitToScreenButton(container).click());

    expect(state.fakeApi.scrollToContent.mock.calls[0][0]).toEqual([good]);
  });

  it('is a no-op when nothing in the scene has usable geometry', async () => {
    state.fakeApi.getSceneElements.mockReturnValue([{ id: 'b', x: NaN, y: 0, width: 10, height: 10 }]);
    const container = await mountReady();

    act(() => fitToScreenButton(container).click());

    expect(state.fakeApi.scrollToContent).not.toHaveBeenCalled();
  });

  it('is a no-op on an empty scene — never feeds zoomToFit an empty scene', async () => {
    state.fakeApi.getSceneElements.mockReturnValue([]);
    const container = await mountReady();

    act(() => fitToScreenButton(container).click());

    expect(state.fakeApi.scrollToContent).not.toHaveBeenCalled();
  });
});
