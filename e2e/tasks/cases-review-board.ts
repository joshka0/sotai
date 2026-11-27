// Findings of the cross-family review (R1, R4, R6): board moves with no etag, typed values, typed columns.
import assert from 'node:assert/strict';
import { type World, until, marker } from './client.ts';
import { type Case } from './evidence.ts';
import { as, boardFixture, boardYaml, NONE, workspace } from './fixtures.ts';

export function reviewBoardCases(w: World): Case[] {
  /** A whiteboard page in `Tasks/`: its properties live in a sidecar that does not exist yet, so its etag is null. */
  const whiteboard = async (space: { slug: string }, title: string) =>
    String(w.ok(await w.setup('/api/pages', 'POST', { space: space.slug, parentPath: 'Tasks', title, kind: 'board' }, { cookie: w.admin.cookie }), 'create whiteboard').id);

  const tableYaml = ['filters:', '  and:', '    - \'file.inFolder("Tasks")\'', 'views:', '  - type: table', '    name: Table', '    order: [file.name, note.state]', ''].join('\n');
  const priorityOf = async (page: string) => (await w.propsOk(page, as(w.admin))).properties.priority;

  return [
    { id: 'T07', name: 'T07_card_move_from_no_value_keeps_a_property_another_user_adds_between_the_read_and_the_write', browser: true, run: async () => {
      const space = await workspace(w);
      const page = await whiteboard(space, 'Sketch the new login flow');
      const base = await w.makeBase(space, `Board ${marker('b')}`, boardYaml({ columns: '[Todo, Doing]' }));
      assert.equal((await w.propsOk(page, as(w.admin))).etag, null, 'precondition: the page has no properties file, so its etag is null');
      const ui = w.ui!;
      const browser = await ui.page(w.admin);
      await ui.board(browser, space.slug, base);
      assert.ok((await ui.columns(browser)).find((c) => c.label === 'No value')?.ids.includes(page), 'precondition: the card is in No value');
      let raced = false;
      await browser.route(new RegExp(`/api/pages/${page}/properties$`), async (route) => {
        if (route.request().method() === 'PUT' && !raced) {
          raced = true;
          w.ok(await w.http(`/api/pages/${page}/properties`, 'PUT', { properties: { priority: 5 }, etag: null }, as(w.admin)), 'another user adds priority');
        }

        await route.continue();
      });
      await ui.drag(browser, page, 'Doing');
      await until(async () => raced, 15_000, 'the drag sent its write');
      await browser.waitForTimeout(2500);
      assert.equal(await priorityOf(page), 5, "the property the other user added is gone: the move overwrote it (or the board must refuse the move and reload)");
      await ui.shot(browser, 'review-r1-board');
    } },

    { id: 'T07', name: 'T07_cell_edit_on_a_page_with_no_etag_keeps_a_property_another_user_adds_between_the_read_and_the_write', browser: true, run: async () => {
      const space = await workspace(w);
      const page = await whiteboard(space, 'Sketch the new login flow');
      const table = await w.makeBase(space, `Table ${marker('b')}`, tableYaml);
      const ui = w.ui!;
      const browser = await ui.page(w.admin);
      await browser.goto(ui.pageUrl(space.slug, table));
      await browser.getByRole('button', { name: 'Edit', exact: true }).click();
      const cell = browser.getByRole('row', { name: /Sketch the new login flow/ }).getByRole('cell').nth(1);
      let raced = false;
      await browser.route(new RegExp(`/api/pages/${page}/properties$`), async (route) => {
        if (route.request().method() === 'PUT' && !raced) {
          raced = true;
          w.ok(await w.http(`/api/pages/${page}/properties`, 'PUT', { properties: { priority: 5 }, etag: null }, as(w.admin)), 'another user adds priority');
        }

        await route.continue();
      });
      await cell.click();
      await browser.keyboard.type('Doing');
      await browser.keyboard.press('Enter');
      await until(async () => raced, 15_000, 'the cell edit sent its write');
      await browser.waitForTimeout(2500);
      assert.equal(await priorityOf(page), 5, 'the property the other user added is gone: the cell edit overwrote it (or the base must refuse the edit and reload)');
    } },

    { id: 'T08', name: 'T08_moving_the_string_one_card_of_a_list_keeps_the_numeric_one', browser: true, run: async () => {
      const { space, ids, base } = await boardFixture(w, { 'Mixed values': { areas: [1, '1', 'keep'] } }, boardYaml({ groupBy: 'note.areas', columns: '[done]' }));
      const page = ids['Mixed values'];
      assert.deepEqual((await w.frontMatter(page)).areas, [1, '1', 'keep'], 'precondition: the file holds the number 1 and the string "1"');
      const groups = w.ok(await w.query(base, as(w.admin)), 'query').groups as Array<{ key: { t: string; v: unknown } | null }>;
      const textOne = groups.findIndex((g) => g.key?.t === 'text' && g.key.v === '1');
      const numberOne = groups.findIndex((g) => g.key?.t === 'number' && g.key.v === 1);
      const done = groups.findIndex((g) => g.key?.v === 'done');
      assert.ok(textOne >= 0 && numberOne >= 0 && textOne !== numberOne, 'precondition: the board has one column for the number 1 and one for the string "1"');
      const ui = w.ui!;
      const browser = await ui.page(w.admin);
      await ui.board(browser, space.slug, base);
      await ui.drag(browser, page, done, textOne);
      await until(async () => JSON.stringify((await w.frontMatter(page)).areas).includes('done'), 15_000, 'the move is written');
      assert.deepEqual((await w.frontMatter(page)).areas, [1, 'done', 'keep'], 'only the string "1" is replaced; the number 1 stays');
    } },

    { id: 'T08', name: 'T08_card_in_no_value_whose_list_holds_only_null_can_be_moved', browser: true, run: async () => {
      const { space, ids, base } = await boardFixture(w, { 'Null list': { areas: [null] }, 'Other': { areas: ['keep'] } }, boardYaml({ groupBy: 'note.areas', columns: '[done]' }));
      const page = ids['Null list'];
      const ui = w.ui!;
      const browser = await ui.page(w.admin);
      await ui.board(browser, space.slug, base);
      assert.ok((await ui.columns(browser)).find((c) => c.label === 'No value')?.ids.includes(page), 'precondition: the card is in No value');
      await ui.drag(browser, page, 'done');
      await browser.waitForTimeout(3000);
      assert.ok(JSON.stringify((await w.frontMatter(page)).areas).includes('done'), `the card was not moved: the file holds ${JSON.stringify((await w.frontMatter(page)).areas)}${(await browser.getByRole('alert').count()) ? ` and the board says "${await browser.getByRole('alert').first().innerText()}"` : ''}`);
    } },

    { id: 'T08', name: 'T08_card_in_no_value_whose_list_holds_only_an_empty_string_can_be_moved', browser: true, run: async () => {
      const { space, ids, base } = await boardFixture(w, { 'Blank list': { areas: [''] }, 'Other': { areas: ['keep'] } }, boardYaml({ groupBy: 'note.areas', columns: '[done]' }));
      const page = ids['Blank list'];
      const ui = w.ui!;
      const browser = await ui.page(w.admin);
      await ui.board(browser, space.slug, base);
      assert.ok((await ui.columns(browser)).find((c) => c.label === 'No value')?.ids.includes(page), 'precondition: the card is in No value');
      await ui.drag(browser, page, 'done');
      await browser.waitForTimeout(3000);
      assert.ok(JSON.stringify((await w.frontMatter(page)).areas).includes('done'), `the card was not moved: the file holds ${JSON.stringify((await w.frontMatter(page)).areas)}${(await browser.getByRole('alert').count()) ? ` and the board says "${await browser.getByRole('alert').first().innerText()}"` : ''}`);
    } },

    { id: 'T03', name: 'T03_editing_board_columns_in_the_visual_editor_keeps_no_value_in_place_and_numbers_as_numbers', browser: true, run: async () => {
      const source = ['filters:', '  and:', '    - \'file.inFolder("Tasks")\'', 'views:', '  - type: board', '    name: Board', '    groupBy:', '      property: note.state', '      direction: ASC', '    columns: [null, Todo, 3]', ''].join('\n');
      const { space, base } = await boardFixture(w, { 'Fix login redirect': { state: 'Todo' }, 'Draft the changelog': {} }, source);
      const before = (await w.board(base, as(w.admin))).map((c) => c.label);
      assert.equal(before[0], NONE, 'precondition: No value is the first column');
      const ui = w.ui!;
      const browser = await ui.page(w.admin);
      await browser.goto(ui.pageUrl(space.slug, base));
      await browser.getByRole('button', { name: 'Configure' }).click();
      const field = browser.getByLabel('Board columns');
      await field.waitFor({ timeout: 15_000 });
      await field.click();
      await browser.keyboard.press('End');
      await browser.keyboard.type(', Doing');
      await browser.getByRole('button', { name: 'Save', exact: true }).click();
      await browser.waitForTimeout(2500);
      const saved = w.ok(await w.http(`/api/pages/${base}/base/source`, 'GET', undefined, as(w.admin)), 'source');
      assert.deepEqual(saved.config.views[0].columns, [null, 'Todo', 3, 'Doing'], 'the saved columns keep null and the number 3, and add Doing');
      assert.ok(!(await w.board(base, as(w.admin))).some((c) => c.label === 'null'), 'no column is named "null"');
      assert.equal((await w.board(base, as(w.admin)))[0].label, NONE, 'No value keeps its place');
      await ui.shot(browser, 'review-r6-columns');
    } },
  ];
}
