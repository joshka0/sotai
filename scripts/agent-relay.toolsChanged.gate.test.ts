import { Predicate, type Schema } from 'effect';
// @vitest-environment node
// Gate tests for notifications/tools/list_changed on the dev agent relay (T4–T13 of failure-list-jos14-relay-tools-changed.md).
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:net';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { type Transport } from '@modelcontextprotocol/sdk/shared/transport.js';
import { JSONRPCMessageSchema, ToolListChangedNotificationSchema, type JSONRPCMessage } from '@modelcontextprotocol/sdk/types.js';
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';

const ROOT = path.resolve(import.meta.dirname, '..');

const TSX = path.join(ROOT, 'node_modules/.bin/tsx');

const ORIGIN = 'http://localhost:5173';

const freePort = (): Promise<number> => new Promise((resolve, reject) => {
  const server = createServer();
  server.once('error', reject);
  server.listen(0, '127.0.0.1', () => {
    const address = server.address();
    server.close(() => Predicate.isObjectOrArray(address) && address ? resolve(address.port) : reject(new Error('no port')));
  });
});

class RawStdio implements Transport {
  onmessage?: (message: JSONRPCMessage) => void;
  onclose?: () => void;
  onerror?: (error: Error) => void;
  stdout = '';
  private buffer = '';
  constructor(private readonly child: ChildProcessWithoutNullStreams) {}
  async start(): Promise<void> {
    this.child.stdout.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf8');
      this.stdout += text;
      this.buffer += text;
      let at: number;

      while ((at = this.buffer.indexOf('\n')) >= 0) {
        const line = this.buffer.slice(0, at).replace(/\r$/, '');
        this.buffer = this.buffer.slice(at + 1);

        if (!line) continue;

        try { this.onmessage?.(JSONRPCMessageSchema.parse(JSON.parse(line))); } catch (error) { this.onerror?.(error instanceof Error ? error : new Error(String(error))); }
      }
    });
    this.child.on('close', () => this.onclose?.());
  }
  async send(message: JSONRPCMessage): Promise<void> {
    this.child.stdin.write(`${JSON.stringify(message)}\n`);
  }
  async close(): Promise<void> {
    this.child.stdin.end();
  }
}

type Relay = Readonly<{
  port: number;
  token: string;
  child: ChildProcessWithoutNullStreams;
  client: Client;
  transport: RawStdio;
  stderr: () => string;
  notifications: () => number;
  waitForNotifications: (targetCount: number, timeoutMs?: number) => Promise<number>;
}>;

const relays: Relay[] = [];

const pages: WebSocket[] = [];

const startRelay = async (): Promise<Relay> => {
  const port = await freePort();
  const token = randomBytes(12).toString('hex');
  const child = spawn(TSX, ['scripts/agent-relay.ts', '--port', String(port), '--token', token], { cwd: ROOT, stdio: 'pipe' });
  let stderr = '';

  const listening = new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`relay did not start: ${stderr}`)), 20_000);
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');

      if (stderr.includes('agent-surface=1')) { clearTimeout(timer); resolve(); }
    });
    child.once('exit', code => { clearTimeout(timer); reject(new Error(`relay exited ${code}: ${stderr}`)); });
  });

  const transport = new RawStdio(child);
  const client = new Client({ name: 'relay-tools-changed-gate', version: '0.0.0' });
  let count = 0;
  const waiters: Array<() => void> = [];

  client.setNotificationHandler(ToolListChangedNotificationSchema, async () => {
    count += 1;

    for (const notify of waiters.splice(0)) notify();
  });

  const waitForNotifications = (targetCount: number, timeoutMs = 2_000): Promise<number> => {
    if (count >= targetCount) return Promise.resolve(count);

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`expected ${targetCount} tool list changed notifications within ${timeoutMs}ms, got ${count}`)), timeoutMs);

      const check = () => {
        if (count >= targetCount) {
          clearTimeout(timer);
          resolve(count);
        } else {
          waiters.push(check);
        }
      };

      waiters.push(check);
    });
  };

  const relay: Relay = { port, token, child, client, transport, stderr: () => stderr, notifications: () => count, waitForNotifications };
  relays.push(relay);
  await client.connect(transport);
  await listening;

  return relay;
};

afterEach(async () => {
  for (const page of pages.splice(0)) page.terminate();

  for (const relay of relays.splice(0)) {
    await relay.client.close().catch(() => {});

    if (relay.child.exitCode === null) {
      relay.child.kill('SIGTERM');
      await new Promise(resolve => { relay.child.once('exit', resolve); setTimeout(resolve, 3000); });

      if (relay.child.exitCode === null) relay.child.kill('SIGKILL');
    }
  }
});

type Request = { id: number; method: string; params?: Schema.Json };

type Page = Readonly<{ socket: WebSocket; requests: Request[]; closed: Promise<number> }>;

const openPage = async (
  relay: Relay, answer: (request: Request) => Schema.Json | undefined, options: { token?: string; origin?: string | null; host?: string; sendHello?: boolean } = {},
): Promise<Page> => {
  const headers = options.origin === null ? {} : { origin: options.origin ?? ORIGIN };
  const socket = new WebSocket(`ws://${options.host ?? '127.0.0.1'}:${relay.port}`, { headers });
  pages.push(socket);
  const requests: Request[] = [];

  const closed = new Promise<number>(resolve => {
    socket.once('close', code => resolve(code));
    socket.once('error', () => resolve(-1));
  });

  socket.on('message', data => {
    const request = /* SAFETY: The fake page receives request frames generated by this relay; the gate checks their method, id and params. */ JSON.parse(data.toString()) as Request;
    requests.push(request);
    const reply = answer(request);

    if (reply !== undefined) socket.send(JSON.stringify(reply));
  });

  const opened = await Promise.race([
    new Promise<boolean>(resolve => socket.once('open', () => resolve(true))),
    closed.then(() => false),
  ]);

  if (opened && options.sendHello !== false) socket.send(JSON.stringify({ hello: 'sotai-agent-page', token: options.token ?? relay.token }));
  await new Promise(resolve => setTimeout(resolve, 150));

  return { socket, requests, closed };
};

const TOOL = { name: 'sidebar.RowToggled', description: 'Open or close a row.', inputSchema: { type: 'object', properties: { id: { type: 'string' } } } };

const answerAll = (tools: ReadonlyArray<Schema.Json> = [TOOL], result: Schema.Json = { ok: true }) => (request: Request) =>
  ({ id: request.id, result: request.method === 'tools' ? tools : result });

const callText = async (relay: Relay, name: string, args: Schema.JsonObject = {}) => {
  const reply = await relay.client.callTool({ name, arguments: args }, undefined, { timeout: 60_000 });
  const content = /* SAFETY: This relay wraps each tool result in one text content item in its CallToolRequest handler. */ reply.content as Array<{ type: string; text: string }>;

  return /* SAFETY: JSON.parse has an untyped result; this keeps it unknown until the gate inspects it. */ JSON.parse(content[0]!.text) as unknown;
};

const pageToolNames = async (relay: Relay) => (await relay.client.listTools()).tools.map(tool => tool.name).filter(name => name.startsWith('sidebar.'));

describe('agent relay toolsChanged notifications', () => {
  it('T4 initialize declares capabilities.tools.listChanged: true', async () => {
    const relay = await startRelay();
    expect(relay.client.getServerCapabilities()?.tools?.listChanged).toBe(true);
    const lines = relay.transport.stdout.split('\n').filter(Boolean).map(line => /* SAFETY: Each stdout line is a JSON-RPC message; this narrows the parsed object to inspect initialize capabilities. */ JSON.parse(line) as { result?: { capabilities?: { tools?: { listChanged?: boolean } } } });
    const init = lines.find(msg => msg.result?.capabilities !== undefined);
    expect(init?.result?.capabilities?.tools?.listChanged).toBe(true);
  }, 40_000);

  it('T5 valid hello from page sends notifications/tools/list_changed within 2 s', async () => {
    const relay = await startRelay();
    expect(relay.notifications()).toBe(0);
    await openPage(relay, answerAll());
    await relay.waitForNotifications(1, 2_000);
    expect(await pageToolNames(relay)).toEqual(['sidebar.RowToggled']);
  }, 40_000);

  it('T6 toolsChanged from active page sends notifications/tools/list_changed', async () => {
    const relay = await startRelay();
    const page = await openPage(relay, answerAll());
    await relay.waitForNotifications(1, 2_000);
    page.socket.send(JSON.stringify({ toolsChanged: true }));
    await relay.waitForNotifications(2, 2_000);
  }, 40_000);

  it('T7 closing active page socket sends notifications/tools/list_changed and clears page tools', async () => {
    const relay = await startRelay();
    const page = await openPage(relay, answerAll());
    await relay.waitForNotifications(1, 2_000);
    expect(await pageToolNames(relay)).toEqual(['sidebar.RowToggled']);
    page.socket.close();
    await page.closed;
    await relay.waitForNotifications(2, 2_000);
    expect(await pageToolNames(relay)).toEqual([]);
  }, 40_000);

  it('T8 toolsChanged from an unauthenticated socket sends no notification and closes the socket', async () => {
    const relay = await startRelay();
    const unauth = await openPage(relay, () => undefined, { sendHello: false });
    expect(unauth.socket.readyState).toBe(WebSocket.OPEN);
    unauth.socket.send(JSON.stringify({ toolsChanged: true }));
    const code = await Promise.race([unauth.closed, new Promise<number>(resolve => setTimeout(() => resolve(-999), 2_000))]);
    expect(code).not.toBe(-999);
    await new Promise(resolve => setTimeout(resolve, 300));
    expect(relay.notifications()).toBe(0);
  }, 40_000);

  it('T9 toolsChanged from a replaced page sends no notification', async () => {
    const relay = await startRelay();
    const first = await openPage(relay, answerAll([{ ...TOOL, name: 'sidebar.First' }]));
    await relay.waitForNotifications(1, 2_000);
    const second = await openPage(relay, answerAll([{ ...TOOL, name: 'sidebar.Second' }]));
    await relay.waitForNotifications(2, 2_000);

    if (first.socket.readyState === WebSocket.OPEN) first.socket.send(JSON.stringify({ toolsChanged: true }));
    await new Promise(resolve => setTimeout(resolve, 400));
    expect(relay.notifications()).toBe(2);

    second.socket.send(JSON.stringify({ toolsChanged: true }));
    await relay.waitForNotifications(3, 2_000);
  }, 40_000);

  it('T10 toolsChanged while a call is pending does not end, alter, or answer the call', async () => {
    const relay = await startRelay();
    let release: (() => void) | undefined;

    const page = await openPage(relay, request => {
      if (request.method === 'call') {
        release?.();

        return undefined;
      }

      return answerAll()(request);
    });

    await relay.waitForNotifications(1, 2_000);
    let settled = false;
    const pending = callText(relay, 'sidebar.RowToggled', { id: 'x' }).then(value => { settled = true; return value; });
    await new Promise<void>(resolve => { release = resolve; });
    const callReq = page.requests.find(request => request.method === 'call')!;
    page.socket.send(JSON.stringify({ toolsChanged: true }));
    await relay.waitForNotifications(2, 2_000);
    await new Promise(resolve => setTimeout(resolve, 300));
    expect(settled).toBe(false);
    page.socket.send(JSON.stringify({ id: callReq.id, result: { ok: true, marker: 'real-answer' } }));
    expect(await pending).toEqual({ ok: true, marker: 'real-answer' });
  }, 40_000);

  it('T11 after a notification, tools/list asks the page again instead of returning a cached list', async () => {
    const relay = await startRelay();
    let tools = [{ ...TOOL, name: 'sidebar.Before' }];
    const page = await openPage(relay, request => answerAll(tools)(request));
    await relay.waitForNotifications(1, 2_000);
    expect(await pageToolNames(relay)).toEqual(['sidebar.Before']);
    tools = [{ ...TOOL, name: 'sidebar.After' }];
    page.socket.send(JSON.stringify({ toolsChanged: true }));
    await relay.waitForNotifications(2, 2_000);
    expect(await pageToolNames(relay)).toEqual(['sidebar.After']);
    expect(page.requests.filter(request => request.method === 'tools')).toHaveLength(2);
  }, 40_000);

  it('T12 stdout carries only MCP and stderr never carries tool schemas, arguments, or results across toolsChanged', async () => {
    const relay = await startRelay();
    const SECRET_SCHEMA = `schema-${randomBytes(8).toString('hex')}`;
    const SECRET_ARG = `arg-${randomBytes(8).toString('hex')}`;
    const SECRET_RESULT = `result-${randomBytes(8).toString('hex')}`;

    const secretTool = {
      name: 'sidebar.SecretSchemaTool',
      description: SECRET_SCHEMA,
      inputSchema: { type: 'object', properties: { [SECRET_SCHEMA]: { type: 'string' } } },
    };

    const page = await openPage(relay, request => {
      if (request.method === 'tools') return { id: request.id, result: [secretTool] };

      return { id: request.id, result: { ok: true, echo: SECRET_RESULT } };
    });

    await relay.waitForNotifications(1, 2_000);
    await relay.client.listTools();
    page.socket.send(JSON.stringify({ toolsChanged: true }));
    await relay.waitForNotifications(2, 2_000);
    await relay.client.listTools();
    await callText(relay, 'sidebar.SecretSchemaTool', { [SECRET_SCHEMA]: SECRET_ARG });
    page.socket.close();
    await page.closed;
    await relay.waitForNotifications(3, 2_000);
    await new Promise(resolve => setTimeout(resolve, 200));

    expect(relay.transport.stdout.length).toBeGreaterThan(0);

    for (const line of relay.transport.stdout.split('\n').filter(Boolean)) expect(JSON.parse(line), line.slice(0, 200)).toMatchObject({ jsonrpc: '2.0' });

    for (const secret of [SECRET_SCHEMA, SECRET_ARG, SECRET_RESULT]) expect(relay.stderr()).not.toContain(secret);
  }, 40_000);

  it('T13 wrong-token or wrong-origin page cannot cause a notification', async () => {
    const relay = await startRelay();

    for (const options of [{ token: 'wrong' }, { origin: 'http://example.com' }, { origin: 'https://localhost:5173' }, { origin: 'http://localhost.example.com:5173' }, { origin: null }]) {
      const bad = await openPage(relay, () => undefined, options);

      if (bad.socket.readyState === WebSocket.OPEN) bad.socket.send(JSON.stringify({ toolsChanged: true }));
      await new Promise(resolve => setTimeout(resolve, 200));
      expect(relay.notifications(), JSON.stringify(options)).toBe(0);
      bad.socket.terminate();
    }

    await openPage(relay, answerAll());
    await relay.waitForNotifications(1, 2_000);
  }, 40_000);
});
