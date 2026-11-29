import { matrixSavingCases } from './cases-matrix-saving.ts';
import { fixture, saved, writes, type Spaces } from './matrixUiFixture.ts';
// M01-M08, M10: the access matrix page in the real web app.
import assert from 'node:assert/strict';
import { type World, type Person, as } from './client.ts';
import { type Case } from './evidence.ts';
import { type UI } from './ui.ts';
import { matrixRole, roleOf } from './helpers.ts';

export function matrixUiCases(w: World, ui: UI): Case[] {
  const open = async (who: Person = w.admin) => {
    const page = await ui.page(who);
    const grid = await ui.openMatrix(page);

    return { page, grid };
  };

  return [
    {
      id: 'M01',
      name: 'M01_the_admin_reaches_the_matrix_from_the_users_menu_and_a_non_admin_gets_neither_page_nor_data',
      browser: true,
      run: async () => {
        await w.space('Menu'); // the shell shows onboarding until the instance has a space
        const page = await ui.page(w.admin);
        const grid = await ui.openMatrixFromMenu(page);
        assert.ok((await ui.headers(grid)).length > 1, 'the admin sees the grid after the menu');
        await ui.shot(page, 'm01-admin');
        const plain = await w.person('plain');
        const other = await ui.page(plain);
        await other.goto(new URL('/admin/access?tab=grid', w.base).href);
        await other.getByText("You don't have access to this page.").waitFor();
        assert.equal(await other.getByRole('grid').count(), 0, 'a non-admin sees no grid');
        assert.equal((await w.http('/api/admin/access/matrix', 'GET', undefined, as(plain))).status, 403, 'the matrix data is refused to a non-admin');
        assert.equal(
          (await w.http('/api/admin/access/matrix', 'GET', undefined, { token: await w.pat(w.admin, ['read']) })).status,
          403,
          'the matrix data is refused to a token',
        );
      },
    },

    {
      id: 'M02',
      name: 'M02_the_grid_has_a_row_for_every_space_columns_for_everyone_groups_and_users_and_each_current_space_role',
      browser: true,
      run: async () => {
        const f = await fixture(w);
        const { page, grid } = await open();
        const heads = (await ui.headers(grid)).join('\n').toLowerCase();

        for (const column of ['everyone', f.key, f.ana.name, f.ben.name, w.admin.name])
          assert.ok(heads.includes(column.toLowerCase()), `a column for ${column}`);

        for (const space of [f.s1, f.s2, f.s3]) assert.ok(await grid.locator('tbody tr').filter({ hasText: space.name }).count(), `a row for ${space.name}`);
        const value = async (space: Spaces, column: string) => (await ui.cellState(await ui.cell(grid, space.name, column))).value;
        assert.equal(await value(f.s1, f.ana.name), 'editor', 'ana is editor of Alpha');
        assert.equal(await value(f.s1, f.ben.name), 'none', 'ben has no role in Alpha');
        assert.equal(await value(f.s2, 'everyone'), 'viewer', 'everyone is viewer of Bravo');
        assert.equal(await value(f.s3, f.ana.name), 'none');
        await ui.shot(page, 'm02-grid');
      },
    },

    {
      id: 'M03',
      name: 'M03_every_cell_offers_exactly_none_viewer_commenter_editor_manager_and_each_can_be_selected',
      browser: true,
      run: async () => {
        const f = await fixture(w);
        const { grid } = await open();

        for (const column of [f.ana.name, 'everyone', f.key]) {
          const control = await ui.cell(grid, f.s3.name, column);
          assert.deepEqual((await ui.cellState(control)).options, ['none', 'viewer', 'commenter', 'editor', 'manager'], `options of the ${column} cell`);

          for (const role of ['manager', 'viewer', 'commenter', 'editor', 'none']) {
            await control.selectOption(role);
            assert.equal((await ui.cellState(control)).value, role, `${role} can be selected in the ${column} cell`);
          }
        }
      },
    },

    {
      id: 'M04',
      name: 'M04_choosing_a_role_sends_one_batch_with_exactly_that_change_and_choosing_the_current_role_sends_nothing',
      browser: true,
      run: async () => {
        const f = await fixture(w);
        const { page, grid } = await open();
        const sent: { method: string; url: string; body: string }[] = [];
        page.on('request', (request) => sent.push({ method: request.method(), url: request.url(), body: request.postData() ?? '' }));
        const norm = (c: { space: string; subject: { type: string; id: string }; role: string }) => `${c.space}|${c.subject.type}|${c.subject.id}|${c.role}`;

        // Each choice saves at once and carries only itself: an earlier choice is never sent again.
        const choices: [Spaces, string, string, { type: string; id: string }][] = [
          [f.s3, f.ana.name, 'viewer', { type: 'user', id: f.ana.id }],
          [f.s1, f.ben.name, 'manager', { type: 'user', id: f.ben.id }],
          [f.s2, f.key, 'commenter', { type: 'group', id: f.key }],
          [f.s1, f.ana.name, 'none', { type: 'user', id: f.ana.id }],
          [f.s3, 'everyone', 'editor', { type: 'group', id: 'everyone' }],
        ];

        for (const [space, column, role, subject] of choices) {
          const before = writes(sent).length;
          await saved(page, await ui.cell(grid, space.name, column), role);
          const posted = writes(sent).slice(before);
          assert.equal(
            posted.length,
            1,
            `choosing ${role} for ${column} in ${space.name} sends exactly one write (sent: ${posted.map((p) => `${p.method} ${new URL(p.url).pathname}`).join(', ')})`,
          );
          assert.equal(posted[0].method, 'POST');
          assert.equal(new URL(posted[0].url).pathname, '/api/admin/access/batch');
          assert.deepEqual(
            JSON.parse(posted[0].body).changes.map(norm),
            [norm({ space: space.id, subject, role })],
            `the batch holds only this change, with its space, recipient and role`,
          );
        }

        assert.equal(await matrixRole(w, f.s3.id, 'user', f.ana.id), 'viewer', 'the first choice was saved');
        assert.equal(await matrixRole(w, f.s1.id, 'user', f.ben.id), 'manager');
        assert.equal(await matrixRole(w, f.s2.id, 'group', f.key), 'commenter');
        assert.equal(await matrixRole(w, f.s1.id, 'user', f.ana.id), 'none', 'a role chosen back to none revokes the grant');
        assert.equal(await matrixRole(w, f.s3.id, 'group', 'everyone'), 'editor');

        // Choosing the role that the cell already holds is not a change: the browser still raises the event, and nothing may be sent.
        const same: [Spaces, string, string][] = [
          [f.s3, f.ben.name, 'none'],
          [f.s2, 'everyone', 'viewer'],
          [f.s3, f.ana.name, 'viewer'],
        ];

        const before = sent.length;

        for (const [space, column, role] of same) await (await ui.cell(grid, space.name, column)).selectOption(role);
        await page.waitForTimeout(700);
        assert.deepEqual(
          sent
            .slice(before)
            .filter((r) => r.method !== 'GET' || r.url.includes('/api/admin/access'))
            .map((r) => `${r.method} ${new URL(r.url).pathname}`),
          [],
          'choosing the current role sends nothing',
        );
      },
    },

    {
      id: 'M05',
      name: 'M05_a_saved_choice_shows_as_the_cells_role_after_the_reload_from_the_server_and_no_other_cell_changes',
      browser: true,
      run: async () => {
        const f = await fixture(w);
        const { page, grid } = await open();
        const at = async (space: Spaces, column: string) => (await ui.cellState(await ui.cell(grid, space.name, column))).value;

        const watched: [Spaces, string][] = [
          [f.s1, f.ana.name],
          [f.s1, f.ben.name],
          [f.s2, 'everyone'],
          [f.s2, f.ana.name],
          [f.s3, f.ben.name],
          [f.s3, f.key],
        ];

        const untouched = async () => Promise.all(watched.map(([space, column]) => at(space, column)));
        assert.deepEqual(await untouched(), ['editor', 'none', 'viewer', 'none', 'none', 'none'], 'harness: the grid starts as the fixture grants');
        // Someone else changes another cell after the page was loaded: the reload after the save must show it.
        await w.grant(f.s2.id, f.ben, 'commenter');
        const target = await ui.cell(grid, f.s3.name, f.ana.name);
        await saved(page, target, 'manager');
        const other = await ui.cell(grid, f.s2.name, f.ben.name);
        await page.waitForFunction((el) => (el as HTMLSelectElement).value === 'commenter', await other.elementHandle());
        assert.equal((await ui.cellState(target)).value, 'manager', 'the saved cell shows the saved role');
        assert.equal((await ui.cellState(target)).note, '', 'a saved cell shows no reason');
        assert.deepEqual(await untouched(), ['editor', 'none', 'viewer', 'none', 'none', 'none'], 'no other cell changed');
        assert.equal(await matrixRole(w, f.s3.id, 'user', f.ana.id), 'manager', 'the change reached the server');
        assert.equal(await roleOf(w, f.s3.id, f.ana), 'manager');
        await page.reload();
        const after = await ui.grid(page);
        assert.equal((await ui.cellState(await ui.cell(after, f.s3.name, f.ana.name))).value, 'manager', 'a reload shows the saved role');
        assert.equal((await ui.cellState(await ui.cell(after, f.s2.name, f.ben.name))).value, 'commenter');
      },
    },

    ...matrixSavingCases(w, ui),
  ];
}
