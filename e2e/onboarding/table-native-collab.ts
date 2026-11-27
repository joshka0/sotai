// Real-browser cases for two people on one table, undo, and the route's lifetime (GR-63 to GR-65, GR-68 to GR-71).
import assert from 'node:assert/strict';
import { expect as check, type Page } from '@playwright/test';
import { z } from 'zod';
import { Actor } from './api.ts';
import { Gate } from './gate.ts';
import { signInScreen } from './sign-in.ts';
import { followDocumentLink } from './root-observation.ts';
import { type Fixture, begin, type Table, COLUMNS, active, bodyRows, cellAt, editorInput, makeTable, open, openEditors, plainRow, route, scroller, selectedCells, session, snapshot, storedAt, watch } from './table-native-fixture.ts';

const make = (g: Gate, fx: Fixture, title: string, prefix: string) => makeTable(g, fx.space, title, COLUMNS, Array.from({ length: 40 }, (_, n) => plainRow(n, { name: `${prefix} ${n}` })));

async function typeInto(page: Page, row: number, text: string) {
  await cellAt(page, row, 0).click(); await page.keyboard.press('Enter'); await editorInput(page).fill(text); await page.keyboard.press('Enter');
}

const navigate = async (page: Page, url: string) => (await followDocumentLink(page, url)).evaluate(el => { if (el instanceof HTMLAnchorElement) el.click(); });

export function nativeTableCollab(g: Gate, fixture: () => Fixture) {
  g.test('A5', 'GR-63 a change by another person appears without a reload and keeps the scroll, the active cell and the range', async () => {
    const fx = fixture(); const table = await make(g, fx, 'Native collaboration', 'Task');
    await session(g, g.admin, async mine => session(g, fx.editor, async theirs => {
      await open(g, mine, fx, table); await open(g, theirs, fx, table);
      await scroller(mine).evaluate(el => { el.scrollTop = 160; }); await cellAt(mine, 10, 0).click(); await mine.keyboard.press('Shift+ArrowDown'); await check(selectedCells(mine)).toHaveCount(2);
      const top = await scroller(mine).evaluate(el => el.scrollTop);
      await typeInto(theirs, 12, 'From the editor');
      await check(cellAt(mine, 12, 0)).toHaveText('From the editor', { timeout: 20_000 });
      assert.equal(await scroller(mine).evaluate(el => el.scrollTop), top, 'a remote change reset the scroll');
      assert.deepEqual(await active(mine), { row: 10, col: 0 }); await check(selectedCells(mine)).toHaveCount(2);
      await g.browser.shot(mine, 'native-table-remote-change');
    }));
  });

  g.test('A5', 'GR-64/65 Ctrl or Cmd+Z undoes this person\'s last change and not another person\'s, Shift redoes it, and neither acts during an edit', async () => {
    const fx = fixture(); const table = await make(g, fx, 'Native undo', 'Task');
    await session(g, g.admin, async mine => session(g, fx.editor, async theirs => {
      await open(g, mine, fx, table); await open(g, theirs, fx, table);
      await typeInto(mine, 2, 'Mine'); await check.poll(() => storedAt(g.admin, table, 2, 'name'), { timeout: 15_000 }).toBe('Mine');
      await typeInto(theirs, 6, 'Theirs'); await check.poll(() => storedAt(g.admin, table, 6, 'name'), { timeout: 15_000 }).toBe('Theirs');
      await check(cellAt(mine, 6, 0)).toHaveText('Theirs', { timeout: 20_000 });
      await mine.keyboard.press('ControlOrMeta+z');
      await check.poll(() => storedAt(g.admin, table, 2, 'name'), { timeout: 15_000, message: 'undo did not revert my change' }).toBe('Task 2');
      assert.equal(await storedAt(g.admin, table, 6, 'name'), 'Theirs', 'undo reverted another person\'s change');
      await mine.keyboard.press('ControlOrMeta+Shift+z'); await check.poll(() => storedAt(g.admin, table, 2, 'name'), { timeout: 15_000 }).toBe('Mine');
      await cellAt(mine, 3, 0).click(); await begin(mine); await mine.keyboard.press('ControlOrMeta+z'); await mine.waitForTimeout(800);
      assert.equal(await storedAt(g.admin, table, 2, 'name'), 'Mine', 'undo acted during an edit'); await check(openEditors(mine)).toHaveCount(1);
      await mine.keyboard.press('Escape'); await mine.keyboard.press('ControlOrMeta+Shift+z'); await mine.waitForTimeout(500);
      assert.equal(await storedAt(g.admin, table, 6, 'name'), 'Theirs');
    }));
  });

  g.test('A5', 'GR-68/70 leaving the route closes its socket, moving to another table shows none of the first and resets the grid, and a late update cannot reach it', async () => {
    const fx = fixture(); const first = await make(g, fx, 'Native alpha table', 'Alpha'); const second = await make(g, fx, 'Native beta table', 'Beta');
    await session(g, g.admin, async page => {
      const one = watch(page, first); const two = watch(page, second); await open(g, page, fx, first);
      await check(cellAt(page, 0, 0)).toHaveText('Alpha 0'); await scroller(page).evaluate(el => { el.scrollTop = 200; }); await cellAt(page, 9, 2).click(); await check.poll(() => active(page)).toEqual({ row: 9, col: 2 });
      await page.getByRole('checkbox', { name: 'Select row', exact: true }).nth(1).click(); await check(page.getByRole('checkbox', { name: 'Select row', exact: true, checked: true })).toHaveCount(1);
      await navigate(page, route(fx, second));
      await check(cellAt(page, 0, 0)).toHaveText('Beta 0', { timeout: 20_000 }); await check.poll(() => one.closed, { timeout: 10_000 }).toBe(1);
      assert.equal(await page.getByText(/Alpha \d+/).count(), 0, 'a row of the first table is on the second');
      assert.equal(await scroller(page).evaluate(el => el.scrollTop), 0, 'scroll was kept'); assert.equal(await active(page), null, 'the active cell was kept');
      await check(selectedCells(page)).toHaveCount(0); await check(page.getByRole('checkbox', { name: 'Select row', checked: true })).toHaveCount(0);
      assert.deepEqual([one.opened, one.closed, two.opened, two.closed], [1, 1, 1, 0]);
      await g.admin.json(`/api/tables/${first.id}/rows`, 'POST', { rows: [plainRow(99, { name: 'LATE-ALPHA' })] }); await page.waitForTimeout(1500);
      assert.equal(await page.getByText('LATE-ALPHA').count(), 0, 'a late update reached the next page'); assert.equal(one.opened, 1, 'the first socket came back');
      await navigate(page, `/s/${fx.space}`); await check(bodyRows(page)).toHaveCount(0, { timeout: 15_000 }); await check.poll(() => two.closed, { timeout: 10_000 }).toBe(1);
      assert.deepEqual([...one.errors, ...two.errors], []);
    });
  });

  g.notRun('A5', 'GR-68 the Y.Doc is destroyed and every listener removed on leaving', 'No browser surface shows a destroyed Y.Doc or a listener count; the socket close and the absence of late updates are checked above.', async () => undefined);

  g.test('A5', 'GR-69 a session end withdraws every row from the DOM and closes the socket', async () => {
    const fx = fixture(); const table = await make(g, fx, 'Native session end', 'Task');
    // Its own session: signing out must not end the shared admin session the later cases use.
    const own = await g.http.signIn(g.admin.email); assert.equal(own.status, 200);
    const mine = new Actor(g.http, g.http.cookieOf(own.headers), g.admin.email, g.admin.id);
    await session(g, mine, async page => {
      const w = watch(page, table); await open(g, page, fx, table);
      const reply = await page.request.post(g.browser.url('/api/auth/sign-out'), { data: {}, headers: { Origin: g.stack.base } }); assert.equal(reply.status(), 200);
      await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await check(signInScreen(page)).toBeVisible();
      await check(page.getByRole('row')).toHaveCount(0); await check(page.getByRole('grid')).toHaveCount(0); await check.poll(() => w.closed, { timeout: 10_000 }).toBe(1);
      assert.deepEqual(w.errors, []);
    });
  });

  g.test('A5', 'GR-71/TP-169 a table the person cannot read, or that does not exist, shows no rows and opens no table socket', async () => {
    const fx = fixture(); const table = await make(g, fx, 'Native private table', 'Secret');

    const attempt = async (actor: typeof fx.outsider, id: string) => session(g, actor, async page => {
      const sockets: string[] = []; page.on('websocket', socket => { if (new URL(socket.url()).pathname === `/collab/${id}`) sockets.push(socket.url()); });
      await g.browser.goto(page, `/s/${fx.space}/p/${id}`); await page.waitForTimeout(2500);
      assert.deepEqual(sockets, [], 'a socket opened'); await check(page.getByRole('grid')).toHaveCount(0);
      assert.equal(await page.getByText('Secret').count(), 0, 'a row leaked');
    });

    await attempt(fx.outsider, table.id);
    await attempt(g.admin, 'no-such-table-page');
    assert.equal((await snapshot(g.admin, table)).rows.length, 40);
  });
}
