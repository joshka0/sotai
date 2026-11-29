// Scene tests for what a person and a screen reader get from the native table height handle and the add-row line (docs/tables/grid-height-failure-list.md).
import { describe, expect, test } from 'vitest';
import {
  Command,
  Mount,
  click,
  doubleClick,
  expect as check,
  expectHandled,
  expectIgnored,
  findAll,
  given,
  keydown,
  role,
  scene,
  tap,
  textContent,
} from 'foldkit/scene';
import { IDENTITY, KEY, PAGE, VIEW, attribute, grid, gridScene, makeDoc, mounts, px, readyModel, style, t } from './acceptance.steps';
import { CreateRows } from './command';
import { GridEvents, TableRoom } from './events';
import { HeightDragEvents } from './gridHeight';
import { SaveGridHeight, base, send } from './gridHeight.steps';
import { Message } from './message';

type Sim = Parameters<Parameters<typeof tap>[0]>[0];

const handle = (sim: Sim) => findAll(sim.html, '[role="separator"]');

const line = (sim: Sim) => findAll(sim.html, '.fk-grid__add-row');

const labelsIn = (sim: Sim, within: string) => findAll(sim.html, `${within} button`).map((node) => attribute(node, 'aria-label'));

const show = (model: ReturnType<typeof base>, inspect: (sim: Sim) => void) => scene(gridScene, given(model), mounts(), tap(inspect));

const separator = role('separator', { name: t('grid.resizeHeight') });

const withHeight = (height: number | null) => send(base(), Message.LoadedGridHeight({ height }));

describe('the height handle', () => {
  test('H17 the handle takes keyboard focus and has an accessible name, a range and the current height', () => {
    show(withHeight(500), (sim) => {
      const [node] = handle(sim);
      expect((node.data?.props as { tabIndex?: number } | undefined)?.tabIndex).toBe(0);
      expect(attribute(node, 'aria-label')).toBe('Drag to resize the table. Double-click to fit the page.');
      expect(attribute(node, 'aria-orientation')).toBe('horizontal');
      expect([attribute(node, 'aria-valuemin'), attribute(node, 'aria-valuemax'), attribute(node, 'aria-valuenow')]).toEqual(['156', '4000', '500']);
    });
    show(base(), (sim) => expect(attribute(handle(sim)[0], 'aria-valuenow')).toBeUndefined());
  });

  test('H21 a viewer has the handle too', () => {
    show(base({ canEdit: false }), (sim) => expect(handle(sim)).toHaveLength(1));
  });

  test('H06 the grid is as tall as the height set, and fills the page when none is set', () => {
    show(withHeight(500), (sim) => {
      expect(style(grid(sim), 'height')).toBe('500px');
      expect(style(grid(sim), 'flex')).toBe('none');
    });
    show(base(), (sim) => {
      expect(style(grid(sim), 'height')).toBe('auto');
      expect(style(grid(sim), 'flex')).toBe('1 1 0px');
    });
  });

  test('H14 a double-click on the handle returns the grid to filling the page', () => {
    scene(
      gridScene,
      given(withHeight(500)),
      mounts(),
      doubleClick(separator),
      Command.resolveAll([SaveGridHeight, Message.Completed()]),
      tap((sim) => {
        expect(style(grid(sim), 'height')).toBe('auto');
        expect(attribute(handle(sim)[0], 'aria-valuenow')).toBeUndefined();
      }),
    );
  });

  test('H19/H20 arrow keys change the height, Enter and Escape fit the page, and Tab is left to the browser', () => {
    scene(
      gridScene,
      given(withHeight(500)),
      mounts(),
      keydown(separator, 'ArrowDown'),
      expectHandled(),
      Command.resolveAll([SaveGridHeight, Message.Completed()]),
      tap((sim) => expect(style(grid(sim), 'height')).toBe('524px')),
      keydown(separator, 'Escape'),
      expectHandled(),
      Command.resolveAll([SaveGridHeight, Message.Completed()]),
      tap((sim) => expect(style(grid(sim), 'height')).toBe('auto')),
    );
    scene(
      gridScene,
      given(withHeight(500)),
      mounts(),
      keydown(separator, 'Enter'),
      expectHandled(),
      Command.resolveAll([SaveGridHeight, Message.Completed()]),
      tap((sim) => expect(style(grid(sim), 'height')).toBe('auto')),
    );
    scene(
      gridScene,
      given(withHeight(500)),
      mounts(),
      keydown(separator, 'Tab'),
      expectIgnored(),
      tap((sim) => expect(style(grid(sim), 'height')).toBe('500px')),
    );
  });

  test('H13 the drag ends with the pointer: the pointer overlay and its listeners go when the button is released or the drag is cancelled', () => {
    const dragging = send(base(), Message.StartedHeightDrag({ y: 400 }), Message.MovedHeightDrag({ y: 450 }));

    for (const done of [Message.EndedHeightDrag(), Message.CancelledHeightDrag()]) {
      scene(
        gridScene,
        given(dragging),
        tap((sim) => expect(findAll(sim.html, '.cursor-row-resize.fixed')).toHaveLength(1)),
        Mount.resolveAll(
          [TableRoom({ key: KEY, pageId: PAGE, identity: IDENTITY }), Message.Completed()],
          [GridEvents(), Message.Completed()],
          [HeightDragEvents(), done],
        ),
        Command.resolveAll([SaveGridHeight, Message.Completed()]),
        Mount.expectEnded(HeightDragEvents),
        tap((sim) => {
          expect(findAll(sim.html, '.cursor-row-resize.fixed')).toHaveLength(0);
        }),
      );
    }

    show(base(), (sim) => expect(findAll(sim.html, '.cursor-row-resize.fixed')).toHaveLength(0));
  });
});

describe('the add-row line', () => {
  test('A03 the line sits inside the grid, so a dragged height holds the rows and the line together', () => {
    show(withHeight(300), (sim) => {
      expect(line(sim)).toHaveLength(1);
      expect(findAll(grid(sim), '.fk-grid__add-row')).toHaveLength(1);
      expect(style(grid(sim), 'height')).toBe('300px');
      expect(px(line(sim)[0], 'height')).toBe(36);
    });
  });

  test('A04 a viewer sees no line, no Add row and no Add column, and the body keeps no room for them', () => {
    const bodyHeight = (model: ReturnType<typeof base>) => {
      let height = 0;
      show(model, (sim) => {
        height = px(findAll(sim.html, '[data-grid-scroller] div')[0], 'height');
      });

      return height;
    };

    expect(bodyHeight(base())).toBe(bodyHeight(base({ canEdit: false })) + 36);
    show(base({ canEdit: false }), (sim) => {
      expect(line(sim)).toHaveLength(0);
      expect(findAll(sim.html, 'button').map((node) => textContent(node))).not.toContain('Add row');
      expect(labelsIn(sim, '[role="grid"]')).not.toContain('Add column');
      expect(findAll(sim.html, '[data-grid-add]')).toHaveLength(0);
    });
  });

  test('A05 Add row adds exactly one row', () => {
    scene(gridScene, given(base()), mounts(), click(role('button', { name: 'Add row' })), Command.resolveAllExact([CreateRows, Message.Completed()]));
  });

  test('A06 with a sort active the Add row button is disabled and says what to do', () => {
    const sorted = readyModel(makeDoc(5, { views: [{ ...VIEW, sort: [{ column: 'qty', dir: 'desc' }] }] }));
    scene(
      gridScene,
      given(sorted),
      mounts(),
      check(role('button', { name: 'Add row' })).toBeDisabled(),
      tap((sim) => expect(attribute(findAll(line(sim)[0], 'button')[0], 'title')).toBe('Clear the sort to add a row')),
    );
    show(base(), (sim) => expect(attribute(findAll(line(sim)[0], 'button')[0], 'title')).toBeUndefined());
  });

  test('A07 the header slot shows the words Add column and is wide enough for them', () => {
    show(base(), (sim) => {
      const [slot] = findAll(sim.html, '[data-grid-add]');
      expect(textContent(slot)).toContain('Add column');
      expect(px(slot, 'width')).toBeGreaterThanOrEqual(120);
    });
  });

  test('A08 on a wide table the line is as wide as the window and still holds Add column', () => {
    const narrow = readyModel(makeDoc(30), { size: { width: 600, height: 356 } });
    show(narrow, (sim) => {
      expect(px(findAll(sim.html, '[data-grid-scroller] div')[0], 'width')).toBeGreaterThan(600);
      expect(px(line(sim)[0], 'width')).toBe(600);
      expect(labelsIn(sim, '.fk-grid__add-row')).toContain('Add column');
    });
  });
});
