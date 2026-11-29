import assert from 'node:assert/strict';
import { z } from 'zod';
import { until, audience } from './stack.ts';
import { retryOracle, tokenOracle } from './oracles.ts';
import type { Outcome } from './fake.ts';
import { field, type CaseContext } from './case-context.ts';

export function deliveryCases(context: CaseContext) {
  const { w, add, asyncWork, eventCount } = context;

  for (const trigger of ['finished', 'unassigned', 'unreadable', 're-dated']) add(`W01.${trigger}`, `${trigger} after scan drops without send`, async () => {
    const page = await w.baseline();

    if (trigger === 'finished') await w.change(page, { state: 'Done' });

    if (trigger === 'unassigned') await w.change(page, { assignee: null });

    if (trigger === 'unreadable') await w.fixture(`/api/nodes/${page}/restriction`, 'PUT');

    if (trigger === 're-dated') await w.change(page, { due: '2026-11-05' });
    await w.work(); const row = await w.settled(page, 'dropped'); assert.ok(row.settled_at); assert.equal(eventCount(), 0);
  });

  for (const outcome of ['5xx', 'timeout', 'missing', 'retry'] satisfies Outcome[]) add(`W02.${outcome}`, `${outcome} retries with stable id and capped backoff`, async () => {
    const page = await w.baseline(); const first = await w.row(page);

    for (let failure = 0; failure < 6; failure++) {
      const before = await w.row(page); w.fake.plan(outcome); const count = eventCount(); await w.work();
      await until(async () => (await w.row(page)).attempts === before.attempts + 1, 'failed attempt recorded', outcome === 'timeout' ? 65000 : 6000);
      const after = await w.row(page); retryOracle(before, after, w.stack.now);
      assert.equal(eventCount(), count + 1); assert.equal(w.fake.requests.at(-1)?.events[0].id, first.id);
      await w.stack.clock(after.next_attempt_at.getTime() - 1); await w.work(); assert.equal(eventCount(), count + 1, 'not before backoff');
      await w.stack.clock(after.next_attempt_at.getTime());
    }

    w.fake.plan('delivered'); await w.work(); await w.settled(page, 'delivered');
    assert.ok(w.fake.requests.every(r => r.events.every(e => e.id === first.id)));
  });

  for (const status of ['no_chat', 'delivered'] satisfies Outcome[]) add(status === 'no_chat' ? 'W03.no-chat' : 'W04.delivered', `${status} settles and never retries`, async () => {
    const page = await w.baseline(); w.fake.plan(status); await w.work(); const row = await w.settled(page, status); assert.ok(row.settled_at);
    await w.stack.clock(w.stack.now + 10 * 60000); await w.work(); await w.scan(); await w.work(); assert.equal((await w.sent(page)).length, 1);
  });
  add('W07.midnight', 'pending row expires at Helsinki midnight, before UTC midnight', async () => {
    const page = await w.baseline(); w.fake.plan('retry'); await w.work();
    await until(async () => (await w.row(page)).attempts === 1, 'pending failed attempt');
    await w.stack.clock('2026-11-04T22:00:00Z'); await w.work(); const row = await w.settled(page, 'expired'); assert.ok(row.settled_at);
    await w.stack.clock('2026-11-05T07:00:00Z'); await w.scan(); await w.work(); assert.equal((await w.sent(page)).length, 1);
  });
  add('W08.event-token', 'event JWT verifies against live JWKS and has event-only claims', async () => {
    const page = await w.baseline(); await w.work(); await w.sent(page);
    const jwks = z.object({ keys: z.array(z.record(z.string(), z.unknown())) }).parse((await w.fixture('/.well-known/jwks.json')).body);

    for (const key of jwks.keys) for (const privateField of ['d', 'p', 'q', 'k']) assert.ok(!(privateField in key));

    for (const request of w.fake.requests) await tokenOracle(request.token, jwks, w.stack.base, audience, w.stack.now);
  });
  add('W09.mcp', 'a genuine freshly emitted event token is refused at MCP', async () => {
    const page = await w.baseline(); await w.work(); await w.sent(page);
    const pat = field((await w.fixture('/api/me/tokens', 'POST', { name: 'Reminder MCP control', scopes: ['read'] })).body, 'token');
    const payload = { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'reminder-control', version: '1' } } };
    const request = (token: string) => fetch(`${w.stack.base}/mcp`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }, body: JSON.stringify(payload), signal: AbortSignal.timeout(6000) });
    const control = await request(pat); assert.equal(control.status, 200); await control.text();
    const token = w.fake.requests[0].token; const response = await request(token); assert.equal(response.status, 401); await response.text();
    const after = await request(pat); assert.equal(after.status, 200); await after.text();
  });
  add('W10.logs', 'reminder diagnostics contain ids and counts without page titles', async () => {
    const page = await w.baseline(); const id = (await w.row(page)).id; const offset = w.stack.logs().length;
    w.fake.plan('retry'); await w.work(); await until(async () => (await w.row(page)).attempts === 1, 'retry diagnostic emitted');
    const logs = w.stack.logs().slice(offset); assert.doesNotMatch(logs, /REMINDER_PRIVATE_TITLE_/); assert.ok(logs.includes(id) || logs.includes(page), 'diagnostic identifies reminder or page');
    assert.match(logs, /(?:count|claimed|sent|retried|attempts)["':=\s]+\d/i, 'diagnostic includes a count');
  });
  add('W13.late-response', 'response after 60 seconds cannot settle; retry keeps the event id', async () => {
    const page = await w.baseline(); const before = await w.row(page); w.fake.plan('delivered', 'after-timeout'); const sending = asyncWork();

    try {
      await w.sent(page); const acceptedAt = Date.now();
      await until(async () => (await w.row(page)).attempts === before.attempts + 1, '60-second timeout recorded', 65000);
      assert.ok(Date.now() - acceptedAt >= 59000, 'request timeout is 60 seconds, not an early abort');
      const pending = await w.row(page); retryOracle(before, pending, w.stack.now);
      await until(() => !w.fake.requests[0].active, 'timed-out HTTP connection closes');
      w.fake.release('after-timeout'); await sending; assert.equal((await w.row(page)).status, 'pending');
      await w.stack.clock(pending.next_attempt_at.getTime()); w.fake.plan('delivered'); await w.work(); await w.settled(page, 'delivered');
      assert.equal(eventCount(), 2); assert.ok(w.fake.requests.every(r => r.events[0].id === before.id));
    } finally { w.fake.release('after-timeout'); await sending; }
  });
}
