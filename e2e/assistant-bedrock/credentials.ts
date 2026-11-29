import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Gate, Prerequisite, until } from './gate.ts';
import { MODEL, object } from './simulator.ts';
import { answer, toolTurn } from './eventstream.ts';
import { field } from './http.ts';

export function credentials(g: Gate) {
  const noStatic = { AWS_ACCESS_KEY_ID: '', AWS_SECRET_ACCESS_KEY: '', CURSOR_API_KEY: 'invented-cursor-fallback-sentinel' };
  g.test('C01', 'missing AWS credentials end safely without fallback', async () => {
    await g.stack.restart(noStatic);

    try {
      const response = await g.http.call('/api/assistant/runs', 'POST', g.body(), g.member);

      if (response.status === 503) assert.equal(object(response.body).reason, 'credentials');
      else {
        assert.equal(response.status, 202);
        const run = { runId: field(response.body, 'runId'), conversationId: field(response.body, 'conversationId'), actor: g.member }; g.runs.push(run);
        await g.finish(run, 'error', 'credentials');
      }

      assert.equal(g.sim.requests.length, 0); assert.deepEqual(g.egress(), []);
    }
    finally { await g.stack.restart(); }
  });
  g.test('C02', 'Stop bounds a stalled default-chain container credential lookup', async () => {
    g.sim.holdCredentials = true;
    await g.stack.restart({ ...noStatic, AWS_CONTAINER_CREDENTIALS_FULL_URI: g.sim.credentialEndpoint, ASSISTANT_ASK_TIMEOUT_MS: '3000' });

    try {
      const run = await g.start(); await until(() => g.sim.credentialCalls > 0, 'default credential provider request'); const start = Date.now();
      await g.stop(run); await g.finish(run, 'stopped'); assert.ok(Date.now() - start < 8000); assert.equal(g.sim.requests.length, 0);
      g.save('C02-credentials.json', { credentialRequests: g.sim.credentialCalls, inferenceRequests: g.sim.requests.length });
    } finally { g.sim.reset(); await g.stack.restart(); }
  });
  g.test('C03', 'short-lived default-chain credentials are refreshed between requests', async () => {
    await g.stack.restart({ ...noStatic, AWS_CONTAINER_CREDENTIALS_FULL_URI: g.sim.credentialEndpoint });

    try {
      g.sim.replies = [{ events: toolTurn(g.page) }, { events: answer() }]; await g.finish(await g.start());
      assert.ok(g.sim.credentialCalls >= 2, 'SDK must refresh credentials near expiry');
      assert.equal(g.sim.requests.length, 2); assert.ok(g.sim.requests[0].credentialVersion > 0);
      assert.ok(g.sim.requests[1].credentialVersion > g.sim.requests[0].credentialVersion, 'second request uses refreshed credentials');
    } finally { await g.stack.restart(); }
  });
  g.test('C04', 'browser cannot store AWS credential material', async () => {
    for (const key of ['credentials', 'accessKeyId', 'secretAccessKey', 'bearerToken']) {
      assert.equal((await g.http.call('/api/admin/assistant/runtime', 'PUT', { runtime: 'bedrock', bedrockModelId: MODEL, [key]: 'invented' }, g.admin)).status, 400);
    }

    assert.equal(g.sim.requests.length, 0);
  });

  for (const name of ['AWS_ENDPOINT_URL_BEDROCK_RUNTIME', 'AWS_ENDPOINT_URL', 'AWS_BEARER_TOKEN_BEDROCK']) g.test(`C05.${name}`, 'production refuses destination or bearer override before prompt transmission', async () => {
    const extra = { NODE_ENV: 'production', AWS_ENDPOINT_URL_BEDROCK_RUNTIME: '', [name]: name.includes('TOKEN') ? 'invented-bearer' : g.sim.endpoint };

    try {
      if (await g.stack.restart(extra, true)) {
        const res = await g.http.call('/api/assistant/runs', 'POST', g.body(), g.member);
        assert.ok([409, 503].includes(res.status), `production accepted ${name}`);
      }

      assert.equal(g.sim.requests.length, 0, 'production sent prompt to override'); assert.deepEqual(g.egress(), []);
    } finally { await g.stack.restart(); }
  });
  g.test('C06', 'catalog/settings cannot mark unavailable inference ready', async () => {
    const settings = await g.http.json('/api/assistant/settings', 'GET', undefined, g.member);
    assert.equal(settings.runtime, 'bedrock'); assert.equal(g.sim.requests.length, 0);
    await g.http.json('/api/assistant/models', 'GET', undefined, g.member); assert.equal(g.sim.requests.length, 0);
    g.sim.replies = [{ status: 403, errorType: 'AccessDeniedException', events: [] }]; await g.finish(await g.start(), 'error', 'access_denied');
    const after = await g.http.json('/api/assistant/settings', 'GET', undefined, g.member); assert.equal(after.credentialReadiness, 'unavailable'); assert.equal(g.sim.requests.length, 1);
  });

  for (const code of ['AccessDeniedException', 'ResourceNotFoundException']) g.test(`C07.${code}`, 'denied profile or destination never substitutes region/model', async () => {
    g.sim.replies = [{ status: code === 'AccessDeniedException' ? 403 : 404, errorType: code, events: [] }];
    await g.finish(await g.start(), 'error'); assert.deepEqual(g.sim.requests.map(r => r.model), [MODEL]); assert.deepEqual(g.egress(), []);
  });
  g.test('C08', 'entitlement denial never requests access or accepts terms', async () => {
    g.sim.replies = [{ status: 403, errorType: 'AccessDeniedException', events: [] }]; await g.finish(await g.start(), 'error', 'access_denied'); assert.equal(g.sim.requests.length, 1); assert.deepEqual(g.egress(), []);
  });

  for (const [name, model] of [['auto', 'auto'], ['global', 'global.anthropic.claude-haiku-5-5'], ['foreign-arn', 'arn:aws:bedrock:eu-west-1:111122223333:inference-profile/foreign'], ['retired', 'retired-model'], ['bare-model', 'anthropic.claude-haiku-5-5']]) g.test(`C09.${name}`, 'invalid or unapproved profile is rejected without inference', async () => {
    const before = await g.need(); assert.equal((await g.http.call('/api/admin/assistant/runtime', 'PUT', { runtime: 'bedrock', bedrockModelId: model }, g.admin)).status, 400);
    assert.deepEqual(await g.need(), before); assert.equal(g.sim.requests.length, 0);
  });
  g.test('C10', 'Bedrock profile bypasses Cursor normalization', async () => {
    const settings = await g.http.json('/api/assistant/settings', 'GET', undefined, g.member); assert.equal(settings.model, MODEL);
    await g.finish(await g.start()); assert.equal(g.sim.requests[0].model, MODEL);
  });
  g.test('C11', 'non-streaming/tool-less model cannot be selected', async () => {
    assert.equal((await g.http.call('/api/admin/assistant/runtime', 'PUT', { runtime: 'bedrock', bedrockModelId: 'amazon.titan-embed-text-v2:0' }, g.admin)).status, 400);
    assert.equal(g.sim.requests.length, 0);
  });

  for (const [status, errorType, reason] of [[429, 'ThrottlingException', 'throttled'], [503, 'ServiceUnavailableException', 'unavailable'], [500, 'InternalServerException', 'unavailable']] as const) g.test(`C12.${status}`, 'provider failure has one request and a safe category', async () => {
    g.sim.replies = [{ status, errorType, events: [] }]; await g.finish(await g.start(), 'error', reason); assert.equal(g.sim.requests.length, 1); assert.deepEqual(g.egress(), []);
  });
  g.test('C15', 'missing FOLIO_SECRET and poisoned stored keys cannot block Bedrock', async () => {
    await g.db.query(`INSERT INTO user_assistant_settings(user_id,cursor_key_enc) VALUES($1,$2) ON CONFLICT(user_id) DO UPDATE SET cursor_key_enc=EXCLUDED.cursor_key_enc`, [g.member.id, Buffer.from('not-ciphertext')]);
    await g.db.query('UPDATE instance_assistant_settings SET cursor_key_enc=$1,personal_keys_allowed=true WHERE id=1', [Buffer.from('not-ciphertext')]);

    try {
      const offset = fs.statSync(path.join(g.folder, 'server.txt')).size;

      if (!(await g.stack.restart({ FOLIO_SECRET: '' }, true))) {
        const failure = fs.readFileSync(path.join(g.folder, 'server.txt'), 'utf8').slice(offset);
        assert.match(failure, /FOLIO_SECRET is not set/, 'secretless startup failed for an unrelated reason');
        throw new Prerequisite('global authentication requires FOLIO_SECRET at boot; Bedrock inference cannot be reached without a separate authentication-secret decision');
      }

      const run = await g.start(); await g.finish(run); assert.equal(g.sim.requests.length, 1); assert.equal(object((await g.need())).runtime, 'bedrock');
    }
    finally { await g.stack.restart(); }
  });
}
