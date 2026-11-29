import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Gate, until, terminals } from './gate.ts';
import { answer, begin, delta, toolTurn } from './eventstream.ts';

export function cancellation(g: Gate) {
  g.test('R01', 'immediate Stop before a provider response prevents later work', async () => {
    g.sim.replies = [{ events: [], hold: true }]; const run = await g.start(); await g.stop(run);
    const count = g.sim.requests.length; g.sim.release(toolTurn(g.page)); await g.finish(run, 'stopped'); assert.equal(g.sim.requests.length, count);
  });
  g.test('R02', 'Stop during streamed text closes the SDK request without a retry', async () => {
    g.sim.replies = [{ events: [begin(), delta('BEFORE_STOP')], hold: true }];
    const run = await g.start(); const sub = g.subscribe(run); await until(() => sub.events.some(e => e.type === 'delta'), 'visible delta');
    await g.stop(run); g.sim.release(answer('AFTER_STOP_FORBIDDEN')); await sub.done;
    assert.equal(terminals(sub.events).length, 1); assert.equal(terminals(sub.events)[0].type, 'stopped');
    assert.doesNotMatch(JSON.stringify(sub.events), /AFTER_STOP_FORBIDDEN/); assert.equal(g.sim.requests.length, 1); assert.ok(g.sim.requests[0].closed);
  });
  g.test('R03', 'Stop before complete tool message suppresses dispatch and next request', async () => {
    g.sim.replies = [{ events: [], hold: true }]; const run = await g.start(); await until(() => g.sim.requests.length === 1, 'first request');
    await g.stop(run); g.sim.release(toolTurn(g.page)); await g.finish(run, 'stopped'); assert.equal(g.sim.requests.length, 1);
  });
  g.test('R04', 'Stop detaches a blocked real sotai_read_page and ignores its late result', async () => {
    g.sim.replies = [{ events: [], hold: true }]; const run = await g.start(); await until(() => g.sim.requests.length === 1, 'discovery complete');
    await g.db.query('BEGIN'); await g.db.query('LOCK TABLE page_content IN ACCESS EXCLUSIVE MODE');

    try {
      g.sim.release(toolTurn(g.page));
      await until(async () => {
        await g.db.query('SELECT pg_stat_clear_snapshot()');

        return (await g.rows("SELECT pid FROM pg_stat_activity WHERE wait_event_type='Lock' AND query ILIKE '%page_content%'")).length > 0;
      }, 'tool blocked at real database boundary');
      const start = Date.now(); await g.stop(run); await g.finish(run, 'stopped'); assert.ok(Date.now() - start < 8000);
    } finally { await g.db.query('ROLLBACK'); }

    assert.equal(g.sim.requests.length, 1); assert.equal((await g.http.json('/api/assistant/runs/active', 'GET', undefined, g.member)).run, null);
  });
  g.test('R05', 'completion, Stop and Off race to exactly one durable terminal state', async () => {
    g.sim.replies = [{ events: [begin(), delta('racing')], hold: true }]; const run = await g.start(); const sub = g.subscribe(run);
    await until(() => g.sim.requests.length === 1, 'first request');
    await Promise.all([g.select('off'), g.stop(run), Promise.resolve().then(() => g.sim.release())]); await sub.done;
    const terminal = terminals(sub.events); assert.equal(terminal.length, 1); const row = (await g.rows('SELECT status,message_id FROM ai_runs WHERE id=$1', [run.runId]))[0];
    assert.equal(row.status, terminal[0].type === 'complete' ? 'done' : 'cancelled'); assert.equal(g.sim.requests.length, 1);

    if (row.status === 'cancelled') assert.equal(sub.events.filter(e => e.type === 'complete').length, 0);
  });
  g.test('R06', 'owned Stop is idempotent; another owner and unknown run get 404', async () => {
    g.sim.replies = [{ events: [], hold: true }]; const run = await g.start();
    assert.equal((await g.http.call(`/api/assistant/runs/${run.runId}/stop`, 'POST', undefined, g.owner)).status, 404);
    assert.equal((await g.http.call(`/api/assistant/runs/${randomUUID()}/stop`, 'POST', undefined, g.member)).status, 404);
    await g.stop(run); await g.stop(run); await g.finish(run, 'stopped');
  });
  g.test('R08', 'disabled user cannot start a later sotai_read_page/model step', async () => {
    const actor = await g.http.invite(g.admin, 'disabled-before-tool');
    await g.http.json(`/api/nodes/${g.space}/grants/user/${actor.id}`, 'PUT', { role: 'viewer' }, g.admin);
    g.sim.replies = [{ events: [], hold: true }]; const run = await g.start({}, actor); await until(() => g.sim.requests.length === 1, 'first request');
    await g.http.json(`/api/users/${actor.id}`, 'PATCH', { disabled: true }, g.admin); g.sim.release(toolTurn(g.page));
    await until(async () => (await g.rows('SELECT status FROM ai_runs WHERE id=$1', [run.runId]))[0].status !== 'running', 'disabled run terminal');
    assert.equal(g.sim.requests.length, 1, 'disabled user sent next model request');
    assert.equal((await g.http.call('/api/assistant/runs', 'POST', g.body(), actor)).status, 401);
  });
  g.test('R09', 'subscriber pings cannot keep an idle provider alive', async () => {
    await g.stack.restart({ ASSISTANT_IDLE_TIMEOUT_MS: '800', ASSISTANT_ASK_TIMEOUT_MS: '20000' });

    try { g.sim.replies = [{ events: [], hold: true }]; const start = Date.now(); await g.finish(await g.start(), 'error', 'timeout'); assert.ok(Date.now() - start < 8000); assert.equal(g.sim.requests.length, 1); }
    finally { await g.stack.restart(); }
  });
  g.test('R14', 'terminal cleanup releases active slot and prevents late provider work', async () => {
    g.sim.replies = [{ events: [begin(), delta('stopped partial')], hold: true }]; const first = await g.start(); await until(() => g.sim.requests.length === 1, 'first request');
    await g.stop(first); await g.finish(first, 'stopped'); assert.equal((await g.http.json('/api/assistant/runs/active', 'GET', undefined, g.member)).run, null);
    g.sim.release(); const next = await g.start({ conversationId: first.conversationId, startNew: false }); await g.finish(next); assert.equal(g.sim.requests.length, 2);
  });
  g.test('R15', 'two starts in one conversation have 409 exclusivity', async () => {
    const seed = await g.start(); await g.finish(seed);
    g.sim.replies = [{ events: [], hold: true }];
    const results = await Promise.all([0, 1].map(() => g.http.call('/api/assistant/runs', 'POST', g.body({ startNew: false, conversationId: seed.conversationId }), g.member)));
    assert.deepEqual(results.map(r => r.status).sort(), [202, 409]);
    await g.select('off');
  });
}
