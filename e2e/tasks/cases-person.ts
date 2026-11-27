// T10-T12: the `person` property.
import assert from 'node:assert/strict';
import { type World, until, marker } from './client.ts';
import { type Case } from './evidence.ts';
import { as, boardYaml, workspace } from './fixtures.ts';

const tableYaml = ['filters:', '  and:', '    - \'file.inFolder("Tasks")\'', 'views:', '  - type: table', '    name: Table', '    order: [file.name, note.assignee]', ''].join('\n');

export function personCases(w: World): Case[] {
  return [
    { id: 'T10', name: 'T10_person_values_that_name_nobody_or_are_malformed_are_kept_and_break_nothing', browser: true, run: async () => {
      const space = await workspace(w);
      const ana = await w.member(space, 'ana', 'editor');
      const odd = ['@ghost-nobody-9', 'Maria Santos', '@', '@@double', 42, { nested: 'value' }, '', '@a b', `@${'x'.repeat(60)}`];
      const page = await w.task(space, 'Odd assignees', { state: 'Todo' });
      const saved = await w.setProps(page, { state: 'Todo', assignee: odd }, as(w.admin));
      assert.equal(saved.status, 200, `the save is accepted: ${saved.text.slice(0, 200)}`);
      assert.deepEqual((await w.propsOk(page, as(w.admin))).properties.assignee, odd, 'the API returns the value as it was saved');
      assert.deepEqual((await w.frontMatter(page)).assignee, odd, 'the file keeps every item');
      assert.deepEqual(await w.taskRows({ page }), [], 'nobody is notified: no item names a user');
      // The base: a table over the page and a board grouped by the person key.
      const table = await w.makeBase(space, `People table ${marker('b')}`, tableYaml);
      const answer = w.ok(await w.query(table, as(w.admin)), 'table query');
      assert.equal(answer.error, undefined);
      assert.equal(answer.total, 1);
      const simple = await w.task(space, 'Simple odd', { assignee: ['@ghost-nobody-9', 'Maria Santos', '@'] });
      const board = await w.makeBase(space, `People board ${marker('b')}`, boardYaml({ groupBy: 'note.assignee' }));
      const grouped = await w.board(board, as(w.admin));
      assert.ok(grouped.some((c) => c.titles.includes('Simple odd')), 'the page with odd items is on the board');
      assert.ok(grouped.some((c) => c.titles.includes('Odd assignees')), 'the page with the most odd items is on the board');
      // The page, in the editor panel.
      const ui = w.ui!;
      const browser = await ui.page(ana);
      await ui.editPage(browser, space.slug, simple);
      await browser.getByText('Maria Santos').first().waitFor({ timeout: 15_000 }).catch(() => assert.fail('the properties panel shows the non-username item as plain text'));
      await browser.getByText('@ghost-nobody-9').first().waitFor();
      await ui.shot(browser, 't10-odd-values');
      // A save from the panel keeps the odd items and adds the valid one.
      const vic = await w.member(space, 'vic', 'viewer');
      const input = browser.getByPlaceholder('Add a person…');
      await input.fill(vic.username);
      await input.press('Enter');
      await until(async () => ((await w.frontMatter(simple)).assignee ?? []).includes(`@${vic.username}`), 15_000, 'the panel save reaches the file');
      assert.deepEqual((await w.frontMatter(simple)).assignee, ['@ghost-nobody-9', 'Maria Santos', '@', `@${vic.username}`], 'the odd items are kept, the new one is added');
      // Odd items beside a valid one: the valid one is notified once, the rest are ignored.
      const mixed = await w.task(space, 'Mixed assignees', {});
      w.ok(await w.setProps(mixed, { assignee: ['@ghost-nobody-9', `@${vic.username}`, 'Maria Santos'] }, as(w.admin)), 'save');
      assert.equal((await w.taskRows({ page: mixed })).length, 1);
      assert.equal((await w.taskRows({ page: mixed, user: vic.id })).length, 1);

      // A scalar and a null value are saved too.
      for (const value of ['@ghost-nobody-9', null, '', 'no at sign']) {
        const res = await w.setProps(mixed, { assignee: value }, as(w.admin));
        assert.equal(res.status, 200, `the value ${JSON.stringify(value)} is saved`);
      }
    } },

    { id: 'T11', name: 'T11_person_chip_never_shows_the_name_of_a_user_the_viewer_may_not_see', browser: true, run: async () => {
      const space = await workspace(w);
      const ana = await w.member(space, 'ana', 'editor');
      const rita = await w.member(space, 'rita', 'editor');
      const xavier = await w.person('xavier'); // in no space
      const page = await w.task(space, 'Vendor contract review', { state: 'Todo', assignee: [`@${ana.username}`, `@${xavier.username}`] });
      const table = await w.makeBase(space, `People table ${marker('b')}`, tableYaml);

      for (const [label, wire] of [
        ['properties', await w.props(page, as(rita))],
        ['base', await w.query(table, as(rita))],
        ['mentionable', await w.http(`/api/spaces/${space.slug}/mentionable`, 'GET', undefined, as(rita))],
        ['feed', await w.http('/api/notifications', 'GET', undefined, as(rita))],
      ] as const) {
        assert.equal(wire.status, 200, `${label}: control, the request works`);
        assert.ok(!wire.text.includes(xavier.name) && !wire.text.includes(xavier.email), `${label}: the answer holds no name or email of Xavier`);
      }

      const ui = w.ui!;
      const browser = await ui.page(rita);
      const seen: string[] = [];
      browser.on('response', (response) => {
        if (response.url().includes('/api/')) void response.text().then((text) => seen.push(text), () => undefined);
      });
      await ui.editPage(browser, space.slug, page);
      await browser.getByText(ana.name).first().waitFor({ timeout: 15_000 }).catch(() => assert.fail('control: the chip of a member Rita can see shows his name'));
      await browser.getByText(`@${xavier.username}`).first().waitFor({ timeout: 15_000 }).catch(() => assert.fail('the chip of the unknown user shows the handle as written'));
      await browser.waitForTimeout(1500);
      const text = await browser.locator('body').innerText();
      assert.ok(!text.includes(xavier.name), 'the page shows no name of Xavier');
      assert.ok(!text.includes(xavier.email), 'the page shows no email of Xavier');
      assert.ok(!seen.some((body) => body.includes(xavier.name) || body.includes(xavier.email)), 'no API answer of the page load carries the name or email of Xavier');
      assert.equal(await browser.locator('[title]').evaluateAll((els, name) => els.filter((e) => (e.getAttribute('title') ?? '').includes(name)).length, xavier.name), 0, 'no tooltip names Xavier');
      await ui.shot(browser, 't11-chips');
    } },

    { id: 'T12', name: 'T12_person_list_keeps_every_username_through_api_panel_and_base_cell', browser: true, run: async () => {
      const space = await workspace(w);
      const ana = await w.member(space, 'ana', 'editor');
      const vic = await w.member(space, 'vic', 'viewer');
      const bashir = await w.member(space, 'bashir', 'viewer');
      const dora = await w.member(space, 'dora', 'viewer');
      const handles = [ana, vic, bashir].map((p) => `@${p.username}`);
      // API: a list of three round-trips whole, in order.
      const page = await w.task(space, 'Prepare the launch checklist', { state: 'Todo' });
      w.ok(await w.setProps(page, { state: 'Todo', assignee: handles }, as(w.admin)), 'save three assignees');
      assert.deepEqual((await w.propsOk(page, as(w.admin))).properties.assignee, handles);
      assert.deepEqual((await w.frontMatter(page)).assignee, handles, 'the file holds all three');
      assert.equal((await w.taskRows({ page })).length, 3, 'each of the three is notified once');
      // Panel: one more, typed without the @, keeps the three.
      const ui = w.ui!;
      const browser = await ui.page(w.admin);
      await ui.editPage(browser, space.slug, page);

      for (const name of [ana, vic, bashir]) await browser.getByText(name.name).first().waitFor({ timeout: 15_000 }).catch(() => assert.fail(`the panel shows ${name.name}`));
      const input = browser.getByPlaceholder('Add a person…');
      await input.fill(dora.username);
      await input.press('Enter');
      await until(async () => ((await w.frontMatter(page)).assignee ?? []).length === 4, 15_000, 'the panel save reaches the file');
      assert.deepEqual((await w.frontMatter(page)).assignee, [...handles, `@${dora.username}`], 'the panel keeps three and adds the fourth');
      await ui.shot(browser, 't12-panel');
      // Base cell: a comma list writes every username, with the @.
      const table = await w.makeBase(space, `People table ${marker('b')}`, tableYaml);
      const second = await w.task(space, 'Plan the retrospective', { state: 'Todo' });
      const cellPage = await ui.page(w.admin);
      await cellPage.goto(ui.pageUrl(space.slug, table));
      await cellPage.getByRole('button', { name: 'Edit', exact: true }).click();
      await cellPage.getByRole('row', { name: /Plan the retrospective/ }).getByRole('cell').nth(1).click();
      await cellPage.keyboard.type(`${vic.username}, @${bashir.username},${dora.username}`);
      await cellPage.keyboard.press('Enter');
      await until(async () => ((await w.frontMatter(second)).assignee ?? []).length === 3, 15_000, 'the cell save reaches the file');
      assert.deepEqual((await w.frontMatter(second)).assignee, [`@${vic.username}`, `@${bashir.username}`, `@${dora.username}`]);
      assert.equal((await w.taskRows({ page: second })).length, 3, 'all three assignees of one cell save are notified');
      await ui.shot(cellPage, 't12-cell');
    } },
  ];
}
