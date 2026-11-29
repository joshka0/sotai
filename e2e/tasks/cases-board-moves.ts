// T05-T08: moving a card.
import assert from 'node:assert/strict';
import { as, bodyOf, boardFixture, boardYaml, NONE, quiet, setBody, shape, sorted } from './fixtures.ts';
import { type World, until, marker } from './client.ts';
import { type Case } from './evidence.ts';

export function boardMoveCases(w: World): Case[] {
  const fixture = (tasks: Record<string, Record<string, unknown>>, yamlText?: string) => boardFixture(w, tasks, yamlText);

  return [
    { id: 'T05', name: 'T05_moving_a_card_writes_only_the_state_of_that_page', browser: true, run: async () => {
      const { space, ids, base } = await fixture({ 'Review pricing page': { state: 'Todo' }, 'Ship the beta': { state: 'Done' }, 'Write onboarding guide': { state: 'Doing', assignee: [] } });
      const ana = await w.member(space, 'ana', 'editor');

      const subject = ids['Fix login redirect'] = await w.task(space, 'Fix login redirect', {
        state: 'Todo', assignee: [`@${ana.username}`], priority: 2, team: 'platform', links: { spec: 'https://example.com/specs/login' }, reviewers: ['@mira', 'noel'],
      });

      await setBody(w, subject, `Users land on the wrong tab after login. ${marker('body')}\n`, w.admin.cookie);
      const before = await w.frontMatter(subject);
      assert.equal(before.state, 'Todo', 'precondition');
      const storedBefore = await w.stored(subject);
      const others = Object.fromEntries(await Promise.all(Object.entries(ids).filter(([, id]) => id !== subject).map(async ([t, id]) => [id, await w.stored(id)] as const)));
      const baseBefore = await w.stored(base);
      const ui = w.ui!;
      const page = await ui.page(w.admin);
      await ui.board(page, space.slug, base);
      await ui.drag(page, subject, 'Doing');
      await until(async () => (await w.frontMatter(subject)).state === 'Doing', 15_000, 'the dragged page now has state Doing');
      await quiet();
      const after = await w.frontMatter(subject);
      assert.deepEqual({ ...after, state: 'Todo' }, before, 'every other key of the moved page is untouched');
      assert.equal(bodyOf(await w.stored(subject)), bodyOf(storedBefore), 'the body of the moved page is untouched');

      for (const [id, text] of Object.entries(others)) assert.equal(await w.stored(id), text, `page ${id} is byte for byte as before`);
      assert.equal(await w.stored(base), baseBefore, 'the .base file is byte for byte as before');
      const columns = await ui.columns(page);
      assert.deepEqual(columns.find((c) => c.label === 'Doing')?.ids.includes(subject), true, 'the card shows in Doing after the reload');
      assert.ok(!columns.find((c) => c.label === 'Todo')!.ids.includes(subject), 'and no longer in Todo');
      await ui.shot(page, 't05-after-move');
    } },

    { id: 'T05', name: 'T05_moving_a_card_to_the_no_value_column_clears_only_its_state', browser: true, run: async () => {
      const { space, base, ids } = await fixture({ 'Review pricing page': { state: 'Todo', team: 'growth', priority: 3 }, 'Draft the changelog': {} });
      const subject = ids['Review pricing page'];
      const ui = w.ui!;
      const page = await ui.page(w.admin);
      await ui.board(page, space.slug, base);
      await ui.drag(page, subject, 'No value');
      await until(async () => !('state' in (await w.frontMatter(subject))), 15_000, 'the state key is removed from the front matter, not kept as null');
      assert.ok(!/^state:/m.test(await w.stored(subject)), 'the stored text has no state line at all');
      const fm = await w.frontMatter(subject);
      assert.equal(fm.team, 'growth', 'team is untouched');
      assert.equal(fm.priority, 3, 'priority is untouched');
      assert.equal((await w.frontMatter(ids['Draft the changelog'])).state, undefined, 'the other page is untouched');
      await ui.board(page, space.slug, base);
      assert.ok((await ui.columns(page)).find((c) => c.label === 'No value')!.ids.includes(subject), 'the card is in the No value column after the reload');
    } },

    { id: 'T23', name: 'T23_false_checkbox_column_is_distinct_from_no_value_and_a_move_into_it_writes_false', browser: true, run: async () => {
      const { space, base, ids } = await fixture({ 'Ship the beta': { state: 'Todo', done: true }, 'Fix login redirect': { state: 'Todo', done: false }, 'Draft the changelog': { state: 'Todo' }, 'Plan the sprint': { state: 'Todo' } }, boardYaml({ groupBy: 'note.done' }));
      const ui = w.ui!;
      const page = await ui.page(w.admin);
      await ui.board(page, space.slug, base);
      const columns = await ui.columns(page);
      const labels = columns.map((c) => c.label);
      assert.equal(new Set(labels).size, 3, `three columns with three labels, got ${JSON.stringify(labels)}`);
      const where = (id: string) => columns.find((c) => c.ids.includes(id))!;
      assert.equal(where(ids['Draft the changelog']).label, 'No value', 'the page without the key is in No value');
      const falseColumn = where(ids['Fix login redirect']).label;
      assert.notEqual(falseColumn, 'No value', 'the column of false is not labelled No value');
      assert.notEqual(falseColumn, where(ids['Ship the beta']).label, 'false and true are two columns');
      const aria = await page.locator('[data-board-column]').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')));
      assert.deepEqual(aria, labels, 'the accessible names are the labels');
      const options = await page.locator(`[data-board-card="${ids['Draft the changelog']}"] select option`).allTextContents();
      assert.deepEqual(options, labels, 'the Move-to select lists the same three distinct labels');
      // Into false: from No value, by drag.
      await ui.drag(page, ids['Draft the changelog'], falseColumn);
      await until(async () => (await w.frontMatter(ids['Draft the changelog'])).done === false, 15_000, 'the moved page gets done: false (a boolean)');
      // Out of false into No value: the key goes.
      await ui.board(page, space.slug, base);
      await ui.drag(page, ids['Fix login redirect'], 'No value');
      await until(async () => !('done' in (await w.frontMatter(ids['Fix login redirect']))), 15_000, 'a move to No value removes done');
      assert.equal((await w.frontMatter(ids['Ship the beta'])).done, true, 'the other page is untouched');
      await ui.shot(page, 't23-false-column');
    } },

    { id: 'T06', name: 'T06_cards_of_pages_the_user_cannot_edit_do_not_move_and_the_api_refuses_the_write', browser: true, run: async () => {
      const { space, ids, base } = await fixture({ 'Fix login redirect': { state: 'Todo' }, 'Write onboarding guide': { state: 'Todo' }, 'Ship the beta': { state: 'Done' } });
      const vic = await w.member(space, 'vic', 'viewer');
      const cora = await w.member(space, 'cora', 'commenter');
      const mixed = await w.member(space, 'mona', 'viewer');
      const own = ids['Write onboarding guide'];
      await w.grant(own, mixed, 'editor');
      const ui = w.ui!;

      for (const [label, who] of [['a viewer', vic], ['a commenter', cora]] as const) {
        const page = await ui.page(who);
        await ui.board(page, space.slug, base);
        const card = page.locator(`[data-board-card="${ids['Fix login redirect']}"]`);
        await card.waitFor();
        assert.notEqual(await card.getAttribute('draggable'), 'true', `${label}: the card is not draggable`);
        assert.equal(await card.locator('select').count(), 0, `${label}: the card has no move menu`);
        await ui.drag(page, ids['Fix login redirect'], 'Done');
        await page.waitForTimeout(2500);
        assert.equal((await w.frontMatter(ids['Fix login redirect'])).state, 'Todo', `${label}: the page keeps its state after a drag`);
        assert.ok((await ui.columns(page)).find((c) => c.label === 'Todo')!.ids.includes(ids['Fix login redirect']), `${label}: the card stays in Todo`);
        const put = await w.setProps(ids['Fix login redirect'], { state: 'Done' }, as(who));
        assert.ok(put.status >= 400 && put.status < 500, `${label}: the properties API refuses the write (got ${put.status})`);
        assert.equal((await w.frontMatter(ids['Fix login redirect'])).state, 'Todo', `${label}: the API write changed nothing`);
      }

      // A user who may edit one page only: that card moves, the other does not.
      const page = await ui.page(mixed);
      await ui.board(page, space.slug, base);
      assert.equal(await page.locator(`[data-board-card="${own}"]`).getAttribute('draggable'), 'true', 'the card of the page the user may edit is draggable');
      assert.notEqual(await page.locator(`[data-board-card="${ids['Fix login redirect']}"]`).getAttribute('draggable'), 'true', 'the card of a page the user may not edit is not');
      await ui.drag(page, ids['Fix login redirect'], 'Done');
      await page.waitForTimeout(2500);
      assert.equal((await w.frontMatter(ids['Fix login redirect'])).state, 'Todo');
      await ui.drag(page, own, 'Done');
      await until(async () => (await w.frontMatter(own)).state === 'Done', 15_000, 'the page the user may edit moves');
      await ui.shot(page, 't06-mixed-rights');
    } },

    { id: 'T07', name: 'T07_two_saves_from_the_same_etag_race_exactly_one_wins_and_the_other_gets_409', run: async () => {
      const { space } = await fixture({});
      const ana = await w.member(space, 'ana', 'editor');

      for (let round = 0; round < 6; round++) {
        const page = await w.task(space, `Race ${round} ${marker('r')}`, { state: 'Todo', priority: 1 });
        const etag = (await w.propsOk(page, as(w.admin))).etag;

        const [a, b] = await Promise.all([
          w.http(`/api/pages/${page}/properties`, 'PUT', { properties: { state: 'Doing', priority: 1 }, etag }, as(w.admin)),
          w.http(`/api/pages/${page}/properties`, 'PUT', { properties: { state: 'Done', priority: 1 }, etag }, as(ana)),
        ]);

        const statuses = [a.status, b.status].sort();
        assert.deepEqual(statuses, [200, 409], `round ${round}: exactly one save wins (got ${a.status} and ${b.status})`);
        const winner = a.status === 200 ? 'Doing' : 'Done';
        assert.equal((await w.frontMatter(page)).state, winner, `round ${round}: the stored state is the winner's, the loser did not overwrite it`);
        const loser = a.status === 409 ? a : b;
        assert.equal(loser.body.properties?.state, winner, 'the 409 answer carries the current properties');
      }
    } },

    { id: 'T07', name: 'T07_card_move_after_another_user_changed_the_page_shows_an_error_reloads_and_keeps_that_change', browser: true, run: async () => {
      const { space, ids, base } = await fixture({ 'Fix login redirect': { state: 'Todo', priority: 1 }, 'Write onboarding guide': { state: 'Todo', priority: 1 } }, boardYaml({ columns: '[Todo, Doing, Done]' }));
      const ana = await w.member(space, 'ana', 'editor');
      const ui = w.ui!;
      // (a) Another user moved the page to Doing after this board loaded: a drag from Todo to Done must not undo it.
      const page = await ui.page(w.admin);
      await ui.board(page, space.slug, base);
      const first = ids['Fix login redirect'];
      w.ok(await w.setProps(first, { state: 'Doing', priority: 1 }, as(ana)), 'ana moves the page meanwhile');
      await ui.drag(page, first, 'Done');
      await page.getByRole('alert').waitFor({ timeout: 15_000 }).catch(() => assert.fail('the board showed no error after a stale move'));
      assert.equal((await w.frontMatter(first)).state, 'Doing', "the other user's move is kept; the stale drag did not overwrite it");
      await until(async () => (await ui.columns(page)).find((c) => c.label === 'Doing')?.ids.includes(first) === true, 15_000, 'the board reloads and shows the card where the other user put it');
      await ui.shot(page, 't07-stale-move');
      // (b) Another user saves another property of the page between the board's read and its write: 409, error, reload, no overwrite.
      const second = ids['Write onboarding guide'];
      const racing = await ui.page(w.admin);
      await ui.board(racing, space.slug, base);
      let raced = false;
      await racing.route(new RegExp(`/api/pages/${second}/properties$`), async (route) => {
        if (route.request().method() === 'PUT' && !raced) {
          raced = true;
          w.ok(await w.setProps(second, { state: 'Todo', priority: 5 }, as(ana)), 'ana saves priority while the move is in flight');
        }

        await route.continue();
      });
      await ui.drag(racing, second, 'Done');
      await racing.getByRole('alert').waitFor({ timeout: 15_000 }).catch(() => assert.fail('the board showed no error after the write lost the race'));
      assert.ok(raced, 'the drag sent its write');
      const now = await w.frontMatter(second);
      assert.equal(now.priority, 5, "the other user's save is kept");
      assert.equal(now.state, 'Todo', 'the move with the stale etag was refused, not applied');
      await ui.shot(racing, 't07-409');
    } },

    { id: 'T08', name: 'T08_list_valued_group_property_puts_a_page_in_each_of_its_columns_once_and_a_move_replaces_only_that_value', browser: true, run: async () => {
      const { space, ids, base } = await fixture({
        'Rebuild the login flow': { state: 'Todo', tags: ['backend', 'frontend'] },
        'Tune the nightly job': { state: 'Todo', tags: ['ops'] },
        'Draft the changelog': { state: 'Todo' },
        'Index the audit table': { state: 'Todo', tags: ['backend'] },
      }, boardYaml({ groupBy: 'note.tags', columns: '[backend, frontend, ops]' }));

      const board = await w.board(base, as(w.admin));
      assert.deepEqual(shape(board), [
        ['backend', ['Index the audit table', 'Rebuild the login flow']],
        ['frontend', ['Rebuild the login flow']],
        ['ops', ['Tune the nightly job']],
        [NONE, ['Draft the changelog']],
      ], 'a page with two tags shows in two columns, none is lost or doubled');
      assert.equal(w.ok(await w.query(base, as(w.admin)), 'query').total, 4, 'four pages, whatever their number of tags');
      const ui = w.ui!;
      const page = await ui.page(w.admin);
      await ui.board(page, space.slug, base);
      const multi = ids['Rebuild the login flow'];
      const tagsOf = async (id: string) => ((await w.frontMatter(id)).tags ?? []) as string[];
      // backend -> ops: replaces backend, keeps frontend.
      await ui.drag(page, multi, 'ops', 'backend');
      await until(async () => (await tagsOf(multi)).includes('ops'), 15_000, 'the tag ops is written');
      assert.deepEqual(sorted(await tagsOf(multi)), ['frontend', 'ops'], 'the move replaced backend and dropped nothing else');
      assert.equal((await w.frontMatter(multi)).state, 'Todo', 'other keys are untouched');
      assert.deepEqual(shape(await w.board(base, as(w.admin))).map(([l, t]) => [l, t.length]), [['backend', 1], ['frontend', 1], ['ops', 2], [NONE, 1]]);
      // The board reloads; moving the same card from ops to frontend, where it already is, does not double the value.
      await ui.board(page, space.slug, base);
      await ui.drag(page, multi, 'frontend', 'ops');
      await until(async () => !(await tagsOf(multi)).includes('ops'), 15_000, 'ops is removed');
      assert.deepEqual(await tagsOf(multi), ['frontend'], 'frontend is not written twice');
      // No value -> a column adds the value; a column -> No value empties the list.
      await ui.board(page, space.slug, base);
      await ui.drag(page, ids['Draft the changelog'], 'ops');
      await until(async () => (await tagsOf(ids['Draft the changelog'])).includes('ops'), 15_000, 'a page without tags gets the tag');
      assert.deepEqual(await tagsOf(ids['Draft the changelog']), ['ops']);
      await ui.shot(page, 't08-tags-board');
    } },

  ];
}
