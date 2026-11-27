import http, { type ServerResponse } from 'node:http';
import { createHash } from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { z } from 'zod';
import { ports } from '../assistant-bedrock/ports.ts';

export const servicePort = ports.bedrock + 2;

export const serviceUrl = `http://127.0.0.1:${servicePort}`;

export const audience = 'urn:example:sotai-agent';

export const complete = { type: 'complete', inputTokens: 10, outputTokens: 5 };

export const finalAnswer = [{ type: 'text', delta: 'Neutral agent answer.' }, complete];

export const toolSchema = z
  .object({
    name: z.string(),
    inputSchema: z.record(z.string(), z.unknown()),
    annotations: z.object({ readOnlyHint: z.boolean().optional() }).passthrough().optional(),
  })
  .passthrough();

export type Tool = z.infer<typeof toolSchema>;

export type Capture = {
  route: string;
  method: string;
  contentType: string;
  grant: string;
  body: unknown;
  closed: boolean;
  tools: Tool[];
  calls: { name: string; args: Record<string, unknown>; result: unknown }[];
  discovery: 'pending' | 'ready' | 'refused';
  failure?: string;
};

export type Action =
  | { kind: 'events'; events: unknown[]; fragment?: boolean }
  | { kind: 'raw'; value: string }
  | { kind: 'tool'; name: string; args: Record<string, unknown>; id?: string }
  | { kind: 'barrier'; name: string }
  | { kind: 'disconnect' };

export type Script = { status?: number; actions: Action[] };

export class FakeAgent {
  readonly requests: Capture[] = [];
  readonly otherRequests: Capture[] = [];
  readonly errors: string[] = [];
  readonly scripts: Script[] = [];
  readonly barriers = new Map<string, (() => void)[]>();
  private responses = new Set<ServerResponse>();
  private clients = new Set<Client>();
  private server = http.createServer((req, res) => {
    void this.respond(req, res).catch((error) => {
      this.errors.push(String(error));
      res.destroy();
    });
  });
  constructor(readonly sotai: string) {}
  async open() {
    await new Promise<void>((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(servicePort, '127.0.0.1', resolve);
    });
  }
  plan(actions: Action[], status?: number) {
    this.scripts.push({ actions, status });
  }
  hold(name = 'release') {
    this.plan([
      { kind: 'barrier', name },
      { kind: 'events', events: finalAnswer },
    ]);
  }
  release(name = 'release') {
    for (const done of this.barriers.get(name) ?? []) done();
    this.barriers.delete(name);
  }
  private async respond(req: http.IncomingMessage, res: ServerResponse) {
    const chunks: Buffer[] = [];

    for await (const chunk of req) chunks.push(Buffer.from(chunk));
    let body: unknown;

    try {
      body = JSON.parse(Buffer.concat(chunks).toString());
    } catch {
      body = Buffer.concat(chunks).toString();
    }

    const capture: Capture = {
      route: req.url ?? '',
      method: req.method ?? '',
      contentType: req.headers['content-type'] ?? '',
      grant: (req.headers.authorization ?? '').replace(/^Bearer /, ''),
      body,
      closed: false,
      tools: [],
      calls: [],
      discovery: 'pending',
    };

    this.responses.add(res);

    const closed = new Promise<void>((resolve) =>
      res.once('close', () => {
        capture.closed = true;
        this.responses.delete(res);
        resolve();
      }),
    );

    if (capture.method !== 'POST' || capture.route !== '/api/sotai/runs') {
      capture.discovery = 'refused';
      this.otherRequests.push(capture);
      res.writeHead(404);
      res.end();

      return;
    }

    this.requests.push(capture);
    const script = this.scripts.shift() ?? { actions: [{ kind: 'events', events: finalAnswer }] };

    if (script.status) {
      res.writeHead(script.status, { 'content-type': 'text/plain' });
      res.end('PRIVATE_SERVICE_ERROR Authorization=PRIVATE_HEADER');

      return;
    }

    res.writeHead(200, { 'content-type': 'application/x-ndjson' });
    res.flushHeaders();
    const client = new Client({ name: 'sotai-scripted-model', version: '1' });
    this.clients.add(client);

    try {
      try {
        await client.connect(
          new StreamableHTTPClientTransport(new URL('/mcp', this.sotai), { requestInit: { headers: { Authorization: `Bearer ${capture.grant}` } } }),
        );
        capture.tools = z.array(toolSchema).parse((await client.listTools()).tools);
        capture.discovery = 'ready';
      } catch (error) {
        capture.discovery = 'refused';
        capture.failure = String(error);
      }

      for (const action of script.actions) {
        if (res.destroyed) break;

        if (action.kind === 'barrier') {
          await Promise.race([closed, new Promise<void>((resolve) => this.barriers.set(action.name, [...(this.barriers.get(action.name) ?? []), resolve]))]);
        } else if (action.kind === 'events') {
          for (const event of action.events) {
            const bytes = Buffer.from(JSON.stringify(event) + '\n');

            if (action.fragment) for (let i = 0; i < bytes.length; i++) res.write(bytes.subarray(i, i + 1));
            else res.write(bytes);
          }
        } else if (action.kind === 'raw') res.write(action.value);
        else if (action.kind === 'disconnect') {
          res.destroy();
          break;
        } else {
          const id = action.id ?? `call-${capture.calls.length}`;
          res.write(JSON.stringify({ type: 'step', id, kind: 'tool', name: action.name, status: 'running', input: action.args }) + '\n');
          let result: unknown;

          try {
            result = await client.callTool({ name: action.name, arguments: action.args });
          } catch (error) {
            result = { isError: true, content: [{ type: 'text', text: String(error) }] };
          }

          capture.calls.push({ name: action.name, args: action.args, result });
          res.write(
            JSON.stringify({
              type: 'step',
              id,
              kind: 'tool',
              name: action.name,
              status: z.object({ isError: z.boolean().optional() }).passthrough().parse(result).isError ? 'error' : 'done',
              result,
            }) + '\n',
          );
        }
      }

      if (!res.destroyed) res.end();
    } finally {
      await client.close();
      this.clients.delete(client);
    }
  }
  receipt(requests = this.requests) {
    return requests.map(({ grant, ...request }) => ({ ...request, grantHash: createHash('sha256').update(grant).digest('hex') }));
  }
  async reset() {
    for (const response of this.responses) response.destroy();

    for (const key of this.barriers.keys()) this.release(key);

    for (const client of this.clients) await client.close();
    this.requests.length = 0;
    this.otherRequests.length = 0;
    this.scripts.length = 0;
    this.errors.length = 0;
  }
  async close() {
    await this.reset();
    this.server.closeAllConnections();
    await new Promise<void>((resolve, reject) => this.server.close((error) => (error ? reject(error) : resolve())));
  }
}
