// Spike (malleable UI): the stack for the jev-hand proof (STATUS.md, failure list J). Starts the real server and
// Vite on a private database and Redis prefix, seeds invented Acme data, starts the dev relay, and plays the agent:
// a local control port takes one relay call at a time and logs each call's tool name and outcome. jev-hand plays the person in its
// own browser and checks the rendered page; it never reads this log. Stop with SIGINT: everything is removed.
//
//   MALLEABLE_EVIDENCE=/share/effect-folio/malleable/jev-proof node e2e/malleable/jev-proof.mjs
//   curl -s localhost:<control>/call -d '{"name":"sidebar.RowToggled","args":{"id":"…"}}'
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import pg from 'pg';
import Redis from 'ioredis';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const root = path.resolve(import.meta.dirname, '../..');

const evidence = path.resolve(process.env.MALLEABLE_EVIDENCE ?? '/share/effect-folio/malleable/jev-proof');

fs.mkdirSync(evidence, { recursive: true });

const database = 'effect_sotai_malleable_jev';

const prefix = 'effect-folio:malleable-jev:';

const password = 'Acme-jev-fixture-3307!';

const admin = new pg.Client({ connectionString: 'postgres://postgres@127.0.0.1:5432/postgres' });

const redis = new Redis('redis://127.0.0.1:6379');

const children = [];

const freePort = () => new Promise((resolve, reject) => {
  const server = net.createServer(); server.once('error', reject);
  server.listen(0, '127.0.0.1', () => { const address = server.address(); server.close(() => resolve(address.port)); });
});

const [api, web, relayPort, control] = await Promise.all([freePort(), freePort(), freePort(), freePort()]);

const origin = `http://127.0.0.1:${web}`;

const env = { ...process.env, MALLEABLE_API_PORT: String(api), MALLEABLE_WEB_PORT: String(web),
  DATABASE_URL: `postgres://postgres@127.0.0.1:5432/${database}`,
  REDIS_URL: `redis://127.0.0.1:6379/?keyPrefix=${encodeURIComponent(prefix)}`,
  PUBLIC_URL: origin, PORT: String(api), ASSET_BACKEND: 'local',
  FOLIO_SECRET: randomBytes(32).toString('hex'), FOLIO_BOOTSTRAP_ADMIN_EMAIL: 'admin@acme.example', NODE_ENV: 'development',
};

const log = (line) => fs.appendFileSync(path.join(evidence, 'agent-log.jsonl'), `${JSON.stringify({ at: new Date().toISOString(), ...line })}\n`);

async function start(args, label, url) {
  const fd = fs.openSync(path.join(evidence, `${label}.log`), 'w');
  const child = spawn(process.execPath, args, { cwd: root, env, stdio: ['ignore', fd, fd] }); children.push(child);
  const until = Date.now() + 180_000;

  while (Date.now() < until) {
    if (child.exitCode !== null) throw new Error(`${label} exited ${child.exitCode}; see ${label}.log`);

    try { if ((await fetch(url, { signal: AbortSignal.timeout(1000) })).ok) return; } catch {}

    await delay(300);
  }

  throw new Error(`${label} did not become ready; see ${label}.log`);
}

async function raw(route, method = 'GET', body, cookie = '', principal) {
  const cookieHeader = cookie ? { Cookie: cookie } : {};
  const contentTypeHeader = body ? { 'content-type': 'application/json' } : {};
  const principalHeader = principal ? { 'x-sotai-expected-principal': `user:${principal}` } : {};
  const requestBody = body ? { body: JSON.stringify(body) } : {};

  const response = await fetch(`${origin}${route}`, { method,
    headers: { Origin: origin, ...cookieHeader, ...contentTypeHeader,
      ...principalHeader },
    ...requestBody,
  });

  if (!response.ok) throw new Error(`${method} ${route}: ${response.status}`);

  return response;
}

const cookies = response => response.headers.getSetCookie().map(item => item.split(';')[0]).join('; ');

async function seed() {
  const adminCookie = cookies(await raw('/api/auth/sign-up/email', 'POST', { email: 'admin@acme.example', name: 'Acme Admin', password }));
  const adminId = (await (await raw('/api/auth/state', 'GET', undefined, adminCookie)).json()).user.id;
  const { url } = await (await raw('/api/invites', 'POST', { email: 'ada@acme.example', grants: [] }, adminCookie, adminId)).json();

  const adaCookie = cookies(await raw(`/api/invite/${new URL(url).pathname.split('/').pop()}/accept`, 'POST',
    { email: 'ada@acme.example', name: 'Ada Example', username: 'ada', password }));

  const ada = (await (await raw('/api/auth/state', 'GET', undefined, adaCookie)).json()).user.id;
  const handbook = (await (await raw('/api/spaces', 'POST', { name: 'Acme Handbook' }, adminCookie, adminId)).json()).slug;
  await raw(`/api/nodes/${handbook}/grants/user/${ada}`, 'PUT', { role: 'editor' }, adminCookie, adminId);
  const pages = {};

  for (const name of ['Guides', 'Reference']) {
    const folder = (await (await raw('/api/folders', 'POST', { parent: handbook, name }, adminCookie, adminId)).json()).id;
    pages[name] = { folder, page: (await (await raw('/api/pages', 'POST', { parent: folder, title: `${name} introduction`, kind: 'doc' }, adminCookie, adminId)).json()).id };
  }

  return { handbook, pages };
}

let relay = null;

let exit = 0;

const stop = async () => {
  await relay?.close().catch(() => {});

  for (const child of children.reverse()) {
    if (child.exitCode !== null) continue;
    child.kill('SIGTERM');
    await Promise.race([new Promise(resolve => child.once('exit', resolve)), delay(5000)]);

    if (child.exitCode === null) child.kill('SIGKILL');
  }

  const keys = await redis.keys(`${prefix}*`);

 if (keys.length) await redis.del(...keys);
  await admin.query('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname=$1', [database]);
  await admin.query(`DROP DATABASE IF EXISTS ${database}`);
  fs.writeFileSync(path.join(evidence, 'cleanup.json'), JSON.stringify({ databaseDropped: true, redisKeysRemaining: (await redis.keys(`${prefix}*`)).length }));
  await redis.quit(); await admin.end();
  process.exit(exit);
};

process.on('SIGINT', stop);

 process.on('SIGTERM', stop);

try {
  await admin.connect();

  if ((await admin.query('SELECT 1 FROM pg_database WHERE datname=$1', [database])).rowCount) throw new Error(`Refuse existing database ${database}`);

  if ((await redis.keys(`${prefix}*`)).length) throw new Error(`Refuse existing Redis keys under ${prefix}`);
  await admin.query(`CREATE DATABASE ${database}`);
  await start(['--import', 'tsx', 'server/index.ts'], 'server', `http://127.0.0.1:${api}/api/health`);
  await start(['--import', 'tsx', 'e2e/malleable/serve.ts'], 'vite', `${origin}/@vite/client`);
  const fixture = await seed();
  const token = randomBytes(12).toString('hex');

  const transport = new StdioClientTransport({ command: path.join(root, 'node_modules/.bin/tsx'),
    args: ['scripts/agent-relay.ts', '--port', String(relayPort), '--token', token], cwd: root, stderr: 'pipe' });

  transport.stderr?.on('data', chunk => fs.appendFileSync(path.join(evidence, 'relay.log'), chunk));
  relay = new Client({ name: 'jev-proof-agent', version: '0.0.0' });
  await relay.connect(transport);
  const openUrl = `${origin}/?agent-surface=1&agent-relay=${encodeURIComponent(`ws://127.0.0.1:${relayPort}#${token}`)}`;
  fs.writeFileSync(path.join(evidence, 'stack.json'), JSON.stringify({ origin, openUrl, control: `http://127.0.0.1:${control}`,
    person: { email: 'ada@acme.example', password }, fixture }, null, 2));
  http.createServer((request, response) => {
    let body = '';
    request.on('data', chunk => { body += chunk; });
    request.on('end', async () => {
      try {
        const input = body ? JSON.parse(body) : {};
        let result;

        if (request.url === '/tools') result = (await relay.listTools()).tools.map(tool => tool.name);
        else if (request.url === '/call') result = await relay.callTool({ name: input.name, arguments: input.args ?? {} });
        else throw new Error('use /tools or /call');

        // As the relay: tool names and outcomes only. Arguments and results can hold a secret (a token fill).
        const outcome = request.url === '/call' ? (() => { try { const reply = JSON.parse(result.content?.[0]?.text ?? 'null');

          return { ok: reply?.ok ?? null, refusal: reply?.refusal?.code ?? null, effects: reply?.effects ?? [] }; } catch { return { ok: null }; } })() : { tools: result.length };

        log({ url: request.url, name: input.name ?? null, ...outcome });
        response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(result));
      } catch (error) { response.writeHead(400).end(String(error)); }
    });
  }).listen(control, '127.0.0.1');
  process.stderr.write(`ready ${path.join(evidence, 'stack.json')}\n`);
} catch (error) {
  exit = 1;
  fs.writeFileSync(path.join(evidence, 'runner-error.txt'), String(error));
  process.stderr.write(`${error}\n`);
  await stop();
}
