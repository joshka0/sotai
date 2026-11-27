// Scene tests for the native grid's windowing and layout (GR-01 to GR-05, GR-09 to GR-11, docs/foldkit/grid-failures.md).
import { describe, expect, test } from 'vitest';
import { given, scene, tap } from 'foldkit/scene';
import { Subscription, getByRole } from 'foldkit/scene';
import { Option } from 'effect';
import { ADD_ROW_LINE_PX } from '../../../tables/gridHeight';
import { ROW_HEIGHT_PX } from '../../../tables/types';
import { Message } from './message';
import { COLUMNS, SIZE, VIEW, attribute, cells, dataRows, gridScene, headerNames, headerRow, makeDoc, mounts, px, readyModel, rowNames, style } from './acceptance.steps';
import { findAll } from 'foldkit/scene';

const TEN_THOUSAND = readyModel(makeDoc(10_000));

const ROW = ROW_HEIGHT_PX.short;

const indexOf = (row: Parameters<typeof attribute>[0]) => Number(attribute(row, 'aria-rowindex')) - 2;

describe('windowing on 10,000 rows', () => {
  test('GR-01 the DOM holds the visible rows plus overscan, never the whole table', () => {
    scene(gridScene, given(TEN_THOUSAND), mounts(), tap(sim => {
      const rows = dataRows(sim);
      expect(rows.length).toBeGreaterThanOrEqual(10);
      expect(rows.length).toBeLessThanOrEqual(60);
      expect(cells(sim, 'name').length).toBe(rows.length);
    }));
  });

  test('GR-02 the scrollable body is exactly the header plus row count times row height plus the add-row line', () => {
    scene(gridScene, given(TEN_THOUSAND), mounts(), tap(sim => {
      const body = findAll(sim.html, '[data-grid-scroller] div')[0];
      expect(px(body, 'height') - px(headerRow(sim), 'height')).toBe(10_000 * ROW + ADD_ROW_LINE_PX);
    }));
  });

  test('GR-03 a scroll to the end shows the last row with no blank band, and a scroll back shows the first', () => {
    const bodyHeight = 10_000 * ROW + 36;
    const bottom = bodyHeight - SIZE.height;

    const covered = (sim: Parameters<typeof dataRows>[0], scrollTop: number) => {
      const shown = dataRows(sim).map(row => [px(row, 'top'), px(row, 'top') + px(row, 'height')] as const).sort((a, b) => a[0] - b[0]);
      let edge = scrollTop + px(headerRow(sim), 'height');

      for (const [from, to] of shown) { if (from <= edge) edge = Math.max(edge, to); }

      return edge >= Math.min(scrollTop + SIZE.height, bodyHeight);
    };

    scene(gridScene, given(TEN_THOUSAND), mounts(),
      Subscription.emit(Message.Scrolled({ top: bottom, left: 0 })),
      tap(sim => { expect(rowNames(sim)).toContain('Task 9999'); expect(covered(sim, bottom)).toBe(true); }),
      Subscription.emit(Message.Scrolled({ top: 150_000, left: 0 })),
      tap(sim => { expect(rowNames(sim)).toContain('Task 4700'); expect(rowNames(sim)).not.toContain('Task 9999'); expect(covered(sim, 150_000)).toBe(true); }),
      Subscription.emit(Message.Scrolled({ top: 0, left: 0 })),
      tap(sim => { expect(rowNames(sim)[0]).toBe('Task 0'); expect(covered(sim, 0)).toBe(true); expect(rowNames(sim)).not.toContain('Task 9999'); }));
  });

  test('GR-05 a viewport resize recomputes the rows and the columns that render', () => {
    const tall = { width: 400, height: 36 + 32 * 80 };
    scene(gridScene, given(readyModel(makeDoc(10_000), { size: { width: 400, height: SIZE.height } })), mounts(),
      tap(sim => { expect(dataRows(sim).length).toBeLessThan(40); expect(cells(sim, 'notes')).toHaveLength(0); }),
      Subscription.emit(Message.Resized(tall)),
      tap(sim => { expect(dataRows(sim).length).toBeGreaterThanOrEqual(80); }),
      Subscription.emit(Message.Resized({ width: 1800, height: tall.height })),
      tap(sim => { expect(cells(sim, 'notes').length).toBe(dataRows(sim).length); }));
  });
});

describe('column windowing', () => {
  const narrow = (frozen: number, width: number) => readyModel(makeDoc(30, { views: [{ ...VIEW, frozen }] }), { size: { width, height: SIZE.height } });
  test('GR-04 columns outside the viewport render no cells until they scroll in', () => {
    scene(gridScene, given(narrow(0, 600)), mounts(),
      tap(sim => { expect(cells(sim, 'name').length).toBeGreaterThan(0); expect(cells(sim, 'notes')).toHaveLength(0); expect(cells(sim, 'site')).toHaveLength(0); }),
      Subscription.emit(Message.Scrolled({ top: 0, left: 1400 })),
      tap(sim => { expect(cells(sim, 'notes').length).toBeGreaterThan(0); expect(cells(sim, 'name')).toHaveLength(0); expect(cells(sim, 'qty')).toHaveLength(0); }));
  });

  test('GR-04 a frozen column keeps its cells while the columns outside the viewport render none', () => {
    scene(gridScene, given(narrow(1, 1000)), mounts(),
      Subscription.emit(Message.Scrolled({ top: 0, left: 1400 })),
      tap(sim => { expect(cells(sim, 'name').length).toBeGreaterThan(0); expect(cells(sim, 'qty')).toHaveLength(0); expect(cells(sim, 'due')).toHaveLength(0); expect(cells(sim, 'notes').length).toBeGreaterThan(0); }));
  });

  test('GR-08 below 768 px a frozen column scrolls away like the others', () => {
    scene(gridScene, given(narrow(1, 600)), mounts(),
      Subscription.emit(Message.Scrolled({ top: 0, left: 1400 })),
      tap(sim => { expect(cells(sim, 'name')).toHaveLength(0); expect(cells(sim, 'notes').length).toBeGreaterThan(0); }));
  });
});

describe('column and row sizes', () => {
  test('GR-09 a column width comes from the view, then the column, then the type default', () => {
    const columns = COLUMNS.map(column => column.id === 'qty' ? { ...column, width: 200 } : column);
    const doc = makeDoc(3, { views: [{ ...VIEW, columns: { hidden: [], order: [], width: { name: 300, qty: 90 } } }] }, columns);
    scene(gridScene, given(readyModel(doc)), mounts(), tap(sim => {
      const width = (name: string) => px(Option.getOrThrow(getByRole('columnheader', { name })(sim.html)), 'width');
      expect(width('Name')).toBe(300);
      expect(width('Quantity')).toBe(90);
      expect(width('Due')).toBe(130);
      expect(width('Notes')).toBe(240);
      expect(width('Done')).toBe(80);
      expect(width('Status')).toBe(160);
    }));
    const pinned = makeDoc(3, {}, columns);
    scene(gridScene, given(readyModel(pinned)), mounts(), tap(sim => {
      expect(px(cells(sim, 'qty')[0], 'width')).toBe(200);
    }));
  });

  test.each(['short', 'medium', 'tall'] as const)('GR-10 the view row height %s sets every row height', rowHeight => {
    scene(gridScene, given(readyModel(makeDoc(40, { views: [{ ...VIEW, rowHeight }] }))), mounts(), tap(sim => {
      const rows = dataRows(sim);
      expect(rows.length).toBeGreaterThan(0);

      for (const row of rows) expect(px(row, 'height')).toBe(ROW_HEIGHT_PX[rowHeight]);
      const second = rows.find(row => indexOf(row) === 1)!;
      expect(px(second, 'top') - px(rows.find(row => indexOf(row) === 0)!, 'top')).toBe(ROW_HEIGHT_PX[rowHeight]);
    }));
  });

  test('GR-11 the columns follow the view order and leave out the hidden ones', () => {
    const doc = makeDoc(5, { views: [{ ...VIEW, columns: { hidden: ['notes', 'site'], order: ['qty', 'name', 'status'], width: {} } }] });
    scene(gridScene, given(readyModel(doc)), mounts(), tap(sim => {
      const names = headerNames(sim);
      expect(names.slice(0, 3)).toEqual(['Quantity', 'Name', 'Status']);
      expect(names).not.toContain('Notes');
      expect(names).not.toContain('Site');
      expect(names).toHaveLength(8);
      expect(cells(sim, 'notes')).toHaveLength(0);
      expect(style(cells(sim, 'qty')[0], 'width')).not.toBe('');
    }));
  });
});
