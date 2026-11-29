import assert from 'node:assert/strict';
import { AgentGate, until, text } from './gate.ts';
import { complete, type Action } from './fake.ts';

const events = (value: unknown[]): Action => ({ kind: 'events', events: value });

export function policyParity(g: AgentGate) {
  g.test('P02', 'Off rejects signed-in and public work despite an environment legacy key', async () => {
    await g.select('off'); const pub = await g.site();
    assert.equal((await g.http.call('/api/assistant/runs', 'POST', g.body(), g.member)).status, 409);
    assert.equal((await g.http.call(`/api/public/spaces/${pub.slug}/assistant/runs`, 'POST', { message: 'Off question' })).status, 409);
    assert.equal(g.requestCount(), 0);
  }, true);
  g.test('P05', 'Off cancels old execution, closes admission and suppresses late work', async () => {
    g.agent.plan([events([{ type: 'text', delta: 'Partial answer' }]), { kind: 'barrier', name: 'off' }, events([{ type: 'text', delta: 'LATE_FORBIDDEN' }, complete])]);
    const run = await g.start(); const cap = await g.capture();
    await g.select('off');
    const before = g.requestCount();
    assert.equal((await g.http.call('/api/assistant/runs', 'POST', g.body(), g.member)).status, 409);
    g.agent.release('off'); const sub = await g.finish(run, 'stopped');
    assert.doesNotMatch(text(sub.events), /LATE_FORBIDDEN/); await until(() => cap.closed, 'Off closes service connection');
    assert.equal(g.requestCount(), before); await g.refused(cap.grant);
  });
  g.test('P07', 'blocked terminal persistence produces bounded Off failure and keeps policy Off', async () => {
    const { run } = await g.active();
    await g.db.query(`CREATE FUNCTION agent_gate_slow_finish() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.id='${run.runId}'::uuid AND NEW.status <> 'running' THEN PERFORM pg_sleep(12); END IF; RETURN NEW; END $$; CREATE TRIGGER agent_gate_slow_finish BEFORE UPDATE ON ai_runs FOR EACH ROW EXECUTE FUNCTION agent_gate_slow_finish()`);

    try {
      const start = Date.now(); const response = await g.http.call('/api/admin/assistant/runtime', 'PUT', { runtime: 'off' }, g.admin);
      assert.equal(response.status, 503); assert.ok(Date.now() - start < 10_000); assert.equal((await g.need()).runtime, 'off');
      assert.equal((await g.http.call('/api/assistant/runs', 'POST', g.body(), g.member)).status, 409);
    } finally { await g.db.query('DROP TRIGGER agent_gate_slow_finish ON ai_runs; DROP FUNCTION agent_gate_slow_finish()'); }
  });
  g.test('P10', 'member and admin reject policy override and unknown fields', async () => {
    const before = await g.need();

    for (const [key, value] of Object.entries({ provider: 'cursor', model: 'auto', region: 'us-east-1', endpoint: 'https://example.com', apiKey: 'invented', unexpected: true })) {
      assert.equal((await g.http.call('/api/assistant/runs', 'POST', g.body({ [key]: value }), g.member)).status, 400);
      assert.equal((await g.http.call('/api/admin/assistant/runtime', 'PUT', { runtime: 'agent', [key]: value }, g.admin)).status, 400);
    }

    assert.deepEqual(await g.need(), before); assert.equal(g.requestCount(), 0);
  });
  g.test('P15', 'service error never falls back to a legacy provider', async () => {
    g.agent.plan([], 503); await g.finish(await g.start(), 'error');
    assert.equal(g.requestCount(), 1); assert.deepEqual(g.egress(), []);
  });
}
