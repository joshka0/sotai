import assert from 'node:assert/strict';
import { Client } from 'pg';
import { until } from './stack.ts';
import { exclusiveRequests } from './oracles.ts';
import type { CaseContext } from './case-context.ts';

export function concurrencyCases(context: CaseContext) {
  const { w, add, peer, main, asyncWork, eventCount } = context;
  add('W05.concurrent-workers', 'simultaneous claims never send one live row twice', async () => {
    const page = await w.baseline(); const replica = await peer();
    const blocker = new Client({ connectionString: w.stack.databaseUrl() }); await blocker.connect();
    const work: Promise<void>[] = []; let completed = 0;
    w.fake.plan('delivered', 'both-workers'); w.fake.plan('delivered', 'both-workers');

    try {
      await blocker.query('BEGIN'); await blocker.query('LOCK TABLE task_reminders IN EXCLUSIVE MODE');

      for (const instance of [main(), replica]) {
        const running = w.work(instance).then(() => { completed++; }); void running.catch(() => undefined); work.push(running);
      }

      await until(async () => Number((await w.db.query("SELECT count(*) FROM pg_locks WHERE relation='task_reminders'::regclass AND NOT granted")).rows[0].count) === 2, 'both workers blocked at claim');
      await blocker.query('ROLLBACK');
      await w.sent(page);
      await until(() => completed > 0 || eventCount() > 1, 'non-owner completes while owner request is held');
      exclusiveRequests(w.fake.requests); assert.equal(eventCount(), 1);
      const held = await w.row(page); assert.equal(held.status, 'pending'); assert.ok(held.claim_id); assert.equal(held.next_attempt_at.getTime(), w.stack.now + 120000);
    } finally {
      await blocker.query('ROLLBACK'); await blocker.end(); w.fake.release('both-workers'); await Promise.all(work);
    }

    await w.settled(page, 'delivered');
  });
  add('W06.crash', 'dead worker lease is reclaimed at two minutes with same id', async () => {
    const page = await w.baseline(); const replica = await peer(); w.fake.plan('delivered', 'dead-worker');
    const work = asyncWork(); const observed = work.catch(() => undefined);
    await w.sent(page); const first = await w.row(page); await w.stack.stop(main());
    await until(() => !w.fake.requests[0].active, 'dead connection closes');
    await w.stack.clock(first.next_attempt_at.getTime() - 1); await w.work(replica); assert.equal(eventCount(), 1);
    await w.stack.clock(first.next_attempt_at.getTime()); await w.work(replica); await w.settled(page, 'delivered');
    assert.equal(eventCount(), 2); assert.equal(w.fake.requests[1].events[0].id, first.id); await observed;
    await w.stack.stop(replica); await w.stack.start();
  });
  add('W11.before-send', 'expired claimant cannot send after a new claim commits', async () => {
    const page = await w.baseline(); const replica = await peer(); const old = main();
    await w.stack.command(old, 'hold-claim', { name: 'stale-before-send' }); const work = asyncWork();

    try {
      await until(() => old.barriers.has('stale-before-send'), 'old worker held after claim'); const first = await w.row(page); assert.ok(first.claim_id);
      await w.stack.clock(first.next_attempt_at.getTime()); w.fake.plan('delivered', 'new-owner'); const newer = w.work(replica); void newer.catch(() => undefined);

      try {
        await w.sent(page); const second = await w.row(page); assert.notEqual(second.claim_id, first.claim_id);
        await w.stack.command(old, 'release-claim', { name: 'stale-before-send' }); await work; assert.equal(eventCount(), 1, 'stale worker cannot send');
        assert.equal((await w.row(page)).claim_id, second.claim_id); assert.equal((await w.row(page)).status, 'pending');
      } finally { w.fake.release('new-owner'); await newer; }
    } finally { await w.stack.command(old, 'release-claim', { name: 'stale-before-send' }); await work; }

    await w.settled(page, 'delivered');
  });
  add('W11.late-result', 'late result from an old claim cannot settle the new owner row', async () => {
    const page = await w.baseline(); const replica = await peer(); w.fake.plan('delivered', 'old-result'); const oldWork = asyncWork();

    try {
      await w.sent(page); const first = await w.row(page); await w.stack.clock(first.next_attempt_at.getTime());
      w.fake.plan('no_chat', 'new-result'); const newWork = w.work(replica); void newWork.catch(() => undefined);

      try {
        await until(() => eventCount() === 2, 'second claim sends'); const second = await w.row(page); assert.notEqual(first.claim_id, second.claim_id);
        w.fake.release('old-result'); await oldWork; const still = await w.row(page);
        assert.equal(still.status, 'pending'); assert.equal(still.claim_id, second.claim_id); assert.equal(still.settled_at, null);
      } finally { w.fake.release('new-result'); await newWork; }
    } finally { w.fake.release('old-result'); await oldWork; }

    await w.settled(page, 'no_chat');
  });

  for (const terminal of ['delivered', 'no_chat', 'dropped'] satisfies ('delivered' | 'no_chat' | 'dropped')[]) {
    add(`W12.expiry-${terminal}`, `expiry sweep preserves ${terminal} status and settlement`, async () => {
      const page = await w.baseline();

      if (terminal === 'dropped') await w.change(page, { state: 'Done' });
      else w.fake.plan(terminal);
      await w.work(); const settled = await w.settled(page, terminal); const sent = eventCount();
      await w.stack.clock('2026-11-05T07:00:00Z'); await w.work(); await w.scan(); await w.work();
      const after = await w.row(page); assert.equal(after.status, terminal); assert.deepEqual(after.settled_at, settled.settled_at); assert.equal(eventCount(), sent);
    });
    add(`W12.stale-${terminal}`, `stale worker preserves new owner's ${terminal} row`, async () => {
      const page = await w.baseline(); const replica = await peer(); const old = main();
      await w.stack.command(old, 'hold-claim', { name: `terminal-${terminal}` }); const work = asyncWork();

      try {
        await until(() => old.barriers.has(`terminal-${terminal}`), 'old claim held'); const first = await w.row(page);
        await w.stack.clock(first.next_attempt_at.getTime());

        if (terminal === 'dropped') await w.change(page, { state: 'Done' }); else w.fake.plan(terminal);
        await w.work(replica); const settled = await w.settled(page, terminal); const count = eventCount();
        await w.change(page, { state: terminal === 'dropped' ? 'Todo' : 'Done' });
        await w.stack.command(old, 'release-claim', { name: `terminal-${terminal}` }); await work;
        const after = await w.row(page); assert.equal(after.status, terminal); assert.deepEqual(after.settled_at, settled.settled_at); assert.equal(eventCount(), count);
      } finally { await w.stack.command(old, 'release-claim', { name: `terminal-${terminal}` }); await work; }
    });
  }
}
