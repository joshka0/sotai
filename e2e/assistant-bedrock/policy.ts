import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { Gate, until } from './gate.ts';
import { MODEL, object } from './simulator.ts';
import { begin, delta } from './eventstream.ts';
import { field } from './http.ts';

import { policyBoundaries } from './boundaries.ts';

export function policy(g: Gate) {
  policyBoundaries(g);
  g.test('P02', 'Off ignores poisoned keys at all three stored levels and environment', async () => {
    await g.db.query(`INSERT INTO user_assistant_settings(user_id,cursor_key_enc) VALUES($1,$2) ON CONFLICT(user_id) DO UPDATE SET cursor_key_enc=EXCLUDED.cursor_key_enc`, [g.member.id, Buffer.from('not-valid-ciphertext')]);
    await g.db.query(`UPDATE instance_assistant_settings SET cursor_key_enc=$1,personal_keys_allowed=true WHERE id=1`, [Buffer.from('not-valid-ciphertext')]);
    await g.db.query(`INSERT INTO space_assistant_settings(space_slug,cursor_key_enc) VALUES($1,$2) ON CONFLICT(space_slug) DO UPDATE SET cursor_key_enc=EXCLUDED.cursor_key_enc`, [g.space, Buffer.from('not-valid-ciphertext')]);
    await g.select('off');
    assert.equal((await g.http.call('/api/assistant/runs', 'POST', g.body(), g.member)).status, 409);
    assert.equal(g.sim.requests.length, 0); assert.deepEqual(g.egress(), []);
  });
  g.test('P05', 'Off closes admission before it acknowledges quiescence', async () => {
    g.sim.replies = [{ events: [begin(), delta('partial')], hold: true }];
    const run = await g.start(); await until(() => g.sim.requests.length === 1, 'first request');
    await g.select('off'); const count = g.sim.requests.length;
    await Promise.all(Array.from({ length: 3 }, async () => assert.equal((await g.http.call('/api/assistant/runs', 'POST', g.body(), g.member)).status, 409)));
    g.sim.release(); await g.finish(run, 'stopped'); assert.equal(g.sim.requests.length, count);
  });
  g.test('P06', 'Off suppresses late stream completion', async () => {
    g.sim.replies = [{ events: [begin(), delta('partial answer')], hold: true }];
    const run = await g.start(); await until(() => g.sim.requests.length === 1, 'stream open');
    await g.select('off'); g.sim.release(); await g.finish(run, 'stopped'); assert.ok(g.sim.requests[0].closed);
  });
  g.test('P07', 'blocked terminal persistence bounds Off failure and keeps policy Off', async () => {
    g.sim.replies = [{ events: [begin(), delta('partial')], hold: true }];
    const run = await g.start(); await until(() => g.sim.requests.length === 1, 'stream open');
    await g.db.query(`CREATE FUNCTION bedrock_gate_slow_finish() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.id='${run.runId}'::uuid AND NEW.status <> 'running' THEN PERFORM pg_sleep(12); END IF; RETURN NEW; END $$; CREATE TRIGGER bedrock_gate_slow_finish BEFORE UPDATE ON ai_runs FOR EACH ROW EXECUTE FUNCTION bedrock_gate_slow_finish()`);

    try {
      const started = Date.now(); const response = await g.http.call('/api/admin/assistant/runtime', 'PUT', { runtime: 'off' }, g.admin);
      assert.ok(Date.now() - started < 10_000, 'Off cleanup exceeds bounded shutdown window');
      assert.equal(response.status, 503, 'cannot claim quiescence while terminal persistence hangs');
      assert.equal((await g.need()).runtime, 'off'); assert.equal((await g.http.call('/api/assistant/runs', 'POST', g.body(), g.member)).status, 409);
      g.sim.release();
    } finally { await g.db.query('DROP TRIGGER bedrock_gate_slow_finish ON ai_runs; DROP FUNCTION bedrock_gate_slow_finish()'); }
  });
  g.test('P08', 'runtime change cancels instead of switching an active turn to Cursor', async () => {
    g.sim.replies = [{ events: [begin(), delta('partial')], hold: true }];
    const run = await g.start(); await until(() => g.sim.requests.length === 1, 'stream open');
    await g.select('cursor'); g.sim.release(); await g.finish(run, 'stopped'); assert.deepEqual(g.egress(), []);
  });
  g.test('P09', 'model save preserves active admission snapshot', async () => {
    g.sim.replies = [{ events: [begin(), delta('active')], hold: true }];
    const run = await g.start(); await until(() => g.sim.requests.length === 1, 'stream open');
    const before = await g.rows('SELECT model_id,region,config_revision FROM ai_runs WHERE id=$1', [run.runId]);
    await g.select(); g.sim.release(); await g.finish(run);
    assert.deepEqual(await g.rows('SELECT model_id,region,config_revision FROM ai_runs WHERE id=$1', [run.runId]), before);
    assert.equal(g.sim.requests[0].model, MODEL);
  });

  for (const [key, value] of Object.entries({ provider: 'cursor', model: 'auto', region: 'us-east-1', endpoint: 'https://example.com', apiKey: 'invented', unexpected: true })) {
    g.test(`P10.${key}`, `member and admin reject override field ${key}`, async () => {
      const before = await g.need();
      assert.equal((await g.http.call('/api/assistant/runs', 'POST', g.body({ [key]: value }), g.member)).status, 400);
      assert.equal((await g.http.call('/api/admin/assistant/runtime', 'PUT', { runtime: 'bedrock', bedrockModelId: MODEL, [key]: value }, g.admin)).status, 400);
      assert.deepEqual(await g.need(), before); assert.equal(g.sim.requests.length, 0);
    });
  }

  g.test('P14', 'settings and disabled Cursor operations never load Cursor or decrypt keys', async () => {
    for (const runtime of ['bedrock', 'off'] as const) {
      await g.select(runtime); const settings = await g.http.json('/api/assistant/settings', 'GET', undefined, g.member); assert.equal(settings.runtime, runtime);

      if (runtime === 'bedrock') { assert.equal(settings.model, MODEL); assert.equal(settings.credentialSource, 'aws-default-chain'); assert.ok(['unchecked', 'unavailable', 'ready'].includes(z.string().parse(settings.credentialReadiness))); assert.ok(!('apiKeyConfigured' in settings)); }

      for (const [route, method, body] of [
        ['/api/assistant/settings/check', 'POST', {}], ['/api/assistant/settings/key', 'PUT', { apiKey: 'invented' }], ['/api/assistant/settings/model', 'PUT', { model: 'auto' }],
      ] as const) assert.equal((await g.http.call(route, method, body, g.member)).status, 409);
      const models = await g.http.call('/api/assistant/models', 'GET', undefined, g.member);

      if (runtime === 'bedrock') { assert.equal(models.status, 200); assert.deepEqual(z.array(z.object({ id: z.string() })).parse(object(models.body).items).map(m => m.id), [MODEL]); }
      else assert.ok([200, 409].includes(models.status));

      for (const route of ['/api/admin/assistant/key', `/api/spaces/${g.space}/assistant-key`]) assert.equal((await g.http.call(route, 'PUT', { apiKey: 'invented-shared-key' }, g.admin)).status, 409);
    }

    assert.equal(g.sim.requests.length, 0); assert.deepEqual(g.egress(), []);
  });
  g.test('P15', 'Bedrock access error never falls back despite an environment Cursor key', async () => {
    g.sim.replies = [{ status: 403, errorType: 'AccessDeniedException', events: [] }];
    await g.finish(await g.start(), 'error', 'access_denied'); assert.equal(g.sim.requests.length, 1); assert.deepEqual(g.egress(), []);
  });
  g.test('P16', 'deleting retained personal Cursor key does not disable Bedrock', async () => {
    await g.db.query(`INSERT INTO user_assistant_settings(user_id,cursor_key_enc) VALUES($1,$2) ON CONFLICT(user_id) DO UPDATE SET cursor_key_enc=EXCLUDED.cursor_key_enc`, [g.member.id, Buffer.from('invalid-ciphertext')]);
    assert.equal((await g.http.call('/api/assistant/settings/key', 'DELETE', undefined, g.member)).status, 204);
    assert.equal((await g.need()).runtime, 'bedrock'); await g.finish(await g.start()); assert.equal(g.sim.requests.length, 1);
  });
}
