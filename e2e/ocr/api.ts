import assert from 'node:assert/strict';
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { z } from 'zod';
import pg from 'pg';
import { S3Client, CreateBucketCommand, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { Stack, BOOTSTRAP_EMAIL } from './stack.ts';
import { sha, type Fixture } from './fixtures.ts';

export const object = z.record(z.string(), z.unknown());

export const pageMeta = z.object({ id: z.string(), space: z.string(), path: z.string() }).passthrough();

export type Page = z.infer<typeof pageMeta>;

export type User = { id: string; cookie: string; mcp: Client };

export const observations: string[] = [];

export const note = (text: string) => observations.push(text);

export class Prerequisite extends Error {}

export class API {
  owner!: User;
  viewer!: User;
  db: pg.Pool;
  s3: S3Client;
  private clients: Client[] = [];
  constructor(readonly stack: Stack, readonly trace: string) {
    this.db = new pg.Pool({ connectionString: stack.databaseUrl(), connectionTimeoutMillis: 3000, query_timeout: 5000 });
    this.db.on('error', () => note('Postgres evidence pool disconnected'));
    const env = stack.assetEnv();
    this.s3 = new S3Client({ endpoint: env.S3_ENDPOINT, region: env.S3_REGION, forcePathStyle: true, credentials: { accessKeyId: env.S3_ACCESS_KEY, secretAccessKey: env.S3_SECRET_KEY } });
  }
  async raw(route: string, user?: Pick<User, 'cookie'>, init: RequestInit = {}) {
    const begin = Date.now();
    const response = await fetch(new URL(route, this.stack.base), { ...init, redirect: 'manual', headers: { Origin: this.stack.base, ...(user ? { Cookie: user.cookie } : {}), ...init.headers }, signal: AbortSignal.timeout(30_000) });
    const bytes = Buffer.from(await response.arrayBuffer());
    const elapsedMs = Date.now() - begin;

    // Routes with capabilities are deliberately absent from traces.
    if (!/auth|invite|share/.test(route)) this.record({ kind: 'HTTP', route, method: init.method ?? 'GET', status: response.status, sha256: sha(bytes), elapsedMs });

    return { status: response.status, headers: response.headers, bytes, elapsedMs };
  }
  record(value: unknown) { fs.appendFileSync(this.trace, JSON.stringify({ at: new Date().toISOString(), value }) + '\n'); }
  async json(route: string, method = 'GET', body?: unknown, user: Pick<User, 'cookie'> = this.owner) {
    const response = await this.raw(route, user, { method, ...(body === undefined ? {} : { body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } }) });
    assert.ok(response.status >= 200 && response.status < 300, `${method} ${route.replace(/invite\/[^/]+/, 'invite/[redacted]')} returned ${response.status}`);

    return object.parse(JSON.parse(response.bytes.toString()));
  }
  async tool(name: string, args: Record<string, unknown>, user = this.owner) {
    const result = await user.mcp.callTool({ name, arguments: args });
    this.record({ kind: 'MCP', user: user.id, name, args, isError: result.isError ?? false, structuredContent: result.structuredContent, content: result.content });

    return result;
  }
  async read(id: string, user = this.owner) {
    const result = await this.tool('sotai_read_page', { id }, user);
    assert.ok(!result.isError, 'MCP sotai_read_page refused the authorized page');

    return object.parse(result.structuredContent);
  }
  async connect(user: { id: string; cookie: string }): Promise<User> {
    const pat = await this.json('/api/me/tokens', 'POST', { name: 'OCR acceptance', scopes: ['read', 'write'] }, user);
    const token = z.string().parse(pat.token);
    const mcp = new Client({ name: 'ocr-acceptance-gate', version: '1' }); this.clients.push(mcp);
    await mcp.connect(new StreamableHTTPClientTransport(new URL('/mcp', this.stack.base), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }));

    return { ...user, mcp };
  }
  private async signUp(route: string, email: string) {
    const response = await this.raw(route, undefined, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: 'OCR-local-fixture-password-918!', name: 'Gate user' }) });
    assert.ok(response.status >= 200 && response.status < 300, `sign-up failed: ${response.status}`);
    const cookie = response.headers.getSetCookie().map(value => value.split(';')[0]).join('; '); assert.ok(cookie, 'sign-up must set a session');
    const state = await this.raw('/api/auth/get-session', { cookie });
    const id = z.object({ user: z.object({ id: z.string() }) }).parse(JSON.parse(state.bytes.toString())).user.id;

    return this.connect({ id, cookie });
  }
  async assets() {
    const until = Date.now() + 30_000;

    while (true) {
      try { if ((await fetch(`${this.stack.assetEnv().S3_ENDPOINT}/minio/health/ready`, { signal: AbortSignal.timeout(1000) })).ok) break; } catch {}

      assert.ok(Date.now() < until, 'MinIO readiness timed out'); await delay(100);
    }

    await this.s3.send(new CreateBucketCommand({ Bucket: 'ocr-gate' }));
    const control = Buffer.from('OCR asset store control');
    await this.s3.send(new PutObjectCommand({ Bucket: 'ocr-gate', Key: 'control', Body: control }));
    const read = await this.s3.send(new GetObjectCommand({ Bucket: 'ocr-gate', Key: 'control' }));
    assert.ok(read.Body); assert.deepEqual(Buffer.from(await read.Body.transformToByteArray()), control);
    await this.s3.send(new DeleteObjectCommand({ Bucket: 'ocr-gate', Key: 'control' }));
  }
  async setup() {
    await this.assets();
    this.owner = await this.signUp('/api/auth/sign-up/email', BOOTSTRAP_EMAIL);
    const email = `reader-${randomUUID()}@example.com`;
    const invitation = await this.json('/api/invites', 'POST', { email, grants: [] });
    const token = new URL(z.string().parse(invitation.url), this.stack.base).pathname.split('/').at(-1); assert.ok(token);
    this.viewer = await this.signUp(`/api/invite/${token}/accept`, email);
    // A normal text-page positive control proves both search observers work.
    const space = await this.space();
    const page = await this.json('/api/pages', 'POST', { parent: space, title: 'Search control' });
    const id = z.string().parse(page.id);
    await this.json(`/api/pages/${id}`, 'PUT', { markdown: '# Control\n\nnectarine 294817\n' });
    await this.search(id, 'nectarine', true);
    note('MCP PATs, REST search, MCP search and MinIO byte controls passed');
  }
  async space() { return z.string().parse((await this.json('/api/spaces', 'POST', { name: `OCR ${randomUUID()}` })).id); }
  async grant(space: string) { await this.json(`/api/nodes/${space}/grants/user/${this.viewer.id}`, 'PUT', { role: 'viewer' }); }
  async upload(fixture: Fixture, page?: Page, space?: string) {
    const parent = space ?? page?.space ?? await this.space();
    const form = new FormData(); form.append('parentPath', '');
    form.append('file', new Blob([new Uint8Array(fixture.bytes)], { type: 'application/octet-stream' }), `${randomUUID()}-${fixture.name}`);
    const response = await this.raw(page ? `/api/pages/${page.id}/file` : `/api/spaces/${parent}/file`, this.owner, { method: 'POST', body: form });
    assert.equal(response.status, page ? 200 : 201, 'file upload/replace');
    const result = pageMeta.parse(JSON.parse(response.bytes.toString()));
    note(`Uploaded ${fixture.name} to ${result.id}, sha256=${sha(fixture.bytes)}`);

    return result;
  }
  status(value: Record<string, unknown>) {
    const parsed = z.enum(['pending', 'running', 'done', 'failed']).safeParse(value.ocrStatus);
    assert.ok(parsed.success, `sotai_read_page missing valid ocrStatus (got ${String(value.ocrStatus)})`);

    return parsed.data;
  }
  async wait(id: string, desired: 'done' | 'failed' | 'running' = 'done') {
    const until = Date.now() + (desired === 'running' ? 30_000 : 90_000);

    while (true) {
      const value = await this.read(id); const status = this.status(value);

      if (status === desired) return value;
      assert.ok(status !== 'failed' && (desired !== 'running' || status !== 'done'), `OCR ended as ${status} before observed ${desired}`);
      assert.ok(Date.now() < until, `OCR never reached ${desired} (last ${status})`); await delay(50);
    }
  }
  async completed(page: Page, fixture: Fixture) {
    const value = await this.wait(page.id); const text = z.string().safeParse(value.ocrText);
    assert.ok(text.success, 'done OCR must have ocrText');

    for (const word of [...fixture.words, ...fixture.numbers]) assert.ok(text.data.toLowerCase().includes(word), `OCR misses ${word}`);

    return value;
  }
  async hits(query: string, user = this.owner) {
    const rest = await this.json(`/api/search?q=${encodeURIComponent(query)}`, 'GET', undefined, user);
    const mcp = await this.tool('sotai_search_pages', { query }, user); assert.ok(!mcp.isError, 'sotai_search_pages failed');
    const schema = z.object({ hits: z.array(z.object({ id: z.string() }).passthrough()) });

    return [schema.parse(rest).hits, schema.parse(mcp.structuredContent).hits];
  }
  async search(id: string, query: string, present: boolean, user = this.owner) {
    for (const [index, hits] of (await this.hits(query, user)).entries()) assert.equal(hits.some(hit => hit.id === id), present, `${index ? 'MCP' : 'REST'} search ${query} page ${id}`);
  }
  async bytes(page: Page, fixture: Fixture) {
    for (const route of [`/api/pages/${page.id}/file?download=1`, `/api/pages/${page.id}/file`, `/files/${encodeURIComponent(page.space)}/${page.path.split('/').map(encodeURIComponent).join('/')}`]) {
      const response = await this.raw(route, this.owner); assert.equal(response.status, 200); assert.deepEqual(response.bytes, fixture.bytes, `${route} changed bytes`);
    }

    const stored = await this.s3.send(new GetObjectCommand({ Bucket: 'ocr-gate', Key: sha(fixture.bytes) }));
    assert.ok(stored.Body); assert.deepEqual(Buffer.from(await stored.Body.transformToByteArray()), fixture.bytes);
    note(`Download, page, files and MinIO bytes match sha256=${sha(fixture.bytes)}`);
  }
  async reconnect() {
    // Session cookies survive a process restart; MCP transports do not.
    await Promise.allSettled(this.clients.map(client => client.close())); this.clients = [];
    this.owner = await this.connect(this.owner); this.viewer = await this.connect(this.viewer);
  }
  private closing: Promise<void> | undefined;
  async close() {
    this.closing ??= (async () => { await Promise.allSettled(this.clients.map(client => client.close())); await this.db.end(); this.s3.destroy(); })();

    return this.closing;
  }
}
