// Admin Activity gate, server cases L01 to L07 of FAILURE-LIST.md. The shared setup is api-fixture.ts.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from '@playwright/test';
import { unique, until, type AuditRow } from './harness.ts';
import { parseCsv, CSV_HEADER, type ActivityItem } from './world.ts';
import { BOOTSTRAP_EMAIL } from './env.ts';
import { stack, w, viewer, editor, spaceAdmin, admin2, spaceA, spaceB, pageA, pageB, day, ids, sameInstant, ISO_UTC, SQL_LEAK, quiet, maxAuditId, mustList, withoutViews, FORMULA_START, sameCell, eventText, setUpApiFixture } from './api-fixture.ts';

setUpApiFixture();

test('[L01] an unfiltered traversal returns every existing audit row once, in order, with all actor and target forms', async () => {
  const base = day('2026-06-15T12:00:00.000Z').getTime();
  const actions = ['page.created', 'page.updated', 'space.appearance', 'invite.created', 'token.created', 'gate.l01.custom'];
  const targets: (string | null)[] = [pageA, spaceA.slug, 'instance', null, randomUUID(), 'Ünïcode target 日本'];
  const actors = [viewer.id, editor.id, null, admin2.id];
  await stack.auditMany(Array.from({ length: 36 }, (_, i) => ({
    actorId: actors[i % actors.length], action: actions[i % actions.length]!, target: targets[i % targets.length],
    meta: i % 2 ? { n: i, nested: { list: [1, 'two', null], flag: true } } : null, at: new Date(base - Math.floor(i / 3) * 1000),
  })));
  await quiet(w.admin.id);
  const oracle = withoutViews(await stack.auditOracle());
  const seen = await w.traverse({}, 7);
  assert.equal(new Set(ids(seen)).size, seen.length, 'a row appears twice');
  const observed = withoutViews(seen);
  assert.deepEqual(ids(observed), ids(oracle), 'the traversal differs from the audit table in rows or order');
  observed.forEach((item, i) => {
    const row = oracle[i]!;
    assert.match(item.at, ISO_UTC);
    assert.ok(sameInstant(item.at, row.at), `row ${item.id}: time`);
    assert.equal(item.actor?.id ?? null, row.actor_id, `row ${item.id}: actor`);
    assert.equal(item.action, row.action);
    assert.equal(item.target, row.target);
    assert.deepEqual(item.meta, row.meta);
  });
  const known = observed.find((i) => i.actor?.id === viewer.id)!;
  assert.deepEqual(known.actor, { id: viewer.id, name: viewer.name, email: viewer.email });
});

test('[L02] a removed, missing or null actor, a null target and null metadata keep their row and take no one else\'s identity', async () => {
  const ghost = await w.person('ghost');
  await stack.audit({ actorId: ghost.id, action: 'gate.l02.ghost', target: pageA, meta: { n: 1 } });
  w.ok(await w.setup(`/api/users/${ghost.id}`, 'DELETE', {}, { cookie: w.admin.cookie }), 'remove the user');
  await stack.audit({ actorId: null, action: 'gate.l02.guest', target: null, meta: null, at: day('2026-06-14T10:00:00.000Z') });
  const orphan = await stack.audit({ actorId: ghost.id, action: 'gate.l02.orphan', target: 'x', meta: { n: 2 } });
  await stack.sql('UPDATE audit_log SET actor_id = NULL WHERE id = $1', [orphan]); // the state after the FK sets a deleted actor to null

  const one = async (action: string) => {
    const body = mustList(await w.list({ action }), action);
    assert.equal(body.items.length, 1, `${action}: the row is missing`);

    return body.items[0]!;
  };

  const guest = await one('gate.l02.guest');
  assert.equal(guest.actor, null, 'a guest has no actor');
  assert.equal(guest.target, null);
  assert.equal(guest.meta, null);
  assert.equal((await one('gate.l02.orphan')).actor, null, 'an actor that no longer exists must be null, not another person');
  const removed = await one('gate.l02.ghost');
  assert.ok(removed.actor === null || removed.actor.id === ghost.id, 'a removed user\'s row is attributed to nobody else');
  assert.equal(mustList(await w.list({ actorId: randomUUID() }), 'unknown actor').items.length, 0);
  const all = await w.traverse({}, 200);

  for (const action of ['gate.l02.guest', 'gate.l02.orphan', 'gate.l02.ghost']) assert.ok(all.some((i) => i.action === action), `${action} vanished from the unfiltered list`);
});

test('[L03] rows with one timestamp keep a stable id order across pages and a bigint id keeps every digit in JSON, paging and CSV', async () => {
  const at = day('2026-05-05T05:05:05.005Z');
  const big = ['9007199254740993', '9007199254740992', '9007199254740991', '9007199254740995'];

  for (const id of big) await stack.audit({ actorId: viewer.id, action: 'gate.l03', target: `big-${id}`, at, id });

  for (let i = 0; i < 9; i++) await stack.audit({ actorId: viewer.id, action: 'gate.l03', target: `tie-${i}`, at });
  const oracle = await stack.auditOracle(`action = 'gate.l03'`);
  assert.equal(oracle[0]!.id, '9007199254740995');
  const pages = await w.traverse({ action: 'gate.l03' }, 2);
  assert.deepEqual(ids(pages), ids(oracle), 'tied rows must sort by id descending, whole ids');
  const again = await w.traverse({ action: 'gate.l03' }, 5);
  assert.deepEqual(ids(again), ids(oracle), 'a different page size gives another order');
  const csv = parseCsv((await w.csv({ action: 'gate.l03' })).text);
  assert.deepEqual(csv.slice(1).map((r) => r[0]), ids(oracle), 'CSV ids lose digits or change order');
});

test('[L04] the person filter compares the user id, also when two people share a display name', async () => {
  const twinA = await w.person('twina');
  const twinB = await w.person('twinb');
  await stack.sql('UPDATE users SET name = $1 WHERE id = ANY($2::uuid[])', ['Casey Brightwater', [twinA.id, twinB.id]]);
  const at = day('2026-06-01T09:00:00.000Z');
  await stack.auditMany([
    { actorId: twinA.id, action: 'gate.l04', target: 'a1', at }, { actorId: twinA.id, action: 'gate.l04', target: 'a2', at },
    { actorId: twinB.id, action: 'gate.l04', target: 'b1', at }, { actorId: viewer.id, action: 'gate.l04', target: 'v1', at }, { actorId: null, action: 'gate.l04', target: 'g1', at },
  ]);
  const targetsOf = async (actorId: string) => mustList(await w.list({ actorId, action: 'gate.l04' }), 'by actor').items.map((i) => i.target).sort();
  assert.deepEqual(await targetsOf(twinA.id), ['a1', 'a2']);
  assert.deepEqual(await targetsOf(twinB.id), ['b1']);
  assert.deepEqual(await targetsOf(viewer.id), ['v1']);
  const csv = parseCsv((await w.csv({ actorId: twinB.id, action: 'gate.l04' })).text);
  assert.deepEqual(csv.slice(1).map((r) => r[6]), ['b1']);
});

test('[L05] the action filter matches the exact action, never a prefix, suffix or substring, and selects any stored action', async () => {
  const at = day('2026-06-02T09:00:00.000Z');

  for (const action of ['page.update', 'page.updated', 'page.update.bulk', 'PAGE.UPDATE', 'space.page.update', 'page.updat']) await stack.audit({ actorId: viewer.id, action, target: `t-${action}`, at });
  const exact = mustList(await w.list({ action: 'page.update' }), 'page.update').items;
  assert.deepEqual(exact.map((i) => i.action), ['page.update'], 'only the exact action');
  assert.deepEqual(mustList(await w.list({ action: 'page.updat' }), 'prefix').items.map((i) => i.action), ['page.updat']);
  const stored = (await stack.sql<{ action: string }>(`SELECT DISTINCT action FROM audit_log WHERE action <> 'activity.viewed'`)).map((r) => r.action);
  assert.ok(stored.length > 8, 'fixture: many actions are stored');

  for (const action of stored) {
    const items = mustList(await w.list({ action, limit: 200 }), action).items;
    assert.ok(items.length > 0, `${action} is stored but the filter finds nothing`);
    assert.ok(items.every((i) => i.action === action), `${action}: other actions came back`);
  }
});

test('[L06] the space filter lists direct space events and events on pages of that space, and not a space with a shared slug prefix or an unrelated action with the same text', async () => {
  const at = day('2026-06-03T09:00:00.000Z');
  await stack.auditMany([
    { actorId: spaceAdmin.id, action: 'space.appearance', target: spaceA.slug, meta: { files: ['x'] }, at },
    { actorId: spaceAdmin.id, action: 'space.appearance', target: spaceB.slug, meta: { files: ['y'] }, at },
    { actorId: editor.id, action: 'gate.l06.page', target: pageA, at },
    { actorId: editor.id, action: 'gate.l06.page', target: pageB, at },
    { actorId: editor.id, action: 'token.revoked', target: spaceA.slug, at }, // an unrelated action whose target has the slug as text
    { actorId: editor.id, action: 'token.revoked', target: spaceB.slug, at },
  ]);
  const key = (i: ActivityItem) => `${i.action}:${i.target}`;
  const a = mustList(await w.list({ space: spaceA.slug, limit: 200 }), 'space A').items.filter((i) => !['activity.viewed'].includes(i.action)).map(key);
  assert.ok(a.includes(`space.appearance:${spaceA.slug}`), 'a direct event of the space is missing');
  assert.ok(a.includes(`gate.l06.page:${pageA}`), 'an event on a page that is in the space is missing');
  assert.ok(!a.includes(`space.appearance:${spaceB.slug}`) && !a.includes(`gate.l06.page:${pageB}`), 'the space with the longer slug leaked in');
  assert.ok(!a.includes(`token.revoked:${spaceA.slug}`), 'an unrelated action with the slug as text was taken for a space event');
  const b = mustList(await w.list({ space: spaceB.slug, limit: 200 }), 'space B').items.map(key);
  assert.ok(b.includes(`space.appearance:${spaceB.slug}`) && b.includes(`gate.l06.page:${pageB}`));
  assert.ok(!b.includes(`space.appearance:${spaceA.slug}`) && !b.includes(`gate.l06.page:${pageA}`), 'the space with the shorter slug leaked in');
  const csv = parseCsv((await w.csv({ space: spaceB.slug })).text).slice(1).map((r) => `${r[5]}:${r[6]}`);
  assert.ok(csv.includes(`gate.l06.page:${pageB}`) && !csv.includes(`gate.l06.page:${pageA}`), 'the CSV ignores the space filter');
});

test('[L07] [L15] the page filter matches the exact stored page target, also after the page is deleted, and no live page is needed; rows of a deleted page stay in the log', async () => {
  const doomed = await w.page(spaceA, 'Doomed page');
  const kept = await w.page(spaceA, 'Kept page');
  const at = day('2026-06-04T09:00:00.000Z');
  await stack.auditMany([
    { actorId: editor.id, action: 'gate.l07', target: doomed, at }, { actorId: editor.id, action: 'gate.l07.other', target: doomed, at },
    { actorId: editor.id, action: 'gate.l07', target: kept, at }, { actorId: editor.id, action: 'gate.l07', target: `${doomed}x`, at }, { actorId: editor.id, action: 'gate.l07', target: doomed.slice(0, -1), at },
  ]);
  const targetsOf = async (pageId: string) => mustList(await w.list({ pageId, limit: 200 }), 'page').items.filter((i) => i.action.startsWith('gate.l07')).map((i) => `${i.action}:${i.target}`).sort();
  assert.deepEqual(await targetsOf(doomed), [`gate.l07.other:${doomed}`, `gate.l07:${doomed}`].sort());
  w.ok(await w.setup(`/api/pages/${doomed}`, 'DELETE', undefined, { cookie: w.admin.cookie }), 'delete the page');
  assert.deepEqual(await targetsOf(doomed), [`gate.l07.other:${doomed}`, `gate.l07:${doomed}`].sort(), 'rows of a deleted page vanish from the page filter');
  assert.deepEqual(await targetsOf(kept), [`gate.l07:${kept}`]);
  const all = await w.traverse({}, 200);
  assert.equal(all.filter((i) => i.target === doomed).length, 2, 'rows of a deleted page vanish from the unfiltered log');
});
