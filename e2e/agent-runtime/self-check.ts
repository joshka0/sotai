import assert from 'node:assert/strict';
import http from 'node:http';
import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { jwtVerify } from 'jose';
import { FakeAgent, serviceUrl, complete, finalAnswer } from './fake.ts';
import { key, publicKey, sign } from './grants.ts';
import { until } from '../assistant-bedrock/gate.ts';

export async function selfCheck() {
  const calls: unknown[] = [];
  const auth: string[] = [];
  const errors: string[] = [];

  const mcp = http.createServer((req, res) => {
    void (async () => {
      auth.push(req.headers.authorization ?? '');

      if (req.method !== 'POST') {
        res.writeHead(405);
        res.end();

        return;
      }

      const buffers: Buffer[] = [];

      for await (const chunk of req) buffers.push(Buffer.from(chunk));
      const server = new McpServer({ name: 'fake-self-check', version: '1' });
      server.registerTool('specimen_echo', { inputSchema: { value: z.string() } }, async ({ value }) => {
        calls.push(value);

        return { content: [{ type: 'text', text: `observed:${value}` }] };
      });
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
      await server.connect(transport);
      await transport.handleRequest(req, res, JSON.parse(Buffer.concat(buffers).toString()));
      res.on('close', () => {
        void transport.close();
        void server.close();
      });
    })().catch((error) => {
      errors.push(String(error));
      res.destroy();
    });
  });

  await new Promise<void>((resolve) => mcp.listen(0, '127.0.0.1', resolve));
  const address = mcp.address();
  assert.ok(address && typeof address !== 'string');
  const fake = new FakeAgent(`http://127.0.0.1:${address.port}`);
  await fake.open();

  try {
    const token = await sign({ sub: 'fixture-owner', run: 'fixture-run', exp: Math.floor(Date.now() / 1000) + 60 });
    assert.equal((await jwtVerify(token, publicKey, { algorithms: ['EdDSA'] })).payload.sub, 'fixture-owner');
    fake.plan([
      { kind: 'tool', name: 'specimen_echo', args: { value: 'neutral' } },
      { kind: 'events', events: finalAnswer, fragment: true },
    ]);

    const response = await fetch(`${serviceUrl}/api/sotai/runs`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [], mode: 'ask' }),
    });

    const body = await response.text();
    assert.equal(response.status, 200);
    assert.match(body, /observed:neutral/);
    assert.match(body, /Neutral agent answer/);
    assert.equal((await fetch(`${serviceUrl}/`)).status, 404);
    assert.equal(fake.requests.length, 1, 'non-protocol probe cannot count as an agent run');
    assert.equal(fake.otherRequests.length, 1, 'non-protocol requests remain recorded');
    assert.deepEqual(calls, ['neutral']);
    assert.ok(auth.length >= 3);
    assert.ok(auth.every((value) => value === `Bearer ${token}`));
    assert.equal(fake.requests[0].grant, token);
    assert.equal(fake.requests[0].discovery, 'ready');
    assert.equal(fake.requests[0].calls.length, 1);
    assert.deepEqual(errors, []);
    assert.deepEqual(fake.errors, []);
    await fake.reset();
    fake.plan([
      { kind: 'raw', value: '{malformed}\n' },
      { kind: 'events', events: [complete, { type: 'text', delta: 'after complete' }] },
    ]);
    const malformed = await fetch(`${serviceUrl}/api/sotai/runs`, { method: 'POST', headers: { Authorization: 'Bearer fixture-unverified' }, body: '{}' });
    const raw = await malformed.text();
    assert.ok(raw.startsWith('{malformed}\n'));
    assert.match(raw, /after complete/);
    await fake.reset();
    fake.hold('self-stall');
    const abort = new AbortController();

    const stalled = await fetch(`${serviceUrl}/api/sotai/runs`, {
      method: 'POST',
      headers: { Authorization: 'Bearer fixture' },
      body: '{}',
      signal: abort.signal,
    });

    assert.equal(stalled.status, 200);
    await until(() => fake.requests.length === 1, 'self-check stalled request');
    abort.abort();
    await until(() => fake.requests[0].closed, 'self-check client closure');
    assert.deepEqual(fake.errors, []);
    assert.deepEqual(errors, []);

    return {
      signedFixtureVerified: true,
      mcpBearerForwarded: true,
      realMcpCallObserved: true,
      fragmentsObserved: true,
      malformedAndTrailingEventsPreserved: true,
      stallAndAbortObserved: true,
      nonProtocolRoutesRecordedSeparately: true,
    };
  } finally {
    await fake.close();
    mcp.closeAllConnections();
    await new Promise<void>((resolve, reject) => mcp.close((error) => (error ? reject(error) : resolve())));
  }
}
