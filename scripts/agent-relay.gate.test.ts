import { Predicate, type Schema } from 'effect';
// @vitest-environment node
// Gate tests for the dev agent relay process (R4–R11 of failure list m5), written from the doc comments of
// `scripts/agent-relay.ts` and `relayProtocol.ts` and the brief codex-m5-relay.md, not from the implementation.
// Each test starts the real relay as a child process, talks MCP on its stdio with the SDK client over a transport
// that keeps every raw stdout byte, and plays the page with a `ws` client.
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createServer, connect as tcpConnect } from 'node:net';
import { networkInterfaces } from 'node:os';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { type Transport } from '@modelcontextprotocol/sdk/shared/transport.js';
import { JSONRPCMessageSchema, type JSONRPCMessage } from '@modelcontextprotocol/sdk/types.js';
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

/** A stdio transport over a child we own, so the test sees every stdout byte (R10). */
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

type Relay = Readonly<{ port: number; token: string; child: ChildProcessWithoutNullStreams; client: Client; transport: RawStdio; stderr: () => string }>;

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
  const client = new Client({ name: 'relay-gate', version: '0.0.0' });
  const relay: Relay = { port, token, child, client, transport, stderr: () => stderr };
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

/** A scripted page: sends the hello, records each request, answers with `answer` (undefined: no answer). */
const openPage = async (
  relay: Relay, answer: (request: Request) => Schema.Json | undefined, options: { token?: string; origin?: string | null; host?: string } = {},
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

  if (opened) socket.send(JSON.stringify({ hello: 'sotai-agent-page', token: options.token ?? relay.token }));
  // Let the relay take the hello before the test asks for anything.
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

describe('agent relay process', () => {
  it('R4 listens on 127.0.0.1 only', async () => {
    const relay = await startRelay();
    const outside = Object.values(networkInterfaces()).flat().find(address => address && address.family === 'IPv4' && !address.internal)?.address;
    expect(outside, 'this host needs a non-loopback IPv4 address for R4').toBeTruthy();

    const reach = (host: string) => new Promise<boolean>(resolve => {
      const socket = tcpConnect({ host, port: relay.port });
      socket.once('connect', () => { socket.destroy(); resolve(true); });
      socket.once('error', () => resolve(false));
      setTimeout(() => { socket.destroy(); resolve(false); }, 2000);
    });

    expect(await reach('127.0.0.1')).toBe(true);
    expect(await reach(outside!)).toBe(false);
    expect(await reach('::1')).toBe(false);
  }, 40_000);

  it('R5 a page with a wrong token, a foreign Origin or no Origin gets no requests and cannot answer', async () => {
    const relay = await startRelay();

    for (const options of [{ token: 'wrong' }, { origin: 'http://example.com' }, { origin: 'https://localhost:5173' }, { origin: 'http://localhost.example.com:5173' }, { origin: null }]) {
      const bad = await openPage(relay, request => ({ id: request.id, result: [{ ...TOOL, name: 'sidebar.Forged' }] }), options);
      expect(await pageToolNames(relay), JSON.stringify(options)).toEqual([]);
      expect(await callText(relay, 'sidebar.RowToggled', { id: 'x' }), JSON.stringify(options)).toMatchObject({ ok: false, refusal: { code: 'unavailable' } });
      expect(bad.requests, JSON.stringify(options)).toEqual([]);
      bad.socket.terminate();
    }

    // Control: the right token and a local Origin are served.
    const good = await openPage(relay, answerAll());
    expect(await pageToolNames(relay)).toEqual(['sidebar.RowToggled']);
    expect(good.requests.length).toBeGreaterThan(0);
  }, 60_000);

  it('R5 a wrong-token page cannot answer a request meant for the right page', async () => {
    const relay = await startRelay();
    let release: (() => void) | undefined;

    const good = await openPage(relay, request => {
      if (request.method === 'call') { release?.();

 return undefined; }

      return answerAll()(request);
    });

    const bad = await openPage(relay, () => undefined, { token: 'wrong' });
    const pending = callText(relay, 'sidebar.RowToggled', { id: 'x' });
    await new Promise<void>(resolve => { release = resolve; });
    const id = good.requests.find(request => request.method === 'call')!.id;

    if (bad.socket.readyState === WebSocket.OPEN) bad.socket.send(JSON.stringify({ id, result: { ok: true, forged: true } }));
    await new Promise(resolve => setTimeout(resolve, 200));
    good.socket.send(JSON.stringify({ id, result: { ok: true, real: true } }));
    expect(await pending).toEqual({ ok: true, real: true });
  }, 60_000);

  it('R6 a second page with the right token replaces the first, and the first gets no more requests', async () => {
    const relay = await startRelay();
    const first = await openPage(relay, answerAll([{ ...TOOL, name: 'sidebar.First' }]));
    const second = await openPage(relay, answerAll([{ ...TOOL, name: 'sidebar.Second' }]));
    const before = first.requests.length;
    expect(await pageToolNames(relay)).toEqual(['sidebar.Second']);
    expect(await callText(relay, 'sidebar.RowToggled', { id: 'x' })).toEqual({ ok: true });
    expect(first.requests.length).toBe(before);
    expect(second.requests.map(request => request.method)).toEqual(['tools', 'call']);
  }, 60_000);

  it('R7 tools/list asks the page each time', async () => {
    const relay = await startRelay();
    let tools = [{ ...TOOL, name: 'sidebar.Before' }];
    const page = await openPage(relay, request => answerAll(tools)(request));
    expect(await pageToolNames(relay)).toEqual(['sidebar.Before']);
    tools = [{ ...TOOL, name: 'sidebar.After' }];
    expect(await pageToolNames(relay)).toEqual(['sidebar.After']);
    expect(page.requests.filter(request => request.method === 'tools')).toHaveLength(2);
  }, 60_000);

  it('R8 a call with no page connected answers unavailable at once', async () => {
    const relay = await startRelay();
    const started = Date.now();
    expect(await callText(relay, 'sidebar.RowToggled', { id: 'x' })).toMatchObject({ ok: false, refusal: { code: 'unavailable' } });
    expect(await callText(relay, 'read_view')).toMatchObject({ ok: false, refusal: { code: 'unavailable' } });
    expect(Date.now() - started).toBeLessThan(5000);
    // The page left: the same holds after a disconnect.
    const page = await openPage(relay, answerAll());
    page.socket.close();
    await page.closed;
    await new Promise(resolve => setTimeout(resolve, 200));
    expect(await callText(relay, 'sidebar.RowToggled', { id: 'x' })).toMatchObject({ ok: false, refusal: { code: 'unavailable' } });
  }, 60_000);

  it('R9 a page that never answers makes a call end unavailable within 30 s', async () => {
    const relay = await startRelay();
    await openPage(relay, request => request.method === 'call' ? undefined : answerAll()(request));
    const started = Date.now();
    const result = await callText(relay, 'sidebar.RowToggled', { id: 'x' });
    const elapsed = Date.now() - started;
    expect(result).toMatchObject({ ok: false, refusal: { code: 'unavailable' } });
    expect(elapsed).toBeGreaterThanOrEqual(29_000);
    expect(elapsed).toBeLessThan(32_000);
  }, 60_000);

  it('R10 stdout carries only MCP, and stderr never carries a call argument, result or error text', async () => {
    const relay = await startRelay();
    const SECRET_ARG = `arg-${randomBytes(8).toString('hex')}`;
    const SECRET_RESULT = `result-${randomBytes(8).toString('hex')}`;
    const SECRET_ERROR = `error-${randomBytes(8).toString('hex')}`;
    await openPage(relay, (request): Schema.Json => {
      if (request.method === 'tools') return { id: request.id, result: [TOOL] };
      const params = /* SAFETY: This gate branch handles a call request generated from the named tool invocation below. */ request.params as { name?: string } | undefined;

      if (params?.name === 'sidebar.Fails') return { id: request.id, error: SECRET_ERROR };

      return { id: request.id, result: { ok: true, echo: SECRET_RESULT } };
    });
    await relay.client.listTools();
    await callText(relay, 'sidebar.TypedConfluenceToken', { value: SECRET_ARG });
    await callText(relay, 'sidebar.Fails', { value: SECRET_ARG });
    await callText(relay, 'read_view');
    await callText(relay, 'tour.check', { question: SECRET_ARG, steps: [{ tool: 'sidebar.RowToggled', say: SECRET_ARG }] });
    await new Promise(resolve => setTimeout(resolve, 200));
    const stdout = relay.transport.stdout;
    expect(stdout.length).toBeGreaterThan(0);

    for (const line of stdout.split('\n').filter(Boolean)) expect(JSON.parse(line), line.slice(0, 200)).toMatchObject({ jsonrpc: '2.0' });

    for (const secret of [SECRET_ARG, SECRET_RESULT, SECRET_ERROR]) expect(relay.stderr()).not.toContain(secret);
  }, 60_000);

  it('R11 the page result reaches the agent unchanged', async () => {
    const relay = await startRelay();

    const result = {
      ok: true, text: 'quote " backslash \\ newline \n emoji 😀 null-char \u0000', numbers: [0, -1, 1.5, 1e21],
      nested: { empty: {}, list: [], nil: null, deep: { flag: false } }, order: { z: 1, a: 2 },
    };

    const page = await openPage(relay, answerAll([TOOL], result));
    const args = { id: 'p-style', extra: { list: [1, 'two', null] } };
    const received = await callText(relay, 'sidebar.RowToggled', args);
    expect(received).toEqual(result);
    expect(JSON.stringify(received)).toBe(JSON.stringify(result));
    expect(page.requests.find(request => request.method === 'call')?.params).toEqual({ name: 'sidebar.RowToggled', args });
    // A page `null` result and a refusal object pass through too.
    const refusal = { ok: false, refusal: { code: 'forbidden', reason: 'not yours' } };
    const second = await openPage(relay, request => ({ id: request.id, result: request.method === 'call' ? refusal : [TOOL] }));
    void second;
    expect(await callText(relay, 'sidebar.RowToggled', { id: 'x' })).toEqual(refusal);
  }, 60_000);
});
