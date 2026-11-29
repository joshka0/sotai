// Failure list items 30 to 34 (pagination), on groups (more than 100, so the
// page cap shows) and on users (four visible users).

import assert from 'node:assert/strict';
import type { Fixture } from './seed.ts';
import { describe, expectList, expectScimError, listAll, need, quoted, query, V2, type Check, type ScimClient } from './scim.ts';

export function pagingChecks(fx: Fixture, scim: ScimClient): Check[] {
  const page = async (route: string, params: Record<string, string | number>) => expectList(await scim.get(`${V2}/${route}${query(params)}`), `${route} page ${JSON.stringify(params)}`);
  const ids = (list: { Resources: any[] }) => list.Resources.map((r) => r.id);

  const routes = async () => {
    const groupTotal = fx.groups.size;
    assert.ok(groupTotal > 100, 'fixture: more than 100 synced groups are needed to see the page cap');
    need(fx.ms.alice, 'the Microsoft users did not sign in, so the user total is unknown');

    return [
      { route: 'Groups', total: groupTotal },
      { route: 'Users', total: 4 },
    ];
  };

  return [
    {
      id: '30', items: [30], title: 'totalResults counts all matches, not the page',
      async run() {
        for (const { route, total } of await routes()) {
          const list = await page(route, { count: 2 });
          assert.equal(list.Resources.length, 2, `${route}: a page of count=2`);
          assert.equal(list.totalResults, total, `${route}: totalResults counts only the page`);
          const last = await page(route, { startIndex: total, count: 5 });
          assert.equal(last.totalResults, total, `${route}: totalResults on the last page`);
        }

        const filtered = await page('Groups', { filter: `displayName eq ${quoted('Bulk group 001')}`, count: 1 });
        assert.equal(filtered.totalResults, 1, 'totalResults of a filtered list');
      },
    },
    {
      id: '31', items: [31], title: 'startIndex is 1-based; values below 1 count as 1',
      async run() {
        for (const { route, total } of await routes()) {
          const full = (await listAll(scim, route)).resources.map((r) => r.id);
          const first = await page(route, { startIndex: 1, count: 1 });
          assert.deepEqual(ids(first), [full[0]], `${route}: startIndex=1 must return the first resource`);
          assert.equal(first.startIndex, 1);
          const second = await page(route, { startIndex: 2, count: 1 });
          assert.deepEqual(ids(second), [full[1]], `${route}: startIndex=2 must return the second resource`);
          assert.equal(second.startIndex, 2);

          for (const below of [0, -3]) {
            const list = await page(route, { startIndex: below, count: 1 });
            assert.deepEqual(ids(list), [full[0]], `${route}: startIndex=${below} must act as 1`);
            assert.equal(list.startIndex, 1, `${route}: startIndex=${below} must answer startIndex 1`);
          }

          const past = await page(route, { startIndex: total + 1, count: 5 });
          assert.deepEqual([ids(past), past.totalResults], [[], total], `${route}: startIndex past the end`);
        }
      },
    },
    {
      id: '32', items: [32], title: 'count is capped at 100, count=0 returns no resources, a non-integer is not a 500',
      async run() {
        const groups = await page('Groups', { count: 500 });
        assert.equal(groups.Resources.length, 100, 'count=500 must return exactly the cap of 100 when more groups exist');
        const zero = await page('Groups', { count: 0 });
        assert.deepEqual([zero.Resources.length, zero.totalResults, zero.itemsPerPage], [0, fx.groups.size, 0], 'count=0 must return no resources but the total');

        for (const params of [{ count: 'abc' }, { count: '1.5' }, { startIndex: 'abc' }, { startIndex: '1.5' }, { count: '' }]) {
          const r = await scim.get(`${V2}/Groups${query(params)}`);
          assert.ok(r.status < 500, `non-integer ${JSON.stringify(params)} answered ${r.status}: ${describe(r)}`);

          if (r.status === 200) expectList(r, `non-integer ${JSON.stringify(params)}`);
          else expectScimError(r, 400, `non-integer ${JSON.stringify(params)}`);
        }
      },
    },
    {
      id: '33', items: [33], title: 'itemsPerPage equals the number of Resources',
      async run() {
        for (const { route, total } of await routes()) {
          const variants: Array<Record<string, string | number>> = [{}, { count: 1 }, { count: 3 }, { count: 500 }, { count: 0 }, { startIndex: total, count: 5 }, { startIndex: total + 5 }];

          for (const params of variants) {
            const list = await page(route, params);
            assert.equal(list.itemsPerPage, list.Resources.length, `${route} ${JSON.stringify(params)}: itemsPerPage ${list.itemsPerPage} vs ${list.Resources.length} resources`);
          }
        }

        const none = await page('Users', { filter: `userName eq ${quoted('nobody@example.com')}` });
        assert.equal(none.itemsPerPage, 0);
      },
    },
    {
      id: '34', items: [34], title: 'The order is the same between identical requests and across page sizes',
      async run() {
        for (const { route, total } of await routes()) {
          const a = ids(await page(route, { count: 100 }));
          const b = ids(await page(route, { count: 100 }));
          assert.deepEqual(b, a, `${route}: two identical requests returned another order`);
          const small = ids(await listAllWith(route, 7));
          const big = ids(await listAllWith(route, 100));
          assert.deepEqual(small, big, `${route}: paging by 7 and paging by 100 order differently`);
          assert.equal(new Set(small).size, small.length, `${route}: a resource appears on two pages`);
          assert.equal(small.length, total, `${route}: pages together do not hold all ${total} resources`);
        }
      },
    },
  ];

  async function listAllWith(route: string, count: number) {
    const all: any[] = [];
    let total = Infinity;

    for (let startIndex = 1; all.length < total; ) {
      const list = await page(route, { startIndex, count });
      total = list.totalResults;

      if (list.Resources.length === 0) break;
      all.push(...list.Resources);
      startIndex += list.Resources.length;
    }

    return { Resources: all };
  }
}
