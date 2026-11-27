import assert from 'node:assert/strict';
import { type World, type Person, as } from './client.ts';
import { type Case } from './evidence.ts';
import { type UI } from './ui.ts';
import { matrixRole } from './helpers.ts';
import { fixture, saved } from './matrixUiFixture.ts';

export function matrixSavingCases(w: World, ui: UI): Case[] {
  const open = async (who: Person = w.admin) => {
    const page = await ui.page(who);
    const grid = await ui.openMatrix(page);

    return { page, grid };
  };

  return [
    {
      id: 'M06',
      name: 'M06_a_refused_or_failed_save_changes_nothing_puts_the_current_role_back_and_shows_the_reason_in_that_cell',
      browser: true,
      run: async () => {
        const f = await fixture(w);
        const gone = await w.space('Doomed');
        await w.grant(gone.id, f.ana, 'viewer');
        const { page, grid } = await open();
        const stale = await ui.cell(grid, gone.name, f.ana.name);
        const fine = await ui.cell(grid, f.s3.name, f.ana.name);
        assert.equal((await ui.cellState(stale)).value, 'viewer', 'harness: the stale cell shows the current role');
        // The space is deleted after the page was loaded: its cells go stale and the server refuses a change in them.
        w.ok(await w.http(`/api/admin/spaces/${gone.slug}`, 'DELETE', undefined, as(w.admin)), 'delete the space');
        const answer = await saved(page, stale, 'manager');
        const refusals = (await answer.json()).refusals;
        assert.equal((await answer.json()).ok, false, 'harness: the server refused the change');
        assert.equal(refusals.length, 1, 'harness: one refusal');
        const refused = await ui.cellState(stale);
        assert.equal(refused.value, 'viewer', `the refused cell shows the current role, not the chosen one (got ${refused.value})`);
        assert.ok(refused.note.length > 0, 'the refused cell shows its reason');
        assert.ok(
          refused.note.includes(refusals[0].reason) || refusals[0].reason.includes(refused.note),
          `the cell shows the reason that the server gave ("${refusals[0].reason}", cell: "${refused.note}")`,
        );
        assert.equal(await matrixRole(w, f.s3.id, 'user', f.ana.id), 'none', 'a refused save changes no other grant');
        assert.equal((await ui.cellState(fine)).note, '', 'a cell that was not refused shows no reason');
        assert.equal((await ui.cellState(fine)).value, 'none');
        await ui.shot(page, 'm06-refused');
        // A save that fails on the way (no answer at all) behaves the same.
        await page.route('**/api/admin/access/batch', (route) => route.abort('failed'));
        const failedOnce = page.waitForEvent('requestfailed', (r) => r.url().includes('/api/admin/access/batch'));
        await fine.selectOption('editor');
        await failedOnce;
        await page.waitForFunction((el) => (el as HTMLSelectElement).value === 'none' && !(el as HTMLSelectElement).disabled, await fine.elementHandle());
        const failed = await ui.cellState(fine);
        assert.equal(failed.value, 'none', 'a failed save puts the current role back');
        assert.ok(failed.note.length > 0, 'a failed save shows a reason in that cell');
        assert.equal(await matrixRole(w, f.s3.id, 'user', f.ana.id), 'none', 'a failed save changes no grant');
        // The cell recovers: once the network works again the same choice is saved.
        await page.unroute('**/api/admin/access/batch');
        await saved(page, fine, 'editor');
        assert.equal(await matrixRole(w, f.s3.id, 'user', f.ana.id), 'editor', 'after a failure the cell saves again');
        assert.equal((await ui.cellState(fine)).value, 'editor');
      },
    },

    {
      id: 'M07',
      name: 'M07_while_a_save_is_in_flight_the_cell_cannot_be_changed_again_and_shows_that_it_is_saving',
      browser: true,
      run: async () => {
        const f = await fixture(w);
        const { page, grid } = await open();
        const sent: string[] = [];
        page.on('request', (request) => {
          if (request.method() !== 'GET' && request.url().includes('/api/admin/access/batch')) sent.push(request.postData() ?? '');
        });
        let release!: () => void;

        const held = new Promise<void>((resolve) => {
          release = resolve;
        });

        await page.route('**/api/admin/access/batch', async (route) => {
          await held;
          await route.continue();
        });
        const cell = await ui.cell(grid, f.s3.name, f.ana.name);

        const snapshot = () =>
          cell.evaluate((select) => {
            const td = select.closest('td, th') as HTMLElement;
            const clone = td.cloneNode(true) as HTMLElement;
            clone.querySelectorAll('select').forEach((s) => s.remove());

            return {
              disabled: (select as HTMLSelectElement).disabled,
              busy: [td, select, ...Array.from(td.querySelectorAll('*'))].some((e) => e.getAttribute('aria-busy') === 'true'),
              note: (clone.textContent ?? '').trim(),
              background: getComputedStyle(td).backgroundColor,
              extra: td.querySelectorAll('svg, [role=progressbar], [role=status], .animate-spin, .animate-pulse').length,
            };
          });

        const idle = await snapshot();
        await cell.selectOption('viewer');
        await page.waitForTimeout(400);
        const saving = await snapshot();
        assert.notDeepEqual(saving, idle, `the cell shows that it is saving (idle ${JSON.stringify(idle)}, in flight ${JSON.stringify(saving)})`);
        // A second choice in the same cell is refused by the page: it cannot be selected, or it is ignored.
        await cell.selectOption('manager', { timeout: 1500 }).catch(() => undefined);
        await page.waitForTimeout(400);
        assert.equal(sent.length, 1, `no second save is sent while the first is in flight (sent ${sent.length})`);
        release();
        await page.waitForFunction((el) => !(el as HTMLSelectElement).disabled, await cell.elementHandle());
        await page.waitForTimeout(500);
        assert.equal(sent.length, 1, 'still one save after the answer');
        assert.equal(await matrixRole(w, f.s3.id, 'user', f.ana.id), 'viewer', 'the first choice is the one that was saved');
        assert.equal((await ui.cellState(cell)).value, 'viewer', 'the cell shows the saved role');
        assert.deepEqual(await snapshot(), idle, 'the saving state is gone after the answer');
        await page.unroute('**/api/admin/access/batch');
        await saved(page, cell, 'commenter');
        assert.equal(await matrixRole(w, f.s3.id, 'user', f.ana.id), 'commenter', 'the cell can be changed again after the save');
      },
    },

    {
      id: 'M08',
      name: 'M08_filtering_columns_by_name_or_email_hides_only_the_other_subjects_and_a_cell_in_the_filtered_grid_saves_to_its_own_subject',
      browser: true,
      run: async () => {
        const f = await fixture(w);
        const { page, grid } = await open();
        const filter = page.getByRole('textbox', { name: /filter/i });
        const kept = async (needle: string) => (await ui.headers(grid)).join('\n').toLowerCase().includes(needle.toLowerCase());

        for (const [how, needle] of [
          ['name', f.ben.name],
          ['email', f.ben.email],
        ] as const) {
          await filter.fill(needle);
          await grid.locator('thead th').filter({ hasText: f.ana.name }).waitFor({ state: 'detached' }); // the filter has applied once another person's column is gone
          assert.ok(await kept(f.ben.name), `filtering by ${how} keeps the matching person`);

          for (const hidden of [f.ana.name, f.key, 'everyone']) assert.ok(!(await kept(hidden)), `${hidden} is hidden by the ${how} filter`);
          assert.ok((await grid.locator('tbody tr').count()) >= 3, 'every space row stays');
          const sent: string[] = [];

          const listener = (request: import('@playwright/test').Request) => {
            if (request.method() !== 'GET' && request.url().includes('/api/admin/access/batch')) sent.push(request.postData() ?? '');
          };

          page.on('request', listener);
          // Ben is the second person: his column moves when the others are hidden.
          const role = how === 'name' ? 'editor' : 'commenter';
          await saved(page, await ui.cell(grid, f.s3.name, f.ben.name), role);
          await page.waitForTimeout(700); // a duplicate send would follow the first answer
          page.off('request', listener);
          assert.equal(sent.length, 1, `one save from the ${how}-filtered grid`);
          assert.deepEqual(
            JSON.parse(sent[0]).changes,
            [{ space: f.s3.id, subject: { type: 'user', id: f.ben.id }, role }],
            'the save names the subject of the cell',
          );
          assert.equal(await matrixRole(w, f.s3.id, 'user', f.ben.id), role, `the ${how}-filtered cell saved to ben`);
          assert.equal(await matrixRole(w, f.s3.id, 'user', f.ana.id), 'none', 'the hidden person was not changed');
          assert.equal(await matrixRole(w, f.s1.id, 'user', f.ana.id), 'editor', 'a hidden person keeps her other grant');
        }

        await filter.fill('');
        assert.ok((await kept(f.ana.name)) && (await kept(f.key)) && (await kept('everyone')), 'clearing the filter shows every subject again');
        assert.equal((await ui.cellState(await ui.cell(grid, f.s3.name, f.ana.name))).value, 'none', 'the hidden column was not changed');
        assert.equal((await ui.cellState(await ui.cell(grid, f.s3.name, f.ben.name))).value, 'commenter', 'the filtered column shows the last saved role');
      },
    },

    {
      id: 'M10',
      name: 'M10_the_grant_me_manager_button_is_gone_and_the_space_settings_and_zip_links_stay',
      browser: true,
      run: async () => {
        const f = await fixture(w);
        const { page, grid } = await open();
        assert.equal(await page.getByText(/grant me manager/i).count(), 0, 'no "Grant me manager access" text');
        assert.equal(await page.getByRole('button', { name: /grant me/i }).count(), 0, 'no grant-me button');

        for (const space of [f.s1, f.s2, f.s3]) {
          const row = grid.locator('tbody tr').filter({ hasText: space.name }).first();
          assert.equal(
            await row.getByRole('link', { name: 'Space settings' }).getAttribute('href'),
            `/s/${space.slug}/settings`,
            `${space.name}: settings link`,
          );
          const zip = await row.getByRole('link', { name: 'ZIP' }).getAttribute('href');
          assert.equal(zip, `/api/admin/spaces/${space.slug}/export.zip`, `${space.name}: zip link`);
        }

        const zip = await w.http(`/api/admin/spaces/${f.s1.slug}/export.zip`, 'GET', undefined, as(w.admin));
        assert.equal(zip.bytes.subarray(0, 2).toString(), 'PK', 'the ZIP link delivers a zip');
      },
    },
  ];
}
