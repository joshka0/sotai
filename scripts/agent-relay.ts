import { Match, Schema } from 'effect';
import { Predicate } from 'effect';
// Spike (malleable UI): dev-only MCP stdio transport for the opted-in page agent.
// npx tsx scripts/agent-relay.ts [--port 8787] [--token <t>]
import { randomBytes } from 'node:crypto';
import { parseArgs } from 'node:util';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema, ToolSchema } from '@modelcontextprotocol/sdk/types.js';
import { WebSocket, WebSocketServer, type VerifyClientCallbackSync } from 'ws';
import { MAX_RELAY_MESSAGE, parsePageMessage, relayTarget, type RelayMethod } from '../web/src/app/fk/agentSurface/relayProtocol';

const { values } = parseArgs({ options: { port: { type: 'string', default: '8787' }, token: { type: 'string' } } });

const token = values.token ?? randomBytes(24).toString('hex');

const target = relayTarget(`ws://127.0.0.1:${values.port}#${token}`);

if (!target) throw new Error('Use a port from 1024 to 65535 and a nonempty token without whitespace or #.');

const unavailable = (reason: string) => ({ ok: false, refusal: { code: 'unavailable', reason } });

const invalid = (reason: string) => ({ ok: false, refusal: { code: 'invalid', reason } });

// The page's tools come and go with its connection and its state, so the client must list them again on a change.
const server = new Server({ name: 'sotai-agent-relay', version: '0.0.1' }, { capabilities: { tools: { listChanged: true } } });

let closing = false;

/** Tells the MCP client to list the tools again. Before the client connects there is nobody to tell: it lists first. */
const toolsChanged = (): void => {
  if (closing || !server.transport) return;
  // The only failure is a client that went away while the notice was on its way; nobody is left to tell.
  server.sendToolListChanged().catch(() => undefined);
};

// State: this process owns the active socket, monotonic request ids, pending replies and their timers.
// Each pending reply belongs to one authenticated socket and ends on reply, close, replacement or timeout.
let page: WebSocket | null = null;

let sequence = 0;

const pending = new Map<number, { socket: WebSocket; finish: (result: Schema.Json) => void }>();

const finishSocket = (socket: WebSocket, reason: string): void => {
  if (page === socket) { page = null; toolsChanged(); }

  for (const entry of pending.values()) if (entry.socket === socket) entry.finish(unavailable(reason));
};

const request = (method: RelayMethod, params?: Schema.Json): Promise<Schema.Json> => {
  const socket = page;

  if (!socket || socket.readyState !== WebSocket.OPEN) return Promise.resolve(unavailable('no page is connected'));
  const id = ++sequence;
  const requestParams = params === undefined ? {} : { params };

  const text = JSON.stringify({ id, method, ...requestParams });

  if (text.length > MAX_RELAY_MESSAGE) {
    finishSocket(socket, 'relay request too large');
    socket.close(1009, 'relay request too large');

    return Promise.resolve(invalid('relay request too large'));
  }

  return new Promise(resolve => {
    const timer = setTimeout(() => finish(unavailable('the page did not answer')), 30_000);

    const finish = (result: Schema.Json): void => {
      if (!pending.delete(id)) return;
      clearTimeout(timer);
      resolve(result);
    };

    pending.set(id, { socket, finish });
    socket.send(text, error => { if (error) finish(unavailable('the page disconnected')); });
  });
};

const sockets = new WebSocketServer({
  host: '127.0.0.1', port: Number(values.port), maxPayload: MAX_RELAY_MESSAGE * 4,
  verifyClient: (info: Parameters<VerifyClientCallbackSync>[0]) => /^http:\/\/(localhost|127\.0\.0\.1):[0-9]+$/.test(info.origin),
});

sockets.on('connection', socket => {
  let authenticated = false;
  const helloTimer = setTimeout(() => socket.close(1008, 'page hello required'), 30_000);
  socket.on('message', (data, binary) => {
    if (socket.readyState !== WebSocket.OPEN) return;
    const message = binary ? null : parsePageMessage(data.toString());

    if (!message) { socket.close(1008, 'invalid page message');

 return; }

    if (!authenticated) {
      if (!('hello' in message) || message.token !== token) { socket.close(1008, 'invalid page hello');

 return; }

      authenticated = true;
      clearTimeout(helloTimer);
      const previous = page;
      page = socket;

      if (previous && previous !== socket) {
        finishSocket(previous, 'the connected page was replaced');
        previous.close(1000, 'page replaced');
      }

      toolsChanged();

      return;
    }

    if ('hello' in message || socket !== page) { socket.close(1008, 'unexpected page message');

 return; }

    if ('toolsChanged' in message) { toolsChanged();

 return; }

    const entry = pending.get(message.id);

    if (entry?.socket === socket) entry.finish(message.error === undefined ? message.result ?? null : unavailable(message.error));
  });
  socket.on('close', () => { clearTimeout(helloTimer); finishSocket(socket, 'the page disconnected'); });
  socket.on('error', () => { finishSocket(socket, 'the page disconnected'); socket.terminate(); });
});

const emptyInput = { type: 'object' as const, properties: {}, additionalProperties: false };

const tourInput = {
  type: 'object' as const, additionalProperties: false, required: ['question', 'steps'], properties: {
    question: { type: 'string' }, steps: { type: 'array', minItems: 1, maxItems: 12, items: {
      type: 'object', additionalProperties: false, required: ['tool', 'say'], properties: {
        tool: { type: 'string' }, say: { type: 'string', minLength: 1 }, args: { type: 'object' },
      },
    } },
  },
};

const extras = [
  { name: 'read_view', description: 'Read what the page agent can see now.', inputSchema: emptyInput },
  { name: 'read_host', description: 'Read the page host log, undo, tour, stage and notice. Never a secret.', inputSchema: emptyInput },
  { name: 'tour.check', description: 'Check a tour against the page without dispatching it.', inputSchema: tourInput },
  { name: 'tour.propose', description: 'Check and show a guided tour for the person to follow.', inputSchema: tourInput },
];

server.setRequestHandler(ListToolsRequestSchema, async () => {
  const result = await request('tools');
  const tools = ToolSchema.array().safeParse(result);

  const pageTools = tools.success ? tools.data : [];

  return { tools: [...extras, ...pageTools] };
});

server.setRequestHandler(CallToolRequestSchema, async input => {
  const name = input.params.name;
  const args = Schema.decodeUnknownSync(Schema.Json)(input.params.arguments ?? {});

  const result = await Match.value(name).pipe(
    Match.when('read_view', () => request('view')),
    Match.when('read_host', () => request('host')),
    Match.when('tour.check', () => request('checkTour', args)),
    Match.when('tour.propose', () => request('proposeTour', args)),
    Match.orElse(() => request('call', { name, args })),
  );

  // Tool names and outcomes only. Arguments, results and error messages can contain a secret.
  process.stderr.write(`${JSON.stringify({ tool: name, outcome: result && Predicate.isObjectOrArray(result) && 'ok' in result && result.ok === false ? 'refused' : 'answered' })}\n`);

  return { content: [{ type: 'text', text: JSON.stringify(result ?? null) }] };
});

const stop = (): void => {
  if (closing) return;
  closing = true;

  for (const socket of sockets.clients) { finishSocket(socket, 'the relay stopped'); socket.terminate(); }

  sockets.close();
  void server.close();
};

server.onclose = stop;

process.once('SIGINT', stop);

process.once('SIGTERM', stop);

sockets.on('error', () => { process.stderr.write('The agent relay could not listen on its local port.\n'); process.exitCode = 1; stop(); });

sockets.on('listening', () => process.stderr.write(`Open the app with ?agent-surface=1&agent-relay=${encodeURIComponent(`${target.url}#${token}`)}\n`));

await server.connect(new StdioServerTransport());
