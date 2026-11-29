// Admin Activity gate, server cases C02 to V04 of FAILURE-LIST.md. The shared setup is api-fixture.ts.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from '@playwright/test';
import { unique, until, type AuditRow } from './harness.ts';
import { parseCsv, CSV_HEADER, type ActivityItem } from './world.ts';
import { BOOTSTRAP_EMAIL } from './env.ts';
import { stack, w, viewer, editor, spaceAdmin, admin2, spaceA, spaceB, pageA, pageB, day, ids, sameInstant, ISO_UTC, SQL_LEAK, quiet, maxAuditId, mustList, withoutViews, FORMULA_START, sameCell, eventText, setUpApiFixture } from './api-fixture.ts';

setUpApiFixture();

test('[C02] commas, quotes, CR/LF, Unicode, nulls and JSON metadata survive a standard CSV parse', async () => {
  const tricky = await w.person('csvtricky');
  const name = 'Zoë "Zed" O\'Brien, Jr.\nSecond line';
  await stack.sql('UPDATE users SET name = $1 WHERE id = $2', [name, tricky.id]);
  const at = day('2026-06-10T09:00:00.000Z');

  const cases: { target: string | null; meta: Record<string, unknown> | null }[] = [
    { target: 'plain, with comma', meta: { a: 1 } }, { target: 'say "hello" ""', meta: { quote: 'He said "hi", then left' } }, { target: 'line1\r\nline2\nline3\rline4', meta: { text: 'a\r\nb' } },
    { target: 'Ünïcode 日本語 😀 ñ', meta: { emoji: '😀', nested: { arr: [1, 'x,y', null, { deep: '"q"' }] } } }, { target: null, meta: null }, { target: ' leading and trailing ', meta: { empty: '' } },
  ];

  await stack.auditMany(cases.map((c, i) => ({ actorId: i === 4 ? null : tricky.id, action: `gate.c02.${i}`, target: c.target, meta: c.meta, at: new Date(at.getTime() - i * 1000) })));
  const rows = parseCsv((await w.csv({ from: '2026-06-10', to: '2026-06-10' })).text);
  assert.deepEqual(rows[0], CSV_HEADER);

  for (const row of rows.slice(1)) assert.equal(row.length, 8, `a row has ${row.length} cells: ${JSON.stringify(row).slice(0, 200)}`);
  const byAction = new Map(rows.slice(1).map((r) => [r[5], r]));
  cases.forEach((c, i) => {
    const row = byAction.get(`gate.c02.${i}`)!;
    assert.ok(row, `gate.c02.${i} is missing`);
    assert.ok(sameCell(row[6]!, c.target ?? ''), `target ${i}: ${JSON.stringify(row[6])}`);
    assert.deepEqual(row[7] === '' ? null : JSON.parse(row[7]!), c.meta, `meta ${i}`);

    if (i === 4) assert.deepEqual([row[2], row[3], row[4]], ['', '', ''], 'a null actor leaves its cells empty');
    else assert.deepEqual([row[2], row[3], row[4]], [tricky.id, name, tricky.email]);
  });
});

test('[C03] text that starts a spreadsheet formula (=, +, -, @, tab, CR) is neutralized in every text column and stays readable', async () => {
  const starts = ['=HYPERLINK("http://example.com/x","click")', '+1+1', '-2+3', '@SUM(A1:A9)', '\t=1+1', '\r=1+1', '=cmd|\' /C calc\'!A0'];
  const attacker = await w.person('formula');
  await stack.sql('UPDATE users SET name = $1 WHERE id = $2', [starts[0], attacker.id]);
  const at = day('2026-06-11T09:00:00.000Z');
  await stack.auditMany(starts.map((s, i) => ({ actorId: attacker.id, action: s, target: starts[(i + 1) % starts.length]!, meta: { note: s, [s]: s }, at: new Date(at.getTime() - i * 1000) })));
  const rows = parseCsv((await w.csv({ actorId: attacker.id, from: '2026-06-11', to: '2026-06-11' })).text);
  const data = rows.slice(1).filter((r) => r[5] !== 'activity.viewed');
  assert.equal(data.length, starts.length);

  for (const row of data) {
    row.forEach((cell, col) => assert.ok(!FORMULA_START.test(cell), `column ${CSV_HEADER[col]} starts with a formula character: ${JSON.stringify(cell)}`));
    assert.ok(sameCell(row[3]!, starts[0]!), `actor name unreadable: ${JSON.stringify(row[3])}`);
    const i = starts.findIndex((s) => sameCell(row[5]!, s));
    assert.ok(i >= 0, `action unreadable: ${JSON.stringify(row[5])}`);
    assert.ok(sameCell(row[6]!, starts[(i + 1) % starts.length]!), `target unreadable: ${JSON.stringify(row[6])}`);
    assert.deepEqual(JSON.parse(row[7]!), { note: starts[i], [starts[i]!]: starts[i] }, 'metadata is JSON inside the cell');
  }
});

test('[C04] the CSV answers with a CSV type and a download name that untrusted filter text cannot change', async () => {
  const wire = await w.csv({ action: 'token.created' });
  assert.equal(wire.status, 200);
  assert.match(wire.headers.get('content-type') ?? '', /^text\/csv\b/i);
  const disposition = wire.headers.get('content-disposition') ?? '';
  assert.match(disposition, /^attachment;\s*filename\*?=("?)[\w.\-']+\.csv\1(;|$)/i, `download disposition: ${disposition}`);
  const hostile = await w.csv({ action: 'x"; filename=evil.exe\r\nSet-Cookie: evil=1', space: '../../etc/passwd', pageId: '<script>alert(1)</script>' });
  assert.ok([200, 400].includes(hostile.status), `hostile filters answered ${hostile.status}`);
  assert.equal(hostile.headers.get('set-cookie'), null, 'filter text injected a header');
  const hostileDisposition = hostile.headers.get('content-disposition') ?? '';
  assert.ok(!/evil|passwd|script/i.test(hostileDisposition), `filter text reached the filename: ${hostileDisposition}`);

  if (hostile.status === 200) assert.match(hostileDisposition, /^attachment/i);
});

test('[C05] an empty result exports the header row only, and a refused query exports no CSV, SQL error or stack', async () => {
  const empty = await w.csv({ action: `gate.nothing.${unique()}` });
  assert.equal(empty.status, 200);
  assert.match(empty.headers.get('content-type') ?? '', /^text\/csv\b/i);
  assert.deepEqual(parseCsv(empty.text), [CSV_HEADER]);
  assert.equal(empty.text.split(/\r?\n/)[0], CSV_HEADER.join(','));
  const bad = await w.csv({ from: '2024-02-30' });
  assert.equal(bad.status, 400);
  assert.ok(!/^text\/csv/i.test(bad.headers.get('content-type') ?? ''), 'an error is not a CSV');
  assert.ok(!SQL_LEAK.test(bad.text), bad.text.slice(0, 200));
});

test('[C06] an export holds no row its own request inserted, records one view event, and ends', async () => {
  await quiet(w.admin.id);
  const maxId = await maxAuditId();
  const wire = await w.csv();
  assert.equal(wire.status, 200);
  const rows = parseCsv(wire.text).slice(1);
  assert.ok(rows.length > 600, 'fixture: a large export');
  // L03 seeds ids above 2^53 on purpose: only ids that the sequence handed out after the start count as the export's own.
  assert.deepEqual(rows.filter((r) => BigInt(r[0]!) > BigInt(maxId) && BigInt(r[0]!) < 2n ** 52n), [], 'the export contains rows inserted after it started');
  await until(async () => (await stack.auditOracle(`id > $1 AND action = 'activity.viewed'`, [maxId])).length >= 1, 10_000, 'the export view event');
  await delay(1500);
  assert.equal((await stack.auditOracle(`id > $1 AND action = 'activity.viewed'`, [maxId])).length, 1, 'one export records one view event, not one per row or chunk');
});

test('[V01] a successful list, including an empty result, leaves one activity.viewed row for the admin', async () => {
  for (const q of [{ limit: 3 }, { action: `gate.nothing.${unique()}` }]) {
    await quiet(w.admin.id);
    const before = (await stack.viewEvents(w.admin.id)).length;
    mustList(await w.list(q), JSON.stringify(q));
    await until(async () => (await stack.viewEvents(w.admin.id)).length > before, 10_000, `a view row after ${JSON.stringify(q)}`);
    await delay(500);
    assert.equal((await stack.viewEvents(w.admin.id)).length, before + 1, 'exactly one view event per request');
  }

  const other = await stack.viewEvents(admin2.id);
  const mark = other.length;
  mustList(await w.list({ limit: 1 }, { cookie: admin2.cookie }), 'second admin');
  await until(async () => (await stack.viewEvents(admin2.id)).length > mark, 10_000, 'the second admin\'s own view row');
});

test('[V02] a CSV export records a view event for the requesting admin, not the filtered person, and tells it from a list', async () => {
  await quiet(w.admin.id);
  const maxId = await maxAuditId();
  mustList(await w.list({ actorId: viewer.id, limit: 5 }), 'list');
  await until(async () => (await stack.auditOracle(`id > $1 AND action = 'activity.viewed'`, [maxId])).length >= 1, 10_000, 'list view');
  const afterList = await maxAuditId();
  assert.equal((await w.csv({ actorId: viewer.id })).status, 200);
  await until(async () => (await stack.auditOracle(`id > $1 AND action = 'activity.viewed'`, [afterList])).length >= 1, 10_000, 'export view');
  await delay(400);
  const [listEvent] = await stack.auditOracle(`id > $1 AND id <= $2 AND action = 'activity.viewed'`, [maxId, afterList]);
  const [exportEvent] = await stack.auditOracle(`id > $1 AND action = 'activity.viewed'`, [afterList]);
  assert.equal(listEvent!.actor_id, w.admin.id);
  assert.equal(exportEvent!.actor_id, w.admin.id, 'the export event names the filtered person instead of the requester');
  assert.notEqual(eventText(listEvent!), eventText(exportEvent!), 'a list and an export leave the same event');
  assert.match(eventText(exportEvent!), /export|csv/i, 'the export event does not say it is an export');
  assert.doesNotMatch(eventText(listEvent!), /export|csv/i, 'the list event says it is an export');
});

test('[V03] refused, unauthenticated, invalid and failed requests record no view event', async () => {
  const pat = await w.pat(w.admin, ['read']);
  await quiet(w.admin.id);
  const maxId = await maxAuditId();

  const refusals = [
    w.http('/api/admin/activity'), w.http('/api/admin/activity.csv'),
    w.list({}, { cookie: viewer.cookie }), w.csv({}, { cookie: spaceAdmin.cookie }), w.list({}, { token: pat }), w.csv({}, { token: pat }),
    w.list({ limit: 0 }), w.list({ from: '2024-02-30' }), w.csv({ actorId: 'nope' }), w.list({ cursor: 'garbage' }),
  ];

  const statuses = (await Promise.all(refusals)).map((r) => r.status);
  assert.ok(statuses.every((s) => [400, 401, 403].includes(s)), `fixture: every request is refused (${statuses})`);
  await delay(1200);
  assert.deepEqual(await stack.auditOracle(`id > $1 AND action = 'activity.viewed'`, [maxId]), [], 'a refused request recorded a view');
  mustList(await w.list({ limit: 1 }), 'control');
  await until(async () => (await stack.auditOracle(`id > $1 AND action = 'activity.viewed'`, [maxId])).length >= 1, 10_000, 'the control view');
});

test('[V04] one request leaves a bounded, stable number of view events and no stream of new ones', async () => {
  await quiet(w.admin.id);
  const before = (await stack.viewEvents(w.admin.id)).length;
  mustList(await w.list({ limit: 50 }), 'list');
  await w.settledViews(w.admin.id, before + 1);
  const counts: number[] = [];

  for (let i = 0; i < 6; i++) { await delay(500); counts.push((await stack.viewEvents(w.admin.id)).length); }

  assert.equal(new Set(counts).size, 1, `view events keep growing without requests: ${counts}`);
  assert.equal(counts[0], before + 1);
});
