// Fixtures and page helpers for the native table gate phase (docs/foldkit/grid-failures.md): tables made through the app's API, and what a person sees.
import { expect as check, type Locator, type Page } from '@playwright/test';
import { z } from 'zod';
import { Actor } from './api.ts';
import { Gate } from './gate.ts';

export type Table = { id: string; viewId: string };

export type Fixture = { space: string; viewer: Actor; editor: Actor; outsider: Actor; big: Table; frozen: Table };

type Column = Record<string, unknown>;

type Values = Record<string, unknown>;

export const COLUMNS: Column[] = [
  { id: 'name', name: 'Name', type: 'text' },
  { id: 'qty', name: 'Quantity', type: 'number' },
  { id: 'due', name: 'Due', type: 'date' },
  { id: 'done', name: 'Done', type: 'checkbox' },
  {
    id: 'status',
    name: 'Status',
    type: 'status',
    options: [
      { value: 'Todo', color: 'gray' },
      { value: 'Doing', color: 'blue' },
      { value: 'Done', color: 'green' },
    ],
  },
  {
    id: 'stage',
    name: 'Stage',
    type: 'select',
    allowCreate: true,
    options: [
      { value: 'Backlog', color: 'gray' },
      { value: 'Active', color: 'blue' },
    ],
  },
  {
    id: 'labels',
    name: 'Labels',
    type: 'select',
    multiple: true,
    options: [
      { value: 'bug', color: 'red' },
      { value: 'feature', color: 'green' },
    ],
  },
  { id: 'owner', name: 'Owner', type: 'user' },
  { id: 'site', name: 'Site', type: 'link' },
  { id: 'notes', name: 'Notes', type: 'longtext' },
  { id: 'starts', name: 'Starts', type: 'date', time: true },
];

/** Twenty columns for the size the contract names: the first five carry types, the rest are text. */
export const WIDE_COLUMNS: Column[] = [
  ...COLUMNS.slice(0, 5),
  ...Array.from({ length: 15 }, (_, n) => ({ id: `c${String(n + 6).padStart(2, '0')}`, name: `Column ${n + 6}`, type: 'text' })),
];

export const rowName = (n: number) => `Row ${String(n).padStart(5, '0')}`;

export const wideRow = (n: number): Values => ({
  name: rowName(n),
  qty: n,
  due: '2026-11-02',
  done: n % 2 === 0,
  status: ['Todo', 'Doing', 'Done'][n % 3],
  ...Object.fromEntries(WIDE_COLUMNS.slice(5).map((column) => [column.id as string, `${column.id}-${n}`])),
});

export const plainRow = (n: number, extra: Values = {}): Values => ({
  name: rowName(n),
  qty: n,
  due: '2026-11-02',
  done: false,
  status: 'Todo',
  stage: 'Backlog',
  labels: [],
  ...extra,
});

const snapshotSchema = z.object({
  columns: z.array(z.object({ id: z.string(), options: z.array(z.object({ value: z.string() })).optional() }).passthrough()),
  views: z.array(z.object({ id: z.string() }).passthrough()),
  rows: z.array(z.object({ id: z.string(), values: z.record(z.string(), z.unknown()) })),
});

export const snapshot = async (actor: Actor, table: { id: string }) => snapshotSchema.parse(await actor.json(`/api/tables/${table.id}`));

export async function makeTable(g: Gate, space: string, title: string, columns: Column[], rows: Values[], view?: Values): Promise<Table> {
  const id = z.string().parse((await g.admin.json('/api/pages', 'POST', { parent: space, title, kind: 'table', columns })).id);

  for (let at = 0; at < rows.length; at += 1000) await g.admin.json(`/api/tables/${id}/rows`, 'POST', { rows: rows.slice(at, at + 1000) });
  const viewId = (await snapshot(g.admin, { id })).views[0].id;

  if (view) await g.admin.json(`/api/tables/${id}/views/${viewId}`, 'PATCH', view);

  return { id, viewId };
}

/** The stored value of a cell, by row position and column id, read from the server. */
export async function storedAt(actor: Actor, table: Table, index: number, column: string) {
  return (await snapshot(actor, table)).rows[index]?.values[column];
}

/** A second saved view of a table, made through the app's API. */
export async function addView(g: Gate, table: Table, body: Values): Promise<string> {
  return z.object({ id: z.string() }).parse(await g.admin.json(`/api/tables/${table.id}/views`, 'POST', body)).id;
}

export const route = (fx: Fixture, table: Table) => `/s/${fx.space}/p/${table.id}`;

export const gridOf = (page: Page) => page.getByRole('grid', { name: 'Table', exact: true });

export const scroller = (page: Page) => page.locator('[data-grid-scroller]');

export const bodyRows = (page: Page) => page.locator('[role="row"]:not([aria-rowindex="1"])');

export const header = (page: Page) => page.locator('[role="row"][aria-rowindex="1"]');

export const cellAt = (page: Page, row: number, col: number): Locator =>
  page.locator(`[role="row"][aria-rowindex="${row + 2}"] [role="gridcell"][aria-colindex="${col + 2}"]`);

/**
 * A cell the window may not render: the grid draws only the rows and columns that fit, and how many fit depends on the page around it (sidebar, tip banner, header).
 * A cell already drawn is returned as it is. Otherwise this scrolls the grid's own scroller toward the cell until it is drawn, and centres it.
 */
export async function reveal(page: Page, row: number, col: number): Promise<Locator> {
  const cell = cellAt(page, row, col);
  const box = scroller(page);

  if ((await cell.count()) > 0) return cell;
  await box.evaluate((el, index) => {
    const first = el.querySelector('[role="row"]:not([aria-rowindex="1"])');
    const height = first ? first.getBoundingClientRect().height : 32;
    el.scrollTop = Math.max(0, index * height - el.clientHeight / 2);
  }, row);
  await settled(page);

  for (let step = 0; step < 40 && (await cell.count()) === 0; step += 1) {
    const colindexes = await page
      .locator('[data-grid-cell]')
      .evaluateAll((cells) => cells.map((cellEl) => Number(cellEl.getAttribute('aria-colindex'))).filter(Number.isFinite));

    const direction = colindexes.length > 0 && col + 2 < Math.min(...colindexes) ? -1 : 1;
    await box.evaluate((el, move) => {
      el.scrollLeft += move * el.clientWidth * 0.6;
    }, direction);
    await settled(page);
  }

  await check(cell).toBeAttached();
  await cell.evaluate((el) => {
    el.scrollIntoView({ block: 'center', inline: 'center' });
  });
  await settled(page);

  return cell;
}

export const search = (page: Page) => page.getByRole('searchbox', { name: 'Search the table', exact: true });

export const editorInput = (page: Page) => page.locator('[data-grid-editor] input');

export const openEditors = (page: Page) => page.locator('[data-grid-editor]');

/** Enter on the active cell, then wait until the editor has the focus: a key sent before that goes to the grid, not the editor. */
export const begin = async (page: Page) => {
  await page.keyboard.press('Enter');
  await check(editorInput(page)).toBeFocused();
};

export const gridFocused = (page: Page) =>
  page.evaluate(() => {
    const root = document.querySelector('[role="grid"]');

    return !!root && !!document.activeElement && root.contains(document.activeElement);
  });

/** The active cell as 0-based row and column, read from aria-activedescendant; null when no cell is announced. */
export async function active(page: Page): Promise<{ row: number; col: number } | null> {
  return page.evaluate(() => {
    const id = document.querySelector('[role="grid"]')?.getAttribute('aria-activedescendant');
    const element = id ? document.getElementById(id) : null;
    const row = element?.closest('[role="row"]')?.getAttribute('aria-rowindex');
    const col = element?.getAttribute('aria-colindex');

    return element && row && col ? { row: Number(row) - 2, col: Number(col) - 2 } : null;
  });
}

export const selectedCells = (page: Page) => page.locator('[role="gridcell"][aria-selected="true"]');

/** What the page's collaboration sockets did, from the first navigation on. */
export type Watch = { opened: number; closed: number; sent: number; errors: string[] };

export function watch(page: Page, table: Table): Watch {
  const seen: Watch = { opened: 0, closed: 0, sent: 0, errors: [] };
  page.on('websocket', (socket) => {
    if (new URL(socket.url()).pathname !== `/collab/${table.id}`) return;
    seen.opened++;
    socket.on('close', () => {
      seen.closed++;
    });
    socket.on('framesent', () => {
      seen.sent++;
    });
  });
  page.on('pageerror', (error) => {
    seen.errors.push(String(error));
  });

  return seen;
}

export async function open(g: Gate, page: Page, fx: Fixture, table: Table) {
  await g.browser.goto(page, route(fx, table));
  await check(gridOf(page)).toBeVisible({ timeout: 60_000 });
  await check(bodyRows(page).first()).toBeVisible({ timeout: 30_000 });
}

/** A signed-in browser for one actor. Clipboard access is granted on request, as a person would at the permission prompt. */
export async function session<T>(
  g: Gate,
  actor: Actor,
  run: (page: Page) => Promise<T>,
  options: { clipboard?: boolean; viewport?: { width: number; height: number } } = {},
) {
  const context = await g.browser.context(actor);

  if (options.clipboard) await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: g.stack.base });
  const page = await context.newPage();

  if (options.viewport) await page.setViewportSize(options.viewport);

  try {
    return await run(page);
  } catch (error) {
    await g.browser.shot(page, 'failure');
    throw error;
  } finally {
    await context.close();
  }
}

export const clipboardText = (page: Page) => page.evaluate(() => navigator.clipboard.readText());

export const writeClipboard = (page: Page, text: string) => page.evaluate((value) => navigator.clipboard.writeText(value), text);

/** How many whole body rows fit under the header: what a Page Down must move by. */
export const visibleRowCount = (page: Page) =>
  page.evaluate(() => {
    const box = document.querySelector('[data-grid-scroller]');
    const head = document.querySelector('[role="row"][aria-rowindex="1"]');
    const row = document.querySelector('[role="row"][aria-rowindex="2"]');

    return box && head && row ? Math.floor((box.clientHeight - head.getBoundingClientRect().height) / row.getBoundingClientRect().height) : 0;
  });

/** Gaps in the rows that cover the area under the header: the blank band a bad window leaves. */
export const blankBand = (page: Page) =>
  page.evaluate(() => {
    const box = document.querySelector('[data-grid-scroller]')!.getBoundingClientRect();
    const top = document.querySelector('[role="row"][aria-rowindex="1"]')!.getBoundingClientRect().bottom;
    const line = document.querySelector('.fk-grid__add-row')?.getBoundingClientRect(); // the add-row line closes the grid under the last row, so it covers the band there

    const spans = [...document.querySelectorAll('[role="row"]:not([aria-rowindex="1"])')]
      .map((row) => row.getBoundingClientRect())
      .concat(line && line.top <= box.bottom ? [line] : [])
      .sort((a, b) => a.top - b.top);

    const scrollbar =
      (document.querySelector('[data-grid-scroller]') as HTMLElement).offsetHeight -
      (document.querySelector('[data-grid-scroller]') as HTMLElement).clientHeight;

    let edge = top;
    let gap = 0;

    for (const span of spans) {
      if (span.top > edge + 1) {
        gap = Math.max(gap, span.top - edge);
      }

      edge = Math.max(edge, span.bottom);
    }

    const end = box.bottom - scrollbar;

    return { gap, uncoveredAtBottom: Math.max(0, end - edge), rows: spans.length };
  });

export const settled = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((done) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            done();
          });
        });
      }),
  );
