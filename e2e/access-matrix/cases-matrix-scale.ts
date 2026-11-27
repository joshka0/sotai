// M09 and M11: the grid at the size of a company, and the boundary of the matrix
// (space roles only: folder and page grants stay with their own dialogs).
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { type World, as, marker, SCIM } from './client.ts';
import { type Case } from './evidence.ts';
import { type UI } from './ui.ts';
import { batch, change, user, roleOf } from './helpers.ts';

export const SCALE_USERS = 100;

export const SCALE_SPACES = 15;

export function matrixScaleCases(w: World, ui: UI): Case[] {
  return [
    {
      id: 'M09',
      name: 'M09_with_15_spaces_and_100_users_the_headers_stay_visible_and_the_grid_scrolls_inside_itself',
      browser: true,
      run: async () => {
        for (let i = 0; i < SCALE_SPACES; i++) await w.space(`Scale ${String(i).padStart(2, '0')}`);

        for (let i = 0; i < SCALE_USERS; i++) {
          const email = `scale-${i}-${randomUUID().slice(0, 6)}@example.com`;

          const made = await w.http(
            '/scim/v2/Users',
            'POST',
            {
              schemas: ['urn:ietf:params:scim:schemas:core:2.0:User'],
              externalId: randomUUID(),
              userName: email,
              active: true,
              displayName: `Scale Person ${i}`,
              emails: [{ primary: true, type: 'work', value: email }],
            },
            SCIM,
          );

          assert.equal(made.status, 201, `harness: SCIM creates user ${i} (got ${made.status} ${made.text.slice(0, 120)})`);
        }

        const page = await ui.page(w.admin, { width: 1280, height: 800 });
        const grid = await ui.openMatrix(page);
        const heads = await ui.headers(grid);
        assert.ok(heads.length >= SCALE_USERS, `the grid has a column per person (${heads.length} headers)`);
        assert.ok((await grid.locator('tbody tr').count()) >= SCALE_SPACES, 'the grid has a row per space');

        const geometry = await grid.evaluate((table) => {
          const scrollable = (el: Element | null) => {
            for (let n = el; n && n !== document.body; n = n.parentElement) {
              const s = getComputedStyle(n);

              if (/(auto|scroll)/.test(s.overflowX) && n.scrollWidth > n.clientWidth + 1) return n as HTMLElement;
            }

            return null;
          };

          const scroller = scrollable(table);

          return { scroller: scroller ? scroller.tagName : null, scrollerIsMain: scroller?.tagName === 'MAIN' };
        });

        assert.ok(geometry.scroller, 'the grid sits in a container that scrolls sideways');
        assert.equal(geometry.scrollerIsMain, false, 'the container that scrolls sideways is the grid, not the whole page');
        await grid.evaluate((table) => {
          for (let n: Element | null = table; n; n = n.parentElement) {
            (n as HTMLElement).scrollTop = n.scrollHeight;
            (n as HTMLElement).scrollLeft = n.scrollWidth;
          }

          window.scrollTo(0, document.body.scrollHeight);
        });
        await page.waitForTimeout(300);

        const after = await grid.evaluate((table) => {
          const view = { w: window.innerWidth, h: window.innerHeight };
          const heads = Array.from(table.querySelectorAll('thead th')).map((th) => th.getBoundingClientRect());
          const visible = heads.filter((r) => r.right > 0 && r.left < view.w);
          const first = heads[0];
          const doc = document.documentElement;
          const main = document.querySelector('main');

          return {
            pageOverflowX: doc.scrollWidth - doc.clientWidth,
            mainOverflowX: main ? main.scrollWidth - main.clientWidth : 0,
            visibleHeaders: visible.length,
            headerTops: visible.map((r) => Math.round(r.top)),
            headerInView: visible.every((r) => r.top >= -1 && r.bottom <= view.h),
            spaceHeaderLeft: Math.round(first.left),
            spaceHeaderRight: Math.round(first.right),
            view,
          };
        });

        await ui.shot(page, 'm09-scrolled');
        assert.ok(after.pageOverflowX <= 1, `the page itself does not scroll sideways (overflow ${after.pageOverflowX}px)`);
        assert.ok(after.mainOverflowX <= 1, `the main area does not scroll sideways (overflow ${after.mainOverflowX}px)`);
        assert.ok(after.visibleHeaders >= 2, `column headers are visible after scrolling to the end (${after.visibleHeaders})`);
        assert.ok(after.headerInView, `the headers stay inside the window after scrolling down and sideways (tops ${after.headerTops.join(',')})`);
        assert.ok(
          after.spaceHeaderRight > 0 && after.spaceHeaderLeft >= -1,
          `the space column header stays at the left (left ${after.spaceHeaderLeft}, right ${after.spaceHeaderRight})`,
        );
      },
    },

    {
      id: 'M11',
      name: 'M11_changing_space_roles_through_the_matrix_leaves_folder_and_page_grants_and_their_own_management_alone',
      run: async () => {
        const space = await w.space('Boundary');
        const [mgr, ana, ben] = [await w.person('marta'), await w.person('ana'), await w.person('ben')];
        await w.grant(space.id, mgr, 'manager');
        const folder = w.ok(await w.http('/api/folders', 'POST', { parent: space.id, name: `Reports ${marker('f')}` }, as(mgr)), 'folder').id as string;
        const page = await w.page(mgr.cookie, space.id, `Plan ${marker('m11')}`, 'x');
        await w.grant(folder, ana, 'editor', 'user', as(mgr));
        await w.grant(page, ben, 'commenter', 'user', as(mgr));

        const snapshot = async () =>
          JSON.stringify([
            (await w.http(`/api/nodes/${folder}/grants`, 'GET', undefined, as(mgr))).body,
            (await w.http(`/api/nodes/${page}/grants`, 'GET', undefined, as(mgr))).body,
          ]);

        const before = await snapshot();

        const wire = await batch(w, [
          change(space.id, user(ana.id), 'viewer'),
          change(space.id, user(ben.id), 'manager'),
          change(space.id, user(ana.id), 'none'),
          change(space.id, user(ben.id), 'none'),
        ]);

        assert.equal(wire.body?.ok, true, `the batch is accepted: ${wire.text.slice(0, 160)}`);
        assert.equal(await snapshot(), before, 'folder and page grants are unchanged by space role changes');
        assert.equal(await roleOf(w, folder, ana), 'editor', 'ana keeps her folder role');
        assert.equal(await roleOf(w, page, ben), 'commenter', 'ben keeps his page role');
        // The manager of the folder and page still manages their grants through the node API.
        await w.grant(folder, ben, 'viewer', 'user', as(mgr));
        await w.revoke(page, ben, 'user', as(mgr));
        assert.equal(await roleOf(w, folder, ben), 'viewer', 'the folder grant is managed through the node API');
        assert.equal(await roleOf(w, page, ben), 'none', 'the page grant is managed through the node API');
      },
    },
  ];
}
