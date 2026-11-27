import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID, createHash } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import pg from 'pg';
import { execFileSync } from 'node:child_process';
import { z } from 'zod';
import * as Y from 'yjs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { Stack, DATA, ROOT } from './stack.ts';
import type { Person } from '../authz-sockets/client.ts';
import { gitFixtureEnv } from '../git-fixture.ts';

// Schema and wire names are fixed by the failure-list amendment of 2026-10-22.
export const schema = {
  content: 'page_content',
  versions: 'page_versions',
  trash: 'deleted',
  snapshot: 'ydoc',
  nodes: 'authorization_nodes',
  events: 'authorization_log',
  trashItems: 'trash_items',
};

export const routes = {
  history: (id: string) => `/api/pages/${id}/history`,
  version: (id: string, rev: string | number) => `/api/pages/${id}/history/${rev}`,
  restore: (id: string, rev: string | number) => `/api/pages/${id}/restore/${rev}`,
};

export class Prerequisite extends Error {}

export class Parked extends Error {}

export const kinds = ['doc', 'board', 'table', 'form', 'base'] as const;

export type Kind = (typeof kinds)[number];

export const stamp = (s: string) => `${s}-${randomUUID()}`;

export const digest = (s: string) => createHash('sha256').update(s).digest('hex');

export const bodyPart = (s: string) => s.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '');

export const stack = new Stack(path.join(ROOT, `e2e/content-store/artifacts/server-${process.pid}.txt`), { server: 4994, postgres: 5594, redis: 6494 });

process.env.AUTHZ_LIVE_GATE_BASE = stack.base;

export const c = await import('../authz-sockets/client.ts');

export let manager: Person;

export let editor: Person;

export let viewer: Person;

export let outsider: Person;

export let pool: pg.Pool;

let mcp: Client | undefined;

let clientsClosed = false;

export const evidence: string[] = [];

export const cleanupCallbacks: (() => Promise<void> | void)[] = [];

export const note = (s: string) => evidence.push(s);

export const protocol = { mirror: true };

export let legacy: { docId: string; sha: string; relink: { space: string; targetId: string; targetPath: string; canvasPath: string } } | undefined;

export async function setup(seedLegacy = false) {
  let legacyDir: string | undefined;

  if (seedLegacy) {
    const dir = path.join(ROOT, 'e2e/content-store/artifacts/legacy-source');
    assert.ok(!fs.existsSync(dir), 'legacy-source already exists; preserve it before starting a new run');
    fs.mkdirSync(dir, { recursive: true });

    const archive = execFileSync(
      'git',
      ['archive', '--format=tar', '03865f1', 'server', 'shared', 'db', 'package.json', 'tsconfig.json', 'tsconfig.node.json'],
      { maxBuffer: 32 * 1024 * 1024 },
    );

    execFileSync('tar', ['-xf', '-', '-C', dir], { input: archive });
    fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(dir, 'node_modules'));
    fs.symlinkSync(DATA, path.join(dir, 'data'));
    stack.entry = path.join(dir, 'server/index.ts');
    legacyDir = dir;
    cleanupCallbacks.push(async () => {
      if (stack.alive && stack.entry === path.join(dir, 'server/index.ts')) await stack.stop();
      fs.rmSync(dir, { recursive: true, force: true });
    });
  }

  await stack.open();
  pool = new pg.Pool({ connectionString: stack.databaseUrl(), connectionTimeoutMillis: 3000, query_timeout: 5000 });
  pool.on('error', (e) => note(`Idle gate DB connection ended: ${e.message}`));
  manager = await c.admin();
  editor = await c.person(manager.cookie, 'content-editor');
  viewer = await c.person(manager.cookie, 'content-viewer');
  outsider = await c.person(manager.cookie, 'content-outsider');

  if (seedLegacy) {
    const space = await c.space(manager.cookie, 'Legacy Git history control');
    const { id: docId } = await fixture('doc', space);
    const root = path.join(DATA, 'repos', (await node(space)).space);
    const relinkSpace = await c.space(manager.cookie, 'Legacy canvas links');
    const target = await fixture('doc', relinkSpace);
    const targetNode = await node(target.id);
    const canvasPath = 'linked.canvas';
    fs.writeFileSync(
      path.join(DATA, 'repos', targetNode.space, canvasPath),
      JSON.stringify({ nodes: [{ id: 'file-card', type: 'file', file: targetNode.path, x: 0, y: 0, width: 200, height: 100 }], edges: [] }) + '\n',
    );
    const env = gitFixtureEnv(process.env);
    execFileSync('git', ['-C', root, 'add', '--', '.'], { env });
    execFileSync(
      'git',
      [
        '-C',
        root,
        '-c',
        'user.name=Gate fixture',
        '-c',
        'user.email=gate@example.com',
        '-c',
        'commit.gpgsign=false',
        'commit',
        '-m',
        'Capture synthetic legacy content',
      ],
      { stdio: 'ignore', env },
    );
    const sha = execFileSync('git', ['-C', root, 'rev-parse', 'HEAD'], { encoding: 'utf8', env }).trim();
    assert.match(sha, /^[a-f0-9]{40}$/);
    c.ok(await c.http(routes.version(docId, sha), 'GET', undefined, { cookie: manager.cookie }), 'legacy valid-SHA positive control');
    legacy = { docId, sha, relink: { space: targetNode.space, targetId: target.id, targetPath: targetNode.path, canvasPath } };
    await stack.stop();
    stack.entry = 'server/index.ts';

    if (legacyDir) fs.rmSync(legacyDir, { recursive: true });
    await stack.start();
  }

  const pat = c.ok(await c.http('/api/me/tokens', 'POST', { name: 'Content gate', scopes: ['read', 'write'] }, { cookie: editor.cookie }), 'create MCP token');
  const token = z.string().parse(pat.token);
  mcp = new Client({ name: 'content-store-gate', version: '1.0.0' });
  await mcp.connect(new StreamableHTTPClientTransport(new URL('/mcp', stack.base), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }));
}

export async function closeClients() {
  c.closeAll();

  if (clientsClosed) return;
  clientsClosed = true;
  await mcp?.close();
  await pool?.end();
}

export async function sql(text: string, values: unknown[] = []) {
  try {
    return await pool.query(text, values);
  } catch (e) {
    if (e instanceof Error && 'code' in e && (e.code === '42P01' || e.code === '42703')) throw new Prerequisite(e.message);
    throw e;
  }
}

const contentRow = z.object({ page_id: z.string(), body: z.string(), rev: z.coerce.number().int(), tx: z.string() }).passthrough();

export async function row(id: string) {
  const r = await sql(`SELECT *, xmin::text AS tx FROM ${schema.content} WHERE page_id=$1`, [id]);

  if (!r.rows.length) throw new Prerequisite(`no ${schema.content} row for ${id}`);

  return contentRow.parse(r.rows[0]);
}

export async function maybeRow(id: string) {
  try {
    return await row(id);
  } catch (e) {
    if (e instanceof Prerequisite) {
      note(`Row unavailable: ${e.message}`);

      return undefined;
    }

    throw e;
  }
}

export async function versions(id: string) {
  const r = await sql(`SELECT *, xmin::text AS tx FROM ${schema.versions} WHERE page_id=$1 ORDER BY rev DESC`, [id]);

  return z.array(contentRow).parse(r.rows);
}

export async function node(id: string) {
  const r = await sql(`SELECT *, xmin::text AS tx FROM ${schema.nodes} WHERE id=$1`, [id]);

  return z.object({ id: z.string(), path: z.string(), space: z.string(), tx: z.string(), deleted: z.boolean() }).parse(r.rows[0]);
}

export async function mirror(id: string) {
  const n = await node(id);

  return path.join(DATA, 'repos', n.space, n.path);
}

export async function get(id: string, cookie = manager.cookie) {
  return c.ok(await c.http(`/api/pages/${id}`, 'GET', undefined, { cookie }), 'GET page');
}

export async function read(id: string, kind: Kind = 'doc') {
  const p = await get(id);

  if (kind === 'base')
    return z.string().parse(c.ok(await c.http(`/api/pages/${id}/base/source`, 'GET', undefined, { cookie: manager.cookie }), 'GET base source').source);

  return z.string().parse(kind === 'board' ? p.svg : p.markdown);
}

export async function fixture(kind: Kind = 'doc', parent?: string) {
  let spaceId = parent;

  if (!spaceId) {
    spaceId = await c.space(manager.cookie, 'Content gate');
    await c.grant(manager.cookie, spaceId, `user/${editor.id}`, 'editor');
    await c.grant(manager.cookie, spaceId, `user/${viewer.id}`, 'viewer');
  }

  const p = c.ok(
    await c.http(
      '/api/pages',
      'POST',
      { parent: spaceId, title: stamp('Content'), kind, ...(kind === 'table' ? { columns: [{ id: 'gate_text', name: 'Gate text', type: 'text' }] } : {}) },
      { cookie: manager.cookie },
    ),
    `create ${kind}`,
  );

  const id = z.string().parse(p.id);
  note(`Created ${kind} ${id}`);

  return { id, spaceId, kind };
}

export async function put(id: string, markdown: string) {
  return c.http(`/api/pages/${id}`, 'PUT', { markdown }, { cookie: editor.cookie });
}

export async function replace(id: string, markdown: string) {
  c.ok(await put(id, markdown), 'PUT body');
}

export async function tool(name: string, args: Record<string, unknown>) {
  assert.ok(mcp);
  const result = await mcp.callTool({ name, arguments: args });
  assert.ok(!result.isError, `${name} refused: ${JSON.stringify(result.content)}`);
  note(`MCP ${name} accepted`);

  return z.record(z.string(), z.unknown()).parse(result.structuredContent);
}

export async function callTool(name: string, args: Record<string, unknown>) {
  assert.ok(mcp);

  return mcp.callTool({ name, arguments: args });
}

export async function update(id: string, markdown: string) {
  assert.ok(mcp);
  const result = await mcp.callTool({ name: 'sotai_update_page', arguments: { id, markdown } });
  note(`MCP sotai_update_page isError=${Boolean(result.isError)}`);

  return result;
}

export async function mcpReplace(id: string, markdown: string) {
  const r = await update(id, markdown);
  assert.ok(!r.isError, `MCP sotai_update_page refused: ${JSON.stringify(r.content)}`);
}

export async function properties(id: string, value = stamp('property')) {
  return c.http(`/api/pages/${id}/properties`, 'PUT', { properties: { gate: value } }, { cookie: editor.cookie });
}

export async function ownWrite(id: string, kind: Kind, token: string) {
  if (kind === 'table') {
    const table = c.ok(await c.http(`/api/tables/${id}`, 'GET', undefined, { cookie: editor.cookie }), 'read table schema');
    const columns = z.array(z.object({ id: z.string() }).passthrough()).parse(table.columns);
    assert.ok(columns[0], 'table has a starter column');

    return c.http(`/api/tables/${id}/rows`, 'POST', { rows: [{ [columns[0].id]: token }] }, { cookie: editor.cookie });
  }

  if (kind === 'board') {
    const svg = (await read(id, kind)).replace('</svg>', `<!-- ${token} --></svg>`);

    return c.http(`/api/pages/${id}`, 'PUT', { svg }, { cookie: editor.cookie });
  }

  if (kind === 'base') {
    const current = c.ok(await c.http(`/api/pages/${id}/base/source`, 'GET', undefined, { cookie: editor.cookie }), 'base source');

    return c.http(`/api/pages/${id}/base`, 'PUT', { etag: current.etag, source: `${current.source}\n# ${token}\n` }, { cookie: editor.cookie });
  }

  const before = await read(id, kind);

  return put(id, kind === 'form' ? `${before}\n<!-- ${token} -->\n` : `# Content\n\n${token}\n`);
}

export async function live(id: string, kind: Kind = 'doc') {
  const socket = await c.joined(id, { cookie: editor.cookie });
  await delay(100);

  return {
    socket,
    text: () => roomText(socket.doc, kind),
    write: (token: string) => {
      if (kind === 'doc') socket.write(token);
      else if (kind === 'table') {
        const t = socket.doc.getText('tail');
        t.insert(t.length, `\n${token}\n`);
      } else {
        socket.doc.getMap('elements').set(token, {
          id: token,
          type: 'text',
          x: 0,
          y: 0,
          width: 200,
          height: 25,
          angle: 0,
          strokeColor: '#1e1e1e',
          backgroundColor: 'transparent',
          fillStyle: 'solid',
          strokeWidth: 1,
          strokeStyle: 'solid',
          roughness: 0,
          opacity: 100,
          groupIds: [],
          frameId: null,
          index: 'a0',
          roundness: null,
          seed: 1,
          version: 1,
          versionNonce: 1,
          isDeleted: false,
          boundElements: null,
          updated: Date.now(),
          link: null,
          locked: false,
          fontSize: 20,
          fontFamily: 1,
          text: token,
          originalText: token,
          textAlign: 'left',
          verticalAlign: 'top',
          containerId: null,
          autoResize: true,
          lineHeight: 1.25,
        });
      }
    },
  };
}

export async function committed(id: string, token: string, kind: Kind = 'doc', ms = 5000) {
  await c.until(
    async () => {
      const r = await maybeRow(id);

      return r ? r.body.includes(token) : (await read(id, kind)).includes(token);
    },
    ms,
    `committed text ${token}`,
  );
}

export async function quietMirror(id: string, ms = 5000) {
  if (!protocol.mirror) return;
  const r = await row(id);
  const file = await mirror(id);
  await c.until(async () => fs.existsSync(file) && fs.readFileSync(file, 'utf8') === r.body, ms, 'mirror equals committed body');
  note(`Mirror sha256=${digest(r.body)} rev=${r.rev}`);
}

export async function deleted(id: string) {
  const title = (await get(id)).title;
  c.ok(await c.http(`/api/pages/${id}`, 'DELETE', undefined, { cookie: manager.cookie }), 'delete page');

  const items = z
    .array(z.object({ id: z.string(), title: z.string() }).passthrough())
    .parse(c.ok(await c.http('/api/trash', 'GET', undefined, { cookie: manager.cookie }), 'list trash').items);

  const trash = items.find((i) => i.title === title);
  assert.ok(trash, 'deleted page has a trash record');

  return trash.id;
}

export async function restoreTrash(id: string) {
  return c.ok(await c.http(`/api/trash/${id}/restore`, 'POST', {}, { cookie: manager.cookie }), 'restore trash');
}

export function snapshotOf(r: z.infer<typeof contentRow>) {
  if (!(schema.snapshot in r)) throw new Prerequisite(`missing ${schema.content}.${schema.snapshot}`);
  const bytes = z.instanceof(Buffer).nullable().parse(r[schema.snapshot]);
  assert.ok(bytes?.length, 'a kind with a room stores its Yjs snapshot in the content row');

  return { tx: r.tx, snapshot: bytes.toString('base64') };
}

export async function snapshot(id: string) {
  return snapshotOf(await row(id));
}

export function roomText(doc: Y.Doc, kind: Kind) {
  if (kind === 'doc') return doc.getText('content').toString();

  if (kind === 'table') return doc.getText('tail').toString();
  const elements = z.array(z.object({ isDeleted: z.boolean().optional(), text: z.string().optional() })).parse([...doc.getMap('elements').values()]);

  return elements
    .filter((e) => !e.isDeleted)
    .map((e) => e.text ?? '')
    .join('\n');
}

export async function atomic(id: string, before: number, hasRoom: boolean, explicit = false) {
  const r = await row(id);
  assert.equal(r.rev, before + 1, 'one revision per commit');

  if (hasRoom) snapshotOf(r);

  if (explicit) {
    const v = (await versions(id)).filter((v) => v.rev === r.rev);
    assert.equal(v.length, 1, 'one explicit version');
    assert.equal(v[0].body, r.body, 'version body equals content');
    assert.equal(v[0].tx, r.tx, 'version and content xmin');
  }

  note(`rev=${r.rev} content xmin=${r.tx}`);

  return r;
}

export async function readonlyMirror<T>(run: () => Promise<T>) {
  const root = path.join(DATA, 'repos');
  const modes: [string, number][] = [];

  function walk(dir: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory() && entry.name !== '.git') walk(path.join(dir, entry.name));
    }

    modes.push([dir, fs.statSync(dir).mode & 0o777]);
    fs.chmodSync(dir, 0o555);
  }

  walk(root);
  let restored = false;

  const restore = () => {
    if (restored) return;
    restored = true;

    for (const [dir, mode] of [...modes].reverse()) fs.chmodSync(dir, mode);
  };

  cleanupCallbacks.push(restore);

  try {
    const control = path.join(root, '.gate-permission-control');
    assert.throws(() => fs.writeFileSync(control, 'must fail'), 'chmod must actually refuse a file write');

    return await run();
  } finally {
    restore();
    cleanupCallbacks.splice(cleanupCallbacks.indexOf(restore), 1);
  }
}

export function snapshotText(encoded: string, kind: Kind = 'doc') {
  const doc = new Y.Doc();

  try {
    Y.applyUpdate(doc, Buffer.from(encoded, 'base64'));

    return roomText(doc, kind);
  } finally {
    doc.destroy();
  }
}

export async function restoredContent(oldId: string, trashId: string) {
  const before = await row(oldId);

  if (!(schema.snapshot in before)) throw new Prerequisite(`missing ${schema.content}.${schema.snapshot}`);
  const id = z.string().parse((await restoreTrash(trashId)).pageId);
  assert.notEqual(id, oldId, 'trash restore allocates a fresh page identity');
  const after = await row(id);
  assert.equal(after.body, before.body, 'restore moves the canonical body to the new identity');
  assert.deepEqual(after[schema.snapshot], before[schema.snapshot], 'restore moves the canonical Yjs snapshot');
  assert.equal(after[schema.trash], false);
  const old = await sql(`SELECT page_id FROM ${schema.content} WHERE page_id=$1`, [oldId]);
  assert.equal(old.rows.length, 0, 'restore removes the trashed content identity');

  return { id, before, after };
}
