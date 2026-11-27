// Scene tests for what the native grid shows: accessibility, links, loading and empty states, search, read-only chrome (GR-20, 21, 42, 53, 58, 60, 62, 66, 67).
import { describe, expect, test } from 'vitest';
import { expect as check, findAll, given, role, scene, tap, textContent, type } from 'foldkit/scene';
import { VIEW, SITE, attribute, at, cells, dataRows, grid, gridScene, makeDoc, makeRow, mounts, readyModel, rowId, t } from './acceptance.steps';
import { Message } from './message';
import { init, update } from './update';
import { TableRoom } from './events';
import { IDENTITY, KEY, PAGE } from './acceptance.steps';
import { Mount } from 'foldkit/scene';

const addRow = role('button', { name: 'Add row' });

const search = role('searchbox', { name: 'Search the table' });

describe('accessibility', () => {
  test('GR-20 the grid reports the true row and column totals, and each row and cell its own index', () => {
    scene(gridScene, given(readyModel(makeDoc(10_000))), mounts(), tap(sim => {
      const root = grid(sim);
      expect(attribute(root, 'aria-rowcount')).toBe('10001');
      expect(attribute(root, 'aria-colcount')).toBe('11');
      const indexes = dataRows(sim).map(row => Number(attribute(row, 'aria-rowindex')));
      expect(indexes[0]).toBe(2);
      expect(indexes).toEqual(indexes.map((_, offset) => 2 + offset));
      const first = dataRows(sim)[0];
      const columns = findAll(first, '[role="gridcell"]').map(cell => Number(attribute(cell, 'aria-colindex')));
      expect(columns.slice(0, 3)).toEqual([1, 2, 3]);
      expect(Math.max(...columns)).toBeLessThanOrEqual(11);
    }));
  });

  test('GR-21 the active cell is the grid\'s aria-activedescendant, and that id names that cell', () => {
    scene(gridScene, given(at(readyModel(makeDoc(50)), 3, 1)), mounts(), tap(sim => {
      const id = attribute(grid(sim), 'aria-activedescendant');
      expect(id).toBeTruthy();
      const target = findAll(sim.html, `[data-grid-cell]`).find(cell => attribute(cell, 'id') === id);
      expect(target && attribute(target, 'data-row-id')).toBe(rowId(3));
      expect(target && attribute(target, 'data-col-id')).toBe('qty');
    }));
  });
});

describe('link cells', () => {
  const linkOf = (url: string) => readyModel(makeDoc(1, { rows: [makeRow(0, { site: url })] }));
  test('GR-42 a link cell shows its label and opens an http or https address', () => {
    scene(gridScene, given(linkOf('[Design spec](https://example.com/spec)')), mounts(), tap(sim => {
      const anchors = findAll(cells(sim, 'site')[0], 'a');
      expect(anchors).toHaveLength(1);
      expect(textContent(anchors[0])).toBe('Design spec');
      expect(attribute(anchors[0], 'href')).toBe('https://example.com/spec');
      expect(attribute(anchors[0], 'rel')).toContain('noopener');
    }));
  });

  test.each(['javascript:alert(document.cookie)', 'JavaScript:alert(1)', '  javascript:alert(1)', 'data:text/html,<script>alert(1)</script>', 'vbscript:msgbox(1)', '[Click me](javascript:alert(1))', 'ftp://files.example.com/a'])(
    'GR-42 the stored value %s does not render as a link', url => {
      scene(gridScene, given(linkOf(url)), mounts(), tap(sim => {
        const cell = cells(sim, 'site')[0];
        expect(findAll(cell, 'a')).toHaveLength(0);
        expect(findAll(cell, '[href]')).toHaveLength(0);
        expect(textContent(cell).length).toBeGreaterThan(0);
      }));
    });
});

describe('loading and empty states', () => {
  const unseeded = () => {
    let model = init(KEY, PAGE, 'ops').model;
    model = update(model, Message.LoadedPage({ isTable: true, canEdit: true, mentionable: [] })).model;

    return update(model, Message.DocChanged({ doc: null, seeded: false, invalid: false })).model;
  };

  test('GR-66 the grid shows a loading state until the doc is seeded, never an empty table', () => {
    scene(gridScene, given(unseeded()), Mount.resolveAll([TableRoom({ key: KEY, pageId: PAGE, identity: IDENTITY }), Message.Completed()]), tap(sim => {
      expect(textContent(sim.html)).toContain(t('grid.loading'));
      expect(findAll(sim.html, '[role="grid"]')).toHaveLength(0);
      expect(textContent(sim.html)).not.toContain(t('grid.empty'));
      expect(textContent(sim.html)).not.toContain(t('grid.noMatches'));
    }));
  });

  test('GR-67 an empty table and an empty search result show different text, and the count shows shown and total', () => {
    expect(t('grid.empty')).not.toBe(t('grid.noMatches'));
    scene(gridScene, given(readyModel(makeDoc(0))), mounts(),
      tap(sim => { expect(textContent(sim.html)).toContain(t('grid.empty')); expect(textContent(sim.html)).not.toContain(t('grid.noMatches')); expect(textContent(sim.html)).toContain('0 of 0'); }));
    scene(gridScene, given(readyModel(makeDoc(25))), mounts(),
      type(search, 'zzz-no-such-task'),
      tap(sim => { expect(textContent(sim.html)).toContain(t('grid.noMatches')); expect(textContent(sim.html)).not.toContain(t('grid.empty')); expect(textContent(sim.html)).toContain('0 of 25'); }));
  });

  test('GR-62 the search box filters the rows, highlights what matched, and shows shown of total', () => {
    scene(gridScene, given(readyModel(makeDoc(120))), mounts(),
      type(search, 'task 11'),
      tap(sim => {
        expect(textContent(sim.html)).toContain('11 of 120');
        const names = cells(sim, 'name');
        expect(names.map(textContent)).toEqual(['Task 11', ...Array.from({ length: 10 }, (_, n) => `Task 11${n}`)]);
        const marks = findAll(names[0], 'mark');
        expect(marks).toHaveLength(1);
        expect(textContent(marks[0]).toLowerCase()).toBe('task 11');
      }));
  });
});

describe('read-only chrome and Add row', () => {
  test('GR-60 Add row shows for an editor and not for a viewer, and a viewer sees the read-only state', () => {
    scene(gridScene, given(readyModel(makeDoc(5))), mounts(), check(addRow).toExist(), check(addRow).toBeEnabled());
    scene(gridScene, given(readyModel(makeDoc(5), { canEdit: false })), mounts(), check(addRow).not.toExist(),
      tap(sim => { expect(attribute(grid(sim), 'aria-readonly')).toBe('true'); expect(textContent(sim.html)).toContain(t('toolbar.readOnly')); }));
  });

  test('GR-53 Add row is disabled while a sort is active', () => {
    const sorted = makeDoc(5, { views: [{ ...VIEW, sort: [{ column: 'qty', dir: 'desc' }] }] });
    scene(gridScene, given(readyModel(sorted)), mounts(), check(addRow).toBeDisabled());
  });
});
