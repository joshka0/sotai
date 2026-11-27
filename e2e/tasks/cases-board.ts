// T01-T04: what the board shows.
import assert from 'node:assert/strict';
import { as, boardFixture, boardYaml, NONE, shape, sorted } from './fixtures.ts';
import { type World, marker } from './client.ts';
import { type Case } from './evidence.ts';

export function boardLayoutCases(w: World): Case[] {
  const fixture = (tasks: Record<string, Record<string, unknown>>, yamlText?: string) => boardFixture(w, tasks, yamlText);

  return [
    { id: 'T01', name: 'T01_each_page_shows_in_exactly_one_column_of_its_state_value_in_the_api_and_on_screen', browser: true, run: async () => {
      const { space, ids, base } = await fixture({
        'Fix login redirect': { state: 'Todo' },
        'Write onboarding guide': { state: 'Doing' },
        'Ship the beta': { state: 'Done' },
        'Review pricing page': { state: 'Doing' },
        'Wait for legal sign-off': { state: 'Blocked on legal' },
        'Rotate signing keys': { state: 'Todo' },
      });

      const expected = [
        ['Blocked on legal', ['Wait for legal sign-off']],
        ['Doing', ['Review pricing page', 'Write onboarding guide']],
        ['Done', ['Ship the beta']],
        ['Todo', ['Fix login redirect', 'Rotate signing keys']],
      ] as const;

      const board = await w.board(base, as(w.admin));
      assert.deepEqual(shape(board), expected.map(([label, titles]) => [label, sorted([...titles])]), 'columns by state value, each page once');
      assert.deepEqual(board.map((c) => c.count), [1, 2, 1, 2], 'the count of a column is the number of its cards');
      const answer = w.ok(await w.query(base, as(w.admin)), 'query');
      assert.equal(answer.layout, 'board');
      assert.equal(answer.total, 6, 'six pages match, none is dropped');
      // The same, on screen, for the card ids.
      const ui = w.ui!;
      const page = await ui.page(w.admin);
      await ui.board(page, space.slug, base);
      const columns = await ui.columns(page);
      const idsOf = (titles: readonly string[]) => sorted(titles.map((t) => ids[t]));
      assert.deepEqual(columns.map((c) => [c.label, sorted(c.ids)]), expected.map(([label, titles]) => [label, idsOf(titles)]), 'the columns on screen hold the same cards, each once');
      await ui.shot(page, 't01-board');
      // Descending direction reverses the columns.
      const desc = await w.makeBase(space, `Board desc ${marker('b')}`, boardYaml({ direction: 'DESC' }));
      assert.deepEqual((await w.board(desc, as(w.admin))).map((c) => c.label), ['Todo', 'Done', 'Doing', 'Blocked on legal']);
    } },

    { id: 'T02', name: 'T02_pages_without_the_group_property_or_with_an_empty_one_are_in_the_no_value_column', browser: true, run: async () => {
      const { space, ids, base } = await fixture({
        'Plan the offsite': { state: 'Todo' },
        'Draft the changelog': {},
        'Collect interview notes': { priority: 2 },
        'Empty state key': { state: '' },
        'Null state key': { state: null },
      });

      const board = await w.board(base, as(w.admin));
      assert.deepEqual(shape(board), [
        ['Todo', ['Plan the offsite']],
        [NONE, sorted(['Draft the changelog', 'Collect interview notes', 'Empty state key', 'Null state key'])],
      ], 'pages without a usable state are in the No value column, last');
      assert.equal(board.at(-1)!.count, 4);
      const ui = w.ui!;
      const page = await ui.page(w.admin);
      await ui.board(page, space.slug, base);
      const columns = await ui.columns(page);
      assert.deepEqual(columns.map((c) => c.label), ['Todo', 'No value'], 'the column that holds them is labelled No value');
      assert.deepEqual(sorted(columns[1].ids), sorted(['Draft the changelog', 'Collect interview notes', 'Empty state key', 'Null state key'].map((t) => ids[t])));
      await ui.shot(page, 't02-no-value');
    } },

    { id: 'T03', name: 'T03_columns_list_fixes_the_order_and_shows_listed_empty_columns', browser: true, run: async () => {
      const tasks = {
        'Fix login redirect': { state: 'Todo' },
        'Write onboarding guide': { state: 'Doing' },
        'Ship the beta': { state: 'Done' },
        'Draft the changelog': {},
      };

      const { space, base } = await fixture(tasks, boardYaml({ columns: '[Done, Todo, Blocked]' }));
      const board = await w.board(base, as(w.admin));
      assert.deepEqual(board.map((c) => c.label), ['Done', 'Todo', 'Blocked', 'Doing', NONE], 'listed columns first in the listed order, the empty one included; the rest by value; No value last');
      assert.deepEqual(board.map((c) => c.count), [1, 1, 0, 1, 1]);
      assert.deepEqual(board[2].titles, [], 'the listed column Blocked is empty and still shown');
      // null in the list places the No value column.
      const placed = await w.makeBase(space, `Board null ${marker('b')}`, boardYaml({ columns: '[Todo, null, Done]' }));
      assert.deepEqual((await w.board(placed, as(w.admin))).map((c) => c.label), ['Todo', NONE, 'Done', 'Doing'], 'null in columns places the No value column');
      const ui = w.ui!;
      const page = await ui.page(w.admin);
      await ui.board(page, space.slug, base);
      const columns = await ui.columns(page);
      assert.deepEqual(columns.map((c) => c.label), ['Done', 'Todo', 'Blocked', 'Doing', 'No value']);
      assert.ok(await page.locator('[data-board-column="Blocked"]').getByText('No pages').isVisible(), 'the empty listed column says it has no pages');
      await ui.shot(page, 't03-columns');
    } },

    { id: 'T04', name: 'T04_page_the_user_cannot_read_is_not_a_card_not_in_a_count_and_not_a_column', run: async () => {
      const { space, ids, base } = await fixture({
        'Fix login redirect': { state: 'Todo' },
        'Ship the beta': { state: 'Done' },
        'Salary review for the platform team': { state: 'Todo' },
        'Acquisition due diligence': { state: 'Confidential stage' },
      });

      const rita = await w.member(space, 'rita', 'viewer');
      await w.restrict(ids['Salary review for the platform team']);
      await w.restrict(ids['Acquisition due diligence']);
      const adminBoard = await w.board(base, as(w.admin));
      assert.deepEqual(shape(adminBoard), [['Confidential stage', ['Acquisition due diligence']], ['Done', ['Ship the beta']], ['Todo', ['Fix login redirect', 'Salary review for the platform team']]], 'control: the admin sees every page');
      const wire = await w.query(base, as(rita));
      const board = await w.board(base, as(rita));
      assert.deepEqual(shape(board), [['Done', ['Ship the beta']], ['Todo', ['Fix login redirect']]], 'Rita sees only the pages she may read');
      assert.deepEqual(board.map((c) => c.count), [1, 1], 'the counts leave out the hidden pages');
      assert.equal(wire.body.total, 2);
      assert.ok(!wire.text.includes('Salary review') && !wire.text.includes('Acquisition') && !wire.text.includes('Confidential stage') && !wire.text.includes(ids['Salary review for the platform team']), 'the answer names no hidden page and no value only a hidden page holds');
    } },

  ];
}
