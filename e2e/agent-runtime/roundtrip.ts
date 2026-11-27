import assert from 'node:assert/strict';
import fs from 'node:fs';
import { AgentGate, object, text, until } from './gate.ts';
import { complete, finalAnswer, type Action } from './fake.ts';

export function roundtrip(g: AgentGate) {
  g.test('R01', 'unreachable, 5xx and stalled service end once with safe error', async () => {
    for (const mode of ['unreachable', '5xx', 'stall']) {
      await g.stack.restart({ ...(mode === 'unreachable' ? { AGENT_SERVICE_URL: 'http://127.0.0.1:1' } : {}), ASSISTANT_ASK_TIMEOUT_MS: '1200', ASSISTANT_IDLE_TIMEOUT_MS: '600' });
      await g.select();

      if (mode === '5xx') g.agent.plan([], 503);

      if (mode === 'stall') g.agent.hold();
      const start = Date.now(); const sub = await g.finish(await g.start(), 'error');
      assert.ok(Date.now() - start < 10_000, 'bounded service failure');
      assert.doesNotMatch(JSON.stringify(sub.events), /PRIVATE_SERVICE_ERROR|PRIVATE_HEADER/);
      assert.doesNotMatch(fs.readFileSync(`${g.folder}/server.txt`, 'utf8'), /PRIVATE_SERVICE_ERROR|PRIVATE_HEADER/);
      assert.ok(g.agent.requests.length <= (mode === 'unreachable' ? 0 : 1), 'no service retries');
      await g.reset();
    }

    await g.stack.restart();
  });
  g.test('R02', 'unknown, malformed and out-of-order service events terminate with no later text', async () => {
    const variants: Action[][] = [
      [{ kind: 'events', events: [{ type: 'unknown' }] }],
      [{ kind: 'raw', value: '{broken json}\n' }],
      [{ kind: 'events', events: [{ type: 'text', delta: 7 }] }],
      [{ kind: 'events', events: [{ type: 'step', id: 'out-of-order', kind: 'tool', name: 'sotai_read_page', status: 'done' }] }],
      [{ kind: 'events', events: [{ type: 'step', id: 'unseen-error', kind: 'tool', name: 'sotai_read_page', status: 'error' }] }],
      [{ kind: 'events', events: [{ type: 'step', id: 'reopened', kind: 'tool', name: 'sotai_read_page', status: 'running' }, { type: 'step', id: 'reopened', kind: 'tool', name: 'sotai_read_page', status: 'done' }, { type: 'step', id: 'reopened', kind: 'tool', name: 'sotai_read_page', status: 'running' }] }],
    ];

    for (const actions of variants) {
      const { sub } = await g.scripted([...actions, { kind: 'events', events: [{ type: 'text', delta: 'LATE_FORBIDDEN' }, complete] }], {}, g.member, 'error');
      assert.doesNotMatch(text(sub.events), /LATE_FORBIDDEN/);
    }
  });
  g.test('R03', 'Stop closes service request and revokes grant before any later tool starts', async () => {
    const before = await g.http.json(`/api/pages/${g.page}`, 'GET', undefined, g.admin);
    g.agent.plan([{ kind: 'events', events: [{ type: 'text', delta: 'Partial.' }] }, { kind: 'barrier', name: 'after-stop' }, { kind: 'tool', name: 'sotai_update_page', args: { id: g.page, markdown: 'LATE_FORBIDDEN' } }, { kind: 'events', events: finalAnswer }]);
    const run = await g.start({ runMode: 'agent' }, g.admin); const cap = await g.capture();
    assert.equal((await g.mcp(cap.grant, 'sotai_read_page', { id: g.page })).isError, false);
    await g.stop(run); await g.refused(cap.grant);
    await until(() => cap.closed, 'service HTTP request closed'); g.agent.release('after-stop');
    await g.finish(run, 'stopped'); assert.equal(cap.calls.length, 0, 'script has not started a late tool');
    assert.deepEqual(await g.http.json(`/api/pages/${g.page}`, 'GET', undefined, g.admin), before);
  });
  g.test('R04', 'text after complete is ignored and only one terminal event reaches history', async () => {
    const { run, sub } = await g.scripted([{ kind: 'events', events: [...finalAnswer, { type: 'text', delta: 'TRAILING_FORBIDDEN' }, complete] }]);
    assert.equal(text(sub.events), 'Neutral agent answer.');
    const history = await g.http.json(`/api/assistant/chat?conversationId=${run.conversationId}`, 'GET', undefined, g.member);
    assert.doesNotMatch(JSON.stringify(history), /TRAILING_FORBIDDEN/);
  });
  g.test('R05', 'concurrent users have separate grants, contexts, tools and answer events', async () => {
    g.agent.plan([{ kind: 'barrier', name: 'one' }, { kind: 'tool', name: 'sotai_read_page', args: { id: g.page } }, { kind: 'events', events: [{ type: 'text', delta: 'USER_ONE_ANSWER' }, complete] }]);
    const one = await g.start({ message: 'USER_ONE_QUESTION' }); const first = await g.capture();
    g.agent.plan([{ kind: 'barrier', name: 'two' }, { kind: 'tool', name: 'sotai_read_page', args: { id: g.hiddenPage } }, { kind: 'events', events: [{ type: 'text', delta: 'USER_TWO_ANSWER' }, complete] }]);
    const two = await g.start({ message: 'USER_TWO_QUESTION', space: g.hiddenSpace, pageId: g.hiddenPage }, g.owner); const second = await g.capture(1);
    assert.notEqual(first.grant, second.grant);
    assert.equal((await g.mcp(first.grant, 'sotai_read_page', { id: g.hiddenPage })).isError, true);
    assert.equal((await g.mcp(second.grant, 'sotai_read_page', { id: g.hiddenPage })).isError, false);
    g.agent.release('one'); const a = await g.finish(one); assert.equal(second.closed, false);
    g.agent.release('two'); const b = await g.finish(two);
    assert.equal(text(a.events), 'USER_ONE_ANSWER'); assert.equal(text(b.events), 'USER_TWO_ANSWER');
    assert.doesNotMatch(JSON.stringify(first.body), /USER_TWO_QUESTION|HIDDEN_PAGE_SENTINEL/);
    assert.doesNotMatch(JSON.stringify(second.body), /USER_ONE_QUESTION/);
  });
  g.test('S01', 'empty service URL refuses agent and keeps assistant Off', async () => {
    await g.select(); await g.select('off'); await g.stack.restart({ AGENT_SERVICE_URL: '' });

    try {
      const res = await g.http.call('/api/admin/assistant/runtime', 'PUT', { runtime: 'agent' }, g.admin);
      assert.ok([400, 409, 503].includes(res.status)); assert.equal((await g.need()).runtime, 'off');
      assert.equal((await g.http.call('/api/assistant/runs', 'POST', g.body(), g.member)).status, 409); assert.equal(g.requestCount(), 0);
    } finally { await g.stack.restart(); }
  }, true);
  g.test('S02', 'stored legacy Cursor and Bedrock selections are Off after startup', async () => {
    const constraints = await g.rows("SELECT conname,pg_get_constraintdef(oid) AS definition FROM pg_constraint WHERE conrelid='instance_assistant_settings'::regclass AND contype='c'");
    const runtimeConstraints = constraints.filter(c => String(c.definition).includes('runtime'));

    for (const c of runtimeConstraints) assert.match(String(c.conname), /^[a-zA-Z0-9_]+$/);
    await g.stack.stop();

    try {
      for (const c of runtimeConstraints) await g.db.query(`ALTER TABLE instance_assistant_settings DROP CONSTRAINT "${c.conname}"`);

      for (const runtime of ['cursor', 'bedrock']) {
        await g.db.query('UPDATE instance_assistant_settings SET runtime=$1 WHERE id=1', [runtime]);
        await g.stack.start();
        assert.equal((await g.need()).runtime, 'off', `stored ${runtime} must not remain selected`);
        assert.equal((await g.http.call('/api/assistant/runs', 'POST', g.body(), g.member)).status, 409);
        assert.equal(g.requestCount(), 0); await g.stack.stop();
      }
    } finally {
      await g.stack.stop(); await g.db.query("UPDATE instance_assistant_settings SET runtime='off' WHERE id=1");

      for (const c of runtimeConstraints) await g.db.query(`ALTER TABLE instance_assistant_settings ADD CONSTRAINT "${c.conname}" ${c.definition}`);
      await g.stack.start();
    }
  }, true);
  g.test('S03', 'legacy settings key model routes are 404 and no legacy SDK is imported', async () => {
    for (const [route, methods] of [
      ['/api/assistant/settings/key', ['PUT', 'DELETE']], ['/api/assistant/settings/model', ['PUT']], ['/api/assistant/settings/check', ['POST']], ['/api/assistant/models', ['GET']],
      ['/api/admin/assistant/key', ['GET', 'PUT', 'DELETE']], ['/api/admin/assistant/key-policy', ['PUT']], [`/api/spaces/${g.space}/assistant-key`, ['GET', 'PUT', 'DELETE']],
    ] satisfies [string, string[]][]) {
      for (const method of methods) assert.equal((await g.http.call(route, method, method === 'PUT' ? { apiKey: 'invented-obsolete-key', model: 'auto' } : method === 'POST' ? {} : undefined, g.admin)).status, 404, `${method} ${route}`);
    }

    assert.deepEqual(g.legacyImports(), [], 'no legacy SDK import');
  }, true);
}
