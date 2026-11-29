// Admin Activity gate, server cases L08 to C01 of FAILURE-LIST.md. The shared setup is api-fixture.ts.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from '@playwright/test';
import { unique, until, type AuditRow } from './harness.ts';
import { parseCsv, CSV_HEADER, type ActivityItem, type Person } from './world.ts';
import { BOOTSTRAP_EMAIL } from './env.ts';
import { stack, w, viewer, editor, spaceAdmin, admin2, spaceA, spaceB, pageA, pageB, day, ids, sameInstant, ISO_UTC, SQL_LEAK, quiet, maxAuditId, mustList, withoutViews, FORMULA_START, sameCell, eventText, setUpApiFixture } from './api-fixture.ts';

setUpApiFixture();

test('[L08] combined filters use AND, and empty filter values mean unset', async () => {
  const d1 = day('2026-04-10T12:00:00.000Z');
  const d2 = day('2026-04-11T12:00:00.000Z');
  const grid: { actor: Person; action: string; at: Date; target: string }[] = [];

  for (const actor of [viewer, editor]) for (const action of ['gate.l08.x', 'gate.l08.y']) for (const [n, at] of [[1, d1], [2, d2]] as const) grid.push({ actor, action, at, target: `${actor.id.slice(0, 4)}-${action}-${n}` });
  await stack.auditMany(grid.map((g) => ({ actorId: g.actor.id, action: g.action, target: g.target, at: g.at })));
  await stack.auditMany([
    { actorId: viewer.id, action: 'space.appearance', target: spaceA.slug, at: d1 }, { actorId: editor.id, action: 'space.appearance', target: spaceA.slug, at: d1 },
    { actorId: viewer.id, action: 'space.appearance', target: spaceA.slug, at: d2 }, { actorId: viewer.id, action: 'space.appearance', target: spaceB.slug, at: d1 },
  ]);
  const targets = async (q: Record<string, string>) => mustList(await w.list({ ...q, limit: 200 }), JSON.stringify(q)).items.map((i) => i.target).sort();
  assert.deepEqual(await targets({ actorId: viewer.id, action: 'gate.l08.y', from: '2026-04-11', to: '2026-04-11' }), [`${viewer.id.slice(0, 4)}-gate.l08.y-2`]);
  assert.deepEqual(await targets({ actorId: editor.id, action: 'gate.l08.x' }), [`${editor.id.slice(0, 4)}-gate.l08.x-1`, `${editor.id.slice(0, 4)}-gate.l08.x-2`].sort());
  assert.deepEqual(await targets({ space: spaceA.slug, actorId: viewer.id, action: 'space.appearance', from: '2026-04-10', to: '2026-04-10' }), [spaceA.slug]);
  assert.deepEqual(await targets({ space: spaceA.slug, actorId: viewer.id, action: 'space.appearance', from: '2026-04-10', to: '2026-04-11' }), [spaceA.slug, spaceA.slug]);
  assert.deepEqual(await targets({ actorId: viewer.id, action: 'gate.l08.x', to: '2026-04-09' }), [], 'a filter was dropped silently');
  const unset = await targets({ actorId: '', action: 'gate.l08.x', space: '', pageId: '', from: '', to: '' });
  const set = await targets({ action: 'gate.l08.x' });
  assert.equal(set.length, 4);
  assert.deepEqual(unset, set, 'empty filters must mean unset');
});

test('[L09] a UTC day filter includes the first and last instant of each selected day, excludes the next midnight, with one-sided ranges and a leap day, under a non-UTC server', async () => {
  const stamps = ['2024-02-28T23:59:59.999Z', '2024-02-29T00:00:00.000Z', '2024-02-29T12:00:00.000Z', '2024-02-29T23:59:59.999Z', '2024-03-01T00:00:00.000Z', '2024-03-01T08:00:00.000Z'];
  await stack.auditMany(stamps.map((s) => ({ actorId: viewer.id, action: 'gate.l09', target: s, at: day(s) })));
  const seen = async (q: Record<string, string>) => mustList(await w.list({ action: 'gate.l09', limit: 200, ...q }), JSON.stringify(q)).items.map((i) => i.target).sort();
  assert.deepEqual(await seen({ from: '2024-02-29', to: '2024-02-29' }), stamps.slice(1, 4).sort(), 'one UTC day');
  assert.deepEqual(await seen({ from: '2024-02-29' }), stamps.slice(1).sort(), 'from alone includes that midnight and later');
  assert.deepEqual(await seen({ to: '2024-02-29' }), stamps.slice(0, 4).sort(), 'to alone includes the whole day and excludes the next midnight');
  assert.deepEqual(await seen({ from: '2024-02-28', to: '2024-03-01' }), [...stamps].sort(), 'a range across the leap day');
  assert.deepEqual(await seen({ from: '2024-03-01', to: '2024-03-01' }), stamps.slice(4).sort());
  const csv = parseCsv((await w.csv({ action: 'gate.l09', from: '2024-02-29', to: '2024-02-29' })).text).slice(1).map((r) => r[6]).sort();
  assert.deepEqual(csv, stamps.slice(1, 4).sort(), 'the CSV uses other day bounds than the list');

  for (const item of mustList(await w.list({ action: 'gate.l09' }), 'at format').items) assert.match(item.at, ISO_UTC);
});

test('[L10] impossible dates, a reversed range, bad UUIDs, bad cursors and bad limits get 400 and leak nothing', async () => {
  assert.equal((await w.list({ limit: 1 })).status, 200, 'control: a valid request works');

  const bad: [string, Record<string, string>][] = [
    ['impossible day', { from: '2024-02-30' }], ['non-leap Feb 29', { to: '2023-02-29' }], ['month 13', { from: '2024-13-01' }], ['short date', { from: '2024-2-1' }], ['compact date', { to: '20240201' }], ['words', { from: 'yesterday' }],
    ['reversed range', { from: '2024-03-02', to: '2024-03-01' }],
    ['actor not a UUID', { actorId: 'nope' }], ['actor with junk', { actorId: `${randomUUID()}x` }], ['actor SQL', { actorId: `${randomUUID()}'; DROP TABLE audit_log;--` }],
    ['cursor garbage', { cursor: 'not-a-cursor' }], ['cursor SQL', { cursor: `'; DROP TABLE audit_log; --` }], ['cursor unicode', { cursor: '日本語' }],
    ['limit 0', { limit: '0' }], ['limit negative', { limit: '-1' }], ['limit fractional', { limit: '1.5' }], ['limit 201', { limit: '201' }], ['limit words', { limit: 'abc' }],
  ];

  const before = await stack.tableCount('audit_log');

  for (const [name, q] of bad) {
    for (const [route, wire] of [['list', await w.list(q)], ['csv', await w.csv(q)]] as const) {
      if (route === 'csv' && ('limit' in q || 'cursor' in q)) continue; // the CSV takes neither
      assert.equal(wire.status, 400, `${name} (${route}): expected 400, got ${wire.status} ${wire.text.slice(0, 200)}`);
      assert.equal(wire.body?.items, undefined, `${name} (${route}): rows came back`);
      assert.ok(!SQL_LEAK.test(wire.text), `${name} (${route}): the answer exposes internals: ${wire.text.slice(0, 200)}`);
    }
  }

  assert.ok((await stack.tableCount('audit_log')) >= before, 'audit rows disappeared');
});

test('[L11] SQL metacharacters and wildcards in filters match only the literal text, never broaden the result or expose SQL', async () => {
  const at = day('2026-06-06T09:00:00.000Z');
  await stack.auditMany([{ actorId: viewer.id, action: 'gate.l11.a', target: 'one', at }, { actorId: viewer.id, action: 'gate.l11.b', target: 'two', at }, { actorId: viewer.id, action: "gate.l11.q'uote", target: 'three', at }]);
  assert.equal(mustList(await w.list({ action: 'gate.l11.a' }), 'control').items.length, 1);

  for (const value of ['%', '_', 'gate.l11.%', 'gate.l11._', '%.l11.a', "' OR '1'='1", "gate.l11.a' OR '1'='1", 'gate.l11.a;--', '\\', 'gate.l11.\\%', '\u0000']) {
    for (const key of ['action', 'space', 'pageId'] as const) {
      const wire = await w.list({ [key]: value, limit: 200 });

      if (wire.status === 400) { assert.ok(!SQL_LEAK.test(wire.text), `${key}=${JSON.stringify(value)} exposes internals`); continue; } // refusing is fine

      assert.equal(wire.status, 200, `${key}=${JSON.stringify(value)}: ${wire.status} ${wire.text.slice(0, 200)}`);
      assert.equal(wire.body.items.length, 0, `${key}=${JSON.stringify(value)} broadened the result to ${wire.body.items.length} rows`);
    }
  }

  assert.deepEqual(mustList(await w.list({ action: "gate.l11.q'uote" }), 'quote').items.map((i) => i.target), ['three'], 'a stored quote is selectable');
  assert.ok((await stack.tableCount('audit_log')) > 0 && (await stack.sql('SELECT 1 FROM audit_log LIMIT 1')).length === 1);
});

test('[L12] pages obey the limit, continue while rows remain, end with a null cursor, and an empty result is an empty list', async () => {
  const base = day('2026-06-07T09:00:00.000Z').getTime();
  await stack.auditMany(Array.from({ length: 450 }, (_, i) => ({ actorId: viewer.id, action: 'gate.l12.big', target: `n${i}`, at: new Date(base - i * 1000) })));
  await stack.auditMany(Array.from({ length: 7 }, (_, i) => ({ actorId: viewer.id, action: 'gate.l12.small', target: `s${i}`, at: new Date(base - i * 1000) })));

  const sizes = async (action: string, limit?: number) => {
    const out: number[] = [];
    let cursor: string | undefined;

    for (let page = 0; page < 700; page++) {
      const body = mustList(await w.list({ action, ...(limit ? { limit } : {}), ...(cursor ? { cursor } : {}) }), `${action} page ${page}`);
      out.push(body.items.length);

      if (body.nextCursor === null) return out;
      cursor = body.nextCursor;
    }

    return assert.fail('no end');
  };

  assert.deepEqual(await sizes('gate.l12.small', 3), [3, 3, 1]);
  assert.deepEqual(await sizes('gate.l12.small', 7), [7], 'a continuation after the final row');
  assert.deepEqual(await sizes('gate.l12.small', 8), [7]);
  assert.deepEqual(await sizes('gate.l12.big'), [50, 50, 50, 50, 50, 50, 50, 50, 50], 'the default limit is 50');
  assert.deepEqual(await sizes('gate.l12.big', 200), [200, 200, 50]);
  assert.deepEqual(await sizes('gate.l12.big', 100), [100, 100, 100, 100, 50]);
  const empty = mustList(await w.list({ action: `gate.nothing.${unique()}` }), 'empty');
  assert.deepEqual(empty, { items: [], nextCursor: null });
  const one = mustList(await w.list({ action: 'gate.l12.big', limit: 1 }), 'one');
  assert.equal(one.items.length, 1);
  assert.ok(one.nextCursor);
});

test('[L13] rows added during a traversal, including its own view events and ties at the cursor timestamp, never repeat or skip an existing row', async () => {
  const tie = day('2026-06-08T09:00:00.000Z');
  const base = tie.getTime();
  await stack.auditMany([
    ...Array.from({ length: 12 }, (_, i) => ({ actorId: editor.id, action: 'gate.l13', target: `tie${i}`, at: tie })),
    ...Array.from({ length: 20 }, (_, i) => ({ actorId: editor.id, action: 'gate.l13', target: `old${i}`, at: new Date(base - 1000 - i * 1000) })),
  ]);
  await quiet(w.admin.id);
  const existing = await stack.auditOracle(`action = 'gate.l13'`);
  const added = new Set<string>();

  const seen = await w.traverse({ action: 'gate.l13' }, 4, async (page) => {
    // between pages: a newer row, a row at the tie timestamp (a higher id), a row below everything, and a list request (a view event)
    for (const at of [new Date(), tie, new Date(base - 999_000)]) added.add(await stack.audit({ actorId: editor.id, action: 'gate.l13', target: `new-${page}`, at }));
    await w.list({ limit: 1 });
  });

  assert.equal(new Set(ids(seen)).size, seen.length, 'a row repeats');
  const existingSeen = seen.filter((i) => !added.has(i.id));
  assert.deepEqual(ids(existingSeen), ids(existing), 'an existing row was skipped, repeated or reordered');
  const sorted = [...seen].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime() || (BigInt(b.id) > BigInt(a.id) ? 1 : -1));
  assert.deepEqual(ids(seen), ids(sorted), 'the pages are not in at DESC, id DESC order');
});

test('[C01] the CSV holds every matching row in list order, independent of the page size, and honors the filters', async () => {
  const base = day('2026-06-09T09:00:00.000Z').getTime();
  await stack.auditMany(Array.from({ length: 620 }, (_, i) => ({ actorId: i % 2 ? editor.id : viewer.id, action: 'gate.c01', target: `row-${i}`, meta: { i }, at: new Date(base - Math.floor(i / 2) * 1000) })));
  const oracle = await stack.auditOracle(`action = 'gate.c01'`);
  const wire = await w.csv({ action: 'gate.c01' });
  assert.equal(wire.status, 200);
  const rows = parseCsv(wire.text);
  assert.deepEqual(rows[0], CSV_HEADER);
  assert.deepEqual(rows.slice(1).map((r) => r[0]), ids(oracle), 'the CSV is not the full filtered result in list order');
  const mine = parseCsv((await w.csv({ action: 'gate.c01', actorId: viewer.id })).text).slice(1);
  assert.equal(mine.length, 310);
  assert.ok(mine.every((r) => r[2] === viewer.id), 'the actor filter was ignored');
  const everything = parseCsv((await w.csv()).text).slice(1).filter((r) => r[5] !== 'activity.viewed');
  const allOracle = withoutViews(await stack.auditOracle());
  assert.deepEqual(everything.map((r) => r[0]), ids(allOracle), 'the unfiltered export is truncated or reordered');
});
