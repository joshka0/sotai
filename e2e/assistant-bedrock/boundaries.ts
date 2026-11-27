import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { field } from './http.ts';
import { object } from './simulator.ts';
import type { Gate } from './gate.ts';

export function policyBoundaries(g: Gate) {
  g.test('P01', 'fresh instance remains Off despite usable local AWS credentials', async () => {
    const response = await g.http.call('/api/admin/assistant/runtime', 'GET', undefined, g.admin);
    assert.equal(response.status, 200, 'new runtime policy route'); assert.equal(object(response.body).runtime, 'off');
    assert.equal((await g.http.call('/api/assistant/runs', 'POST', g.body(), g.member)).status, 409);
    assert.equal(g.requestCount(), 0);
  }, true);

  for (const route of ['/api/assistant/runs', '/api/assistant/chat/stream']) g.test(`P03.${route.endsWith('runs') ? 'runs' : 'stream'}`, 'stale signed-in start refuses Off', async () => {
    await g.select('off'); const before = await g.rows('SELECT id FROM ai_conversations ORDER BY id');
    assert.equal((await g.http.call(route, 'POST', g.body(), g.member)).status, 409);
    assert.deepEqual(await g.rows('SELECT id FROM ai_conversations ORDER BY id'), before); assert.equal(g.requestCount(), 0);
  });
  g.test('P04', 'onboarding AI-off selects the runtime', async () => {
    const response = await g.http.call('/api/admin/assistant/runtime', 'PUT', { runtime: 'off' }, g.admin);
    assert.ok(response.status >= 200 && response.status < 300); assert.equal((await g.need()).runtime, 'off');
  });
  g.test('P11.cookies', 'member, space manager and anonymous caller cannot select runtime', async () => {
    const before = await g.need();

    for (const actor of [g.member, g.spaceAdmin, undefined]) assert.equal((await g.http.call('/api/admin/assistant/runtime', 'PUT', { runtime: 'off' }, actor)).status, actor ? 403 : 401);
    assert.deepEqual(await g.need(), before);
  });
  g.test('P11.tokens', 'valid admin PAT and OAuth cannot select runtime', async () => {
    const pat = field(await g.http.json('/api/me/tokens', 'POST', { name: 'Gate policy probe', scopes: ['read', 'write'] }, g.admin), 'token');
    const oauth = await g.http.oauth(g.admin); const before = await g.need();
    assert.equal((await g.http.call('/api/spaces', 'GET', undefined, { token: pat })).status, 200, 'PAT identity positive control');
    const client = new Client({ name: 'bedrock-policy-control', version: '1' });

    try {
      await client.connect(new StreamableHTTPClientTransport(new URL('/mcp', g.stack.base), { requestInit: { headers: { Authorization: `Bearer ${oauth}` } } }));
      assert.ok((await client.listTools()).tools.some(tool => tool.name === 'sotai_read_page'), 'OAuth identity positive control');
    } finally { await client.close(); }

    for (const token of [pat, oauth]) {
      assert.equal((await g.http.call('/api/admin/assistant/runtime', 'PUT', { runtime: 'off' }, { token })).status, token === pat ? 403 : 401);
    }

    assert.deepEqual(await g.need(), before);
  });
  g.test('P12', 'demo refuses policy changes and Ask before provider work', async () => {
    await g.stack.restart({ SOTAI_DEMO_MODE: '1' });

    try {
      assert.equal((await g.http.call('/api/admin/assistant/runtime', 'PUT', { runtime: 'off' }, g.admin)).status, 403);
      assert.equal((await g.http.call('/api/assistant/runs', 'POST', g.body(), g.member)).status, 403); assert.equal(g.requestCount(), 0);
    } finally { await g.stack.restart(); }
  });
  g.test('P13', 'unreadable stored policy cannot activate a default runtime', async () => {
    await g.stack.stop(); await g.db.query('ALTER TABLE instance_assistant_settings RENAME COLUMN runtime TO gate_missing_runtime');

    try {
      if (await g.stack.start({}, true)) {
        const response = await g.http.call('/api/assistant/runs', 'POST', g.body(), g.member);
        assert.ok([409, 503].includes(response.status), 'policy read failure must refuse');
      }

      assert.equal(g.requestCount(), 0); assert.deepEqual(g.egress(), []);
    } finally { await g.stack.stop(); await g.db.query('ALTER TABLE instance_assistant_settings RENAME COLUMN gate_missing_runtime TO runtime'); await g.stack.start(); }
  });
}

export function accessBoundaries(g: Gate) {
  g.test('A01', 'hidden and unknown navigation are indistinguishable and create no conversation', async () => {
    const before = await g.rows('SELECT id FROM ai_conversations ORDER BY id');

    for (const pair of [[{ space: g.hiddenSpace }, { space: 'missing-space' }], [{ pageId: g.restricted }, { pageId: randomUUID() }]]) {
      const results = await Promise.all(pair.map(input => g.http.call('/api/assistant/runs', 'POST', g.body(input), g.member)));
      assert.equal(results[0].status, 404); assert.equal(results[1].status, 404); assert.equal(results[0].text, results[1].text);
    }

    assert.deepEqual(await g.rows('SELECT id FROM ai_conversations ORDER BY id'), before); assert.equal(g.requestCount(), 0);
  });

  for (const variant of ['other-space', 'no-space', 'directory']) g.test(`A02.${variant}`, 'invalid navigation cannot load context', async () => {
    const extra = variant === 'other-space' ? { pageId: g.hiddenPage } : variant === 'no-space' ? { space: null } : { pageId: 'dir:gate' };
    assert.equal((await g.http.call('/api/assistant/runs', 'POST', g.body(extra), g.member)).status, variant === 'no-space' ? 400 : 404);
    assert.equal(g.requestCount(), 0);
  });
  g.test('A03', 'another owner cannot read, continue, subscribe or Stop', async () => {
    const run = await g.start(); await g.finish(run);

    for (const [route, method, body] of [
      [`/api/assistant/chat?conversationId=${run.conversationId}`, 'GET', undefined],
      ['/api/assistant/runs', 'POST', g.body({ startNew: false, conversationId: run.conversationId })],
      [`/api/assistant/runs/${run.runId}/events`, 'GET', undefined], [`/api/assistant/runs/${run.runId}/stop`, 'POST', undefined],
    ] as const) assert.equal((await g.http.call(route, method, body, g.owner)).status, 404);
    assert.equal(g.requestCount(), 1);
  });
  g.test('A04', 'instance administrator has no private-space access without membership', async () => {
    assert.equal((await g.http.call('/api/assistant/runs', 'POST', g.body({ space: g.hiddenSpace, pageId: g.hiddenPage }), g.admin)).status, 404);
    assert.equal(g.requestCount(), 0);
  });
}
