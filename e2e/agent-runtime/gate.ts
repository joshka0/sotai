import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import WebSocket from 'ws';
import { z } from 'zod';
import { Gate, until, terminals, text } from '../assistant-bedrock/gate.ts';
import { Simulator, object } from '../assistant-bedrock/simulator.ts';
import { field, eventSchema, type Actor } from '../assistant-bedrock/http.ts';
import { Stack } from '../assistant-bedrock/stack.ts';
import { FakeAgent, type Capture, type Action, finalAnswer } from './fake.ts';

export class ProductMissing extends assert.AssertionError {
  constructor(message: string) {
    super({ message });
  }
}

export class HarnessError extends Error {}

export class AgentGate extends Gate {
  constructor(
    stack: Stack,
    readonly agent: FakeAgent,
    folder: string,
  ) {
    super(stack, new Simulator(), folder);
  }
  override requestCount() {
    return this.agent.requests.length;
  }
  legacyImports() {
    return super.egress().filter((e) => ['cursor-module-load', 'bedrock-module-load'].includes(String(e.kind)));
  }
  override egress() {
    return super.egress().filter((e) => e.kind !== 'bedrock-module-load');
  }
  override async select(runtime: 'off' | 'cursor' | 'bedrock' | 'agent' = 'agent') {
    const res = await this.http.call('/api/admin/assistant/runtime', 'PUT', { runtime }, this.admin);

    if (runtime === 'agent' && res.status !== 200) throw new ProductMissing(`admin cannot select agent: HTTP ${res.status}`);
    assert.equal(res.status, 200, `select ${runtime}`);

    return object(res.body);
  }
  override async finish(run: Awaited<ReturnType<Gate['start']>>, expected: 'complete' | 'error' | 'stopped' = 'complete') {
    const sub = this.subscribe(run);
    await sub.done;
    assert.equal(terminals(sub.events).length, 1, 'one terminal event');
    assert.equal(terminals(sub.events)[0].type, expected);
    const seq = sub.events.filter((e) => e.type !== 'ping').map((e) => z.number().int().positive().parse(e.seq));
    assert.ok(
      seq.every((n, i) => i === 0 || n > seq[i - 1]),
      'strict event sequence',
    );
    this.save(`${run.runId}.json`, {
      events: sub.events,
      history: (await this.http.call(`/api/assistant/chat?conversationId=${run.conversationId}`, 'GET', undefined, run.actor)).body,
    });

    return sub;
  }
  async capture(index = 0): Promise<Capture> {
    await until(() => this.agent.requests.length > index, 'agent service request');
    const cap = this.agent.requests[index];
    await until(() => cap.discovery !== 'pending', 'grant MCP discovery');
    assert.equal(cap.discovery, 'ready', `active grant cannot use MCP: ${cap.failure}`);
    assert.ok(
      cap.tools.some((t) => t.name === 'sotai_read_page'),
      'active grant offers sotai_read_page',
    );

    return cap;
  }
  async active(extra: Record<string, unknown> = {}, actor = this.member) {
    this.agent.hold();
    const index = this.agent.requests.length;
    const run = await this.start(extra, actor);
    const cap = await this.capture(index);
    const visible = await this.mcp(cap.grant, 'sotai_read_page', { id: actor.id === this.owner.id ? this.hiddenPage : this.page });
    assert.equal(visible.isError, false, 'active grant visible read control');

    return { run, cap };
  }
  async mcp(token: string, name?: string, args: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
    const client = new Client({ name: 'grant-probe', version: '1' });

    try {
      await client.connect(
        new StreamableHTTPClientTransport(new URL('/mcp', this.stack.base), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }),
      );

      if (!name) return object(await client.listTools());
      const result = object(await client.callTool({ name, arguments: args }));

      return { ...result, isError: result.isError === true };
    } finally {
      await client.close();
    }
  }
  async refused(token: string) {
    const response = await this.http.call(
      '/mcp',
      'POST',
      {
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'grant-rejection', version: '1' } },
      },
      { token },
    );

    assert.equal(response.status, 401, 'grant must be refused at authentication');
  }
  async scripted(actions: Action[], extra: Record<string, unknown> = {}, actor = this.member, expected: 'complete' | 'error' = 'complete') {
    const index = this.agent.requests.length;
    this.agent.plan(actions);
    const run = await this.start(extra, actor);
    const sub = await this.finish(run, expected);
    assert.ok(this.agent.requests[index], 'run reached the fake agent service');

    return { run, sub, cap: this.agent.requests[index] };
  }
  async tool(name: string, args: Record<string, unknown>, extra: Record<string, unknown> = {}, actor = this.member) {
    const value = await this.scripted(
      [
        { kind: 'tool', name, args },
        { kind: 'events', events: finalAnswer },
      ],
      extra,
      actor,
    );

    assert.equal(value.cap.discovery, 'ready');
    assert.equal(value.cap.calls.length, 1);
    const result = object(value.cap.calls[0].result);
    const normalized: Record<string, unknown> = { ...result, isError: result.isError === true };

    return { ...value, result: normalized };
  }
  async site() {
    const slug = field(
      await this.http.json(
        '/api/spaces',
        'POST',
        {
          name: `Public agent ${createHash('sha256')
            .update(String(Date.now()) + Math.random())
            .digest('hex')
            .slice(0, 8)}`,
        },
        this.admin,
      ),
      'slug',
    );

    await this.http.json(`/api/nodes/${slug}/publication`, 'PUT', undefined, this.admin);
    await this.http.json(
      `/api/spaces/${slug}/public-settings`,
      'PUT',
      { subdomain: null, domain: null, allowDownload: false, allowAssistant: true },
      this.admin,
    );
    const page = await this.createPage(this.admin, slug, 'Published guide', 'PUBLIC_VISIBLE');
    const hidden = await this.createPage(this.admin, slug, 'Hidden guide', 'PUBLIC_HIDDEN');
    await this.http.json(`/api/nodes/${hidden}/restriction`, 'PUT', undefined, this.admin);
    assert.equal((await this.http.call(`/api/public/spaces/${slug}/pages/${page}`)).status, 200);
    assert.equal((await this.http.call(`/api/public/spaces/${slug}/pages/${hidden}`)).status, 404);

    return { slug, page, hidden };
  }
  async publicStart(slug: string, body: Record<string, unknown> = {}) {
    const res = await this.http.call(`/api/public/spaces/${slug}/assistant/runs`, 'POST', { message: 'Neutral public question', ...body });
    assert.equal(res.status, 202, 'public agent admission');
    const run = { runId: field(res.body, 'runId'), conversationId: field(res.body, 'conversationId'), guestToken: field(res.body, 'guestToken') };
    this.cleanups.push(async () => {
      await this.http.call(`/api/public/spaces/${slug}/assistant/runs/${run.runId}/stop`, 'POST', { guestToken: run.guestToken });
    });

    return run;
  }
  async publicFinish(slug: string, run: Awaited<ReturnType<AgentGate['publicStart']>>, expected = 'complete') {
    const response = await this.http.call(`/api/public/spaces/${slug}/assistant/runs/${run.runId}/events?guestToken=${run.guestToken}`);
    assert.equal(response.status, 200);

    const events = response.text
      .trim()
      .split('\n')
      .filter(Boolean)
      .map((line) => eventSchema.parse(JSON.parse(line)));

    assert.equal(terminals(events).length, 1);
    assert.equal(terminals(events)[0].type, expected);
    this.save(`public-${run.runId}.json`, { events });

    return events;
  }
  async socket(token?: string, cookie?: string) {
    return new Promise<number>((resolve, reject) => {
      const socket = new WebSocket(`${this.stack.base.replace('http:', 'ws:')}/collab/${this.restricted}`, {
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(cookie ? { Cookie: cookie } : {}), Origin: this.stack.base },
        handshakeTimeout: 5000,
      });

      let finished = false;

      const end = (status: number) => {
        finished = true;
        resolve(status);
        socket.terminate();
      };

      socket.once('open', () => end(101));
      socket.once('unexpected-response', (_req, response) => {
        response.resume();
        end(response.statusCode ?? 0);
      });
      socket.on('error', (error) => {
        if (!finished) reject(new HarnessError(`socket fixture: ${error.message}`));
      });
    });
  }
  override async reset() {
    await super.reset();
    await this.agent.reset();
  }
}

export { object, field, until, terminals, text, eventSchema };
