import assert from 'node:assert/strict';
import { until, instant } from './stack.ts';
import type { CaseContext } from './case-context.ts';

export function eligibilityCases(context: CaseContext) {
  const { w, add, oneDelivery, eventCount } = context;
  add('E01.open', 'open task sends exactly one matching event', () => oneDelivery().then(() => undefined));
  add('E01.missing-state', 'missing state is open', () => oneDelivery({ state: undefined }).then(() => undefined));
  add('E02.boundary', '08:59:59 local has no row; 09:00:00 has one', async () => {
    await w.need(); await w.stack.clock('2026-11-04T06:59:59Z'); const page = await w.task(); await w.scan(); await w.work();
    assert.deepEqual(await w.rows(page), []); assert.equal(eventCount(), 0);
    await w.stack.clock(instant); await w.scan(); await w.work(); assert.equal((await w.sent(page)).length, 1);
  });

  for (const state of ['Done', 'Closed', 'Cancelled']) {
    add(`E03.${state.toLowerCase()}-case`, `${state} is case-insensitive`, () => w.negative({ state: state.toUpperCase() }));
    add(`E03.${state.toLowerCase()}-spaces`, `${state} is trimmed`, () => w.negative({ state: `  ${state}  ` }));
  }

  for (const [name, due] of [['yesterday', '2026-11-03'], ['tomorrow', '2026-11-05']]) add(`E04.${name}`, `${name} is not reminded today`, () => w.negative({ due }));
  add('E05.local-today', 'UTC yesterday but Helsinki today is included', async () => { await oneDelivery({ due: '2026-11-03T23:30:00Z' }); });
  add('E05.local-tomorrow', 'UTC today but Helsinki tomorrow is excluded', () => w.negative({ due: '2026-11-04T23:30:00Z' }));

  for (const trigger of ['unreadable', 'disabled', 'system', 'missing']) add(`E06.${trigger}`, `exclude ${trigger} assignee while sending to reader`, async () => {
    await w.need(); let username = w.other.username; let id = w.other.id;

    if (trigger === 'unreadable') { username = w.outsider.username; id = w.outsider.id; }

    if (trigger === 'missing') { username = 'no-such-invented-user'; id = '00000000-0000-4000-8000-000000000000'; }

    if (trigger === 'disabled') await w.fixture(`/api/users/${id}`, 'PATCH', { disabled: true });

    if (trigger === 'system') await w.db.query('UPDATE users SET is_system=true WHERE id=$1', [id]);

    try {
      const page = await w.task({ assignee: [`@${username}`, `@${w.reader.username}`] }); await w.scan(); await w.work();
      const rows = await w.rows(page); assert.equal(rows.length, 1); assert.equal(rows[0].user_id, w.reader.id);
      assert.deepEqual((await w.sent(page)).map(e => e.user.id), [w.reader.id]);
    } finally {
      if (trigger === 'disabled') await w.fixture(`/api/users/${id}`, 'PATCH', { disabled: false });

      if (trigger === 'system') await w.db.query('UPDATE users SET is_system=false WHERE id=$1', [id]);
    }
  });
  add('E07.person-properties', 'two declared person properties create one row per user', async () => {
    await w.need(); const page = await w.task({ assignee: [`@${w.reader.username}`, `@${w.other.username}`], reviewer: `@${w.other.username}` });
    await w.scan(); await w.work(); await until(() => eventCount() === 2, 'two assignee events');
    assert.deepEqual((await w.rows(page)).map(r => r.user_id).sort(), [w.reader.id, w.other.id].sort());
    assert.deepEqual((await w.sent(page)).map(e => e.user.id).sort(), [w.reader.id, w.other.id].sort());
  });
  add('E08.trash', 'trashed document is excluded', () => w.negative({}, { trash: true }));
  add('E08.non-document', 'non-document page is excluded even with due front matter', () => w.negative({}, { kind: 'board' }));

  for (const [name, due] of [['text', 'not a date'], ['empty', ''], ['number', 17]] satisfies [string, unknown][]) add(`E09.${name}`, `invalid ${name} due is skipped and scan continues`, () => w.negative({ due }));
}
