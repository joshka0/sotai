// @vitest-environment jsdom
/**
 * The sticky-note palette of BoardCanvas (Miro-style stickies, owner request): when it shows, what a swatch click
 * inserts and where. Split from BoardCanvas.test.tsx; the mocks and mount helpers are in BoardCanvas.harness.tsx.
 */
import { act } from '@testing-library/react';
import { installBoardHooks, state, mountReady, modeButtons } from './BoardCanvas.harness';
import { describe, expect, it } from 'vitest';
import { BOARD_MODE_KEY } from './boardMode';
import { STICKY_NOTE_SIZE } from './boardStickyNotes';
import { STICKY_NOTE_COLORS } from './boardStickyPalette';

installBoardHooks();

describe('BoardCanvas sticky-note palette (Miro-style stickies, owner request)', () => {
  /**
   * `role="toolbar"`, not `radio` — deliberately distinct from
   * BoardModeToggle's own radio buttons so this file's `modeButtons()`
   * helper (which greps `[role="radio"]`) never
   * folds the palette's own swatch buttons into a mode-toggle assertion —
   * see StickyNotePalette.tsx's own comment on the choice.
   */
  function paletteEl(container: HTMLElement): HTMLElement | null {
    return container.querySelector('[role="toolbar"]');
  }

  it('is not rendered in the default "View" (view-only) mode', async () => {
    const container = await mountReady();
    expect(paletteEl(container)).toBeNull();
  });

  it('appears, with one swatch per configured colour, once switched to "Edit"', async () => {
    const container = await mountReady();
    const [, editButton] = modeButtons(container);

    await act(async () => {
      editButton.click();
    });

    const palette = paletteEl(container);
    expect(palette).toBeTruthy();
    expect(palette?.querySelectorAll('button').length).toBe(STICKY_NOTE_COLORS.length);
  });

  it('disappears again when switching back to "View"', async () => {
    localStorage.setItem(BOARD_MODE_KEY, 'edit');
    const container = await mountReady();
    expect(paletteEl(container)).toBeTruthy();

    const [viewButton] = modeButtons(container);
    await act(async () => {
      viewButton.click();
    });

    expect(paletteEl(container)).toBeNull();
  });

  it('clicking a swatch inserts one standard-size, opaque, correctly-coloured sticky centred on the viewport, and switches the active tool to selection', async () => {
    localStorage.setItem(BOARD_MODE_KEY, 'edit');
    const container = await mountReady();

    const palette = paletteEl(container);
    const swatches = Array.from(palette?.querySelectorAll('button') ?? []) as HTMLButtonElement[];
    const pinkIndex = STICKY_NOTE_COLORS.findIndex((c) => c.id === 'pink');
    // Mount itself already drives a few harmless updateScene calls (e.g. the
    // collaborators effect, with an empty peers list) — cleared here so the
    // count below is unambiguously "how many times did THIS click insert".
    state.fakeApi.updateScene.mockClear();
    await act(async () => {
      swatches[pinkIndex].click();
    });

    expect(state.fakeApi.setActiveTool).toHaveBeenCalledWith({ type: 'selection' });
    expect(state.fakeApi.updateScene).toHaveBeenCalledTimes(1);

    const { elements, appState } = state.fakeApi.updateScene.mock.calls[0][0] as {
      elements: Array<{ id: string; type: string; width: number; height: number; x: number; y: number; backgroundColor: string }>;
      appState: { selectedElementIds: Record<string, boolean> };
    };

    const inserted = elements.at(-1);
    // The new note is the ONLY selection: a note left selected by an earlier insert would otherwise have its own text opened (boardStickyEdit.ts).
    expect(appState.selectedElementIds).toEqual({ [inserted!.id]: true });
    expect(inserted?.type).toBe('rectangle');
    expect(inserted?.width).toBe(STICKY_NOTE_SIZE);
    expect(inserted?.height).toBe(STICKY_NOTE_SIZE);
    expect(inserted?.backgroundColor).toBe(STICKY_NOTE_COLORS[pinkIndex].value);
    // Viewport is 800x600 at 100% zoom, un-scrolled (see fakeApi.getAppState) — centre is (400, 300).
    expect(inserted?.x).toBe(400 - STICKY_NOTE_SIZE / 2);
    expect(inserted?.y).toBe(300 - STICKY_NOTE_SIZE / 2);
  });
});
