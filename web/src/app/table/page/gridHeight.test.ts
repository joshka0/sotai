// @vitest-environment jsdom
// Update-level tests for dragging, resetting and remembering the native table height (docs/tables/grid-height-failure-list.md H06 to H10, H13 to H16, H19, H20, H21, H22).
import { afterEach, describe, expect, test } from 'vitest';
import { GRID_HEIGHT_STEP, MAX_GRID_HEIGHT, MIN_GRID_HEIGHT } from '../../../tables/gridHeight';
import { Message } from './message';
import { OTHER_PAGE, PAGE, base, dragTo, names, opened, play, run, send } from './gridHeight.steps';

const SAVE = 'SaveNativeTableGridHeight';

const ON_SCREEN = 356; // the grid height the fixture reports: no saved height means this is what shows

afterEach(() => window.localStorage.clear());

describe('dragging the handle', () => {
  test('H06 dragging down makes the grid taller by the distance the pointer moved, and follows it back up', () => {
    const start = base();
    expect(dragTo(start, 500, 620).gridHeight).toBe(ON_SCREEN + 120);
    expect(dragTo(start, 500, 620, 560).gridHeight).toBe(ON_SCREEN + 60);
  });

  test('H07 dragging up never makes the grid shorter than the minimum, and dragging down never passes the maximum', () => {
    expect(dragTo(base(), 500, -3000).gridHeight).toBe(MIN_GRID_HEIGHT);
    expect(dragTo(base(), 500, 90_000).gridHeight).toBe(MAX_GRID_HEIGHT);
  });

  test('H08 the first drag of a table that fills the page starts from the height on screen and does not jump', () => {
    expect(base().gridHeight).toBeNull();
    expect(dragTo(base(), 500, 500).gridHeight).toBe(ON_SCREEN);
    expect(dragTo(base(), 500, 510).gridHeight).toBe(ON_SCREEN + 10);
  });

  test('H08 a table with a saved height starts its drag from that height', () => {
    const saved = send(base(), Message.LoadedGridHeight({ height: 700 }));
    expect(dragTo(saved, 500, 480).gridHeight).toBe(680);
  });

  test('H09 a click with no movement saves nothing and keeps the height', () => {
    const click = run(send(base(), Message.StartedHeightDrag({ y: 500 })), Message.EndedHeightDrag());
    expect(names(click)).toEqual([]);
    expect(click.model.gridHeight).toBeNull();
    expect(click.model.heightDrag).toBeNull();
    const still = run(dragTo(base(), 500, 500), Message.EndedHeightDrag());
    expect(names(still)).toEqual([]);
    const kept = send(base(), Message.LoadedGridHeight({ height: 700 }));
    expect(run(send(kept, Message.StartedHeightDrag({ y: 500 })), Message.EndedHeightDrag()).model.gridHeight).toBe(700);
  });

  test('H10 a cancelled drag returns to the height from before it and saves nothing', () => {
    const cancelled = run(dragTo(base(), 500, 650), Message.CancelledHeightDrag());
    expect(cancelled.model.gridHeight).toBeNull();
    expect(cancelled.model.heightDrag).toBeNull();
    expect(names(cancelled)).toEqual([]);
    const kept = send(base(), Message.LoadedGridHeight({ height: 700 }));
    expect(run(dragTo(kept, 500, 300), Message.CancelledHeightDrag()).model.gridHeight).toBe(700);
  });

  test('H13 a pointer move after the release does not change the height', () => {
    const released = send(dragTo(base(), 500, 600), Message.EndedHeightDrag());
    expect(released.gridHeight).toBe(ON_SCREEN + 100);
    expect(send(released, Message.MovedHeightDrag({ y: 900 })).gridHeight).toBe(ON_SCREEN + 100);
    expect(send(released, Message.EndedHeightDrag()).gridHeight).toBe(ON_SCREEN + 100);
  });
});

describe('resetting and remembering', () => {
  test('H14 a double-click returns the grid to filling the page', () => {
    const dragged = send(dragTo(base(), 500, 700), Message.EndedHeightDrag());
    expect(dragged.gridHeight).not.toBeNull();
    expect(run(dragged, Message.ResetGridHeight()).model.gridHeight).toBeNull();
  });

  test('H15 a dragged height is still there after the page opens again, and a reset is still there too', () => {
    const dragged = run(dragTo(base(), 500, 700), Message.EndedHeightDrag());
    expect(names(dragged)).toEqual([SAVE]);
    play(dragged);
    expect(opened().gridHeight).toBe(ON_SCREEN + 200);
    const reset = run(dragged.model, Message.ResetGridHeight());
    play(reset);
    expect(opened().gridHeight).toBeNull();
  });

  test('H16 another table of the same workbook shows its own height, not the one just set', () => {
    const dragged = run(dragTo(base(), 500, 700), Message.EndedHeightDrag());
    play(dragged);
    expect(opened(PAGE).gridHeight).toBe(ON_SCREEN + 200);
    expect(opened(OTHER_PAGE).gridHeight).toBeNull();
  });
});

describe('keys on the handle', () => {
  test('H19 Enter and Escape return to filling the page and save that', () => {
    const dragged = send(dragTo(base(), 500, 700), Message.EndedHeightDrag());

    for (const key of ['Enter', 'Escape']) {
      const step = run(dragged, Message.PressedHeightKey({ key }));
      expect(step.model.gridHeight).toBeNull();
      expect(names(step)).toEqual([SAVE]);
    }
  });

  test('H20 a key the handle does not use changes nothing and asks for nothing', () => {
    for (const key of ['Tab', 'a', 'ArrowLeft']) {
      const step = run(base(), Message.PressedHeightKey({ key }));
      expect(step.model).toEqual(base());
      expect(names(step)).toEqual([]);
    }
  });

  test('H06 an arrow key on a table that fills the page starts from the height on screen', () => {
    expect(run(base(), Message.PressedHeightKey({ key: 'ArrowDown' })).model.gridHeight).toBe(ON_SCREEN + GRID_HEIGHT_STEP);
    expect(run(base(), Message.PressedHeightKey({ key: 'ArrowUp' })).model.gridHeight).toBe(ON_SCREEN - GRID_HEIGHT_STEP);
  });
});

describe('who can drag and what it writes', () => {
  test('H21 a viewer can drag, reset and save the height', () => {
    const viewer = base({ canEdit: false });
    const dragged = run(dragTo(viewer, 500, 650), Message.EndedHeightDrag());
    expect(dragged.model.gridHeight).toBe(ON_SCREEN + 150);
    expect(names(dragged)).toEqual([SAVE]);
    expect(run(dragged.model, Message.ResetGridHeight()).model.gridHeight).toBeNull();
  });

  test('H22 a drag, a reset and a key press write nothing to the table file or to the view', () => {
    const start = base();

    const steps = [
      run(dragTo(start, 500, 650), Message.EndedHeightDrag()), run(dragTo(start, 500, 650), Message.CancelledHeightDrag()),
      run(start, Message.ResetGridHeight()), run(start, Message.PressedHeightKey({ key: 'ArrowDown' })),
    ];

    for (const step of steps) {
      expect(names(step).filter(name => name !== SAVE)).toEqual([]);
      expect(step.model.doc).toEqual(start.doc);
      expect(step.model.view).toEqual(start.view);
      expect(step.model.draft).toBeNull();
      expect(step.model.rows).toEqual(start.rows);
    }
  });
});
