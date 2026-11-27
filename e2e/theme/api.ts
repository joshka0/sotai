import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { deflateSync, inflateSync } from 'node:zlib';
import { z } from 'zod';
import { S3Client, CreateBucketCommand, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { Stack, BOOTSTRAP_EMAIL } from './stack.ts';
import { markdown } from './fixtures.ts';
import { sha } from './evidence.ts';
import { captureSessionOwner, cookieWriteHeaders } from '../principal-fixture.ts';

const object = z.record(z.string(), z.unknown());

const id = z.object({ id: z.string() });

export class API {
  cookie = '';
  space = ''; page = ''; table = ''; board = ''; share = ''; attachment = '';
  readonly attachmentBytes = Buffer.from('Theme attachment sentinel 351902\n');
  constructor(readonly stack: Stack, readonly folder: string) {}
  async raw(route: string, init: RequestInit = {}, authenticated = true) {
    const response = await fetch(new URL(route, this.stack.base), { ...init, headers: { Origin: this.stack.base, ...(authenticated && this.cookie ? { Cookie: this.cookie, ...cookieWriteHeaders(this.cookie, init.method ?? 'GET') } : {}), ...init.headers }, signal: AbortSignal.timeout(30_000) });
    const bytes = Buffer.from(await response.arrayBuffer());

    if (!/auth|share|tokens/.test(route)) fs.appendFileSync(path.join(this.folder, 'http.jsonl'), JSON.stringify({ route, method: init.method ?? 'GET', status: response.status, sha256: sha(bytes) }) + '\n');

    return { status: response.status, bytes, headers: response.headers };
  }
  async json(route: string, method = 'GET', body?: unknown) {
    const response = await this.raw(route, { method, ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) });
    assert.ok(response.status >= 200 && response.status < 300, `${method} ${route.replace(/share.*/, 'share/[redacted]')} returned ${response.status}: ${response.bytes.toString().slice(0, 300)}`);

    return object.parse(JSON.parse(response.bytes.toString()));
  }
  async assets() {
    const env = this.stack.assetEnv();
    const s3 = new S3Client({ endpoint: env.S3_ENDPOINT, region: env.S3_REGION, forcePathStyle: true, credentials: { accessKeyId: env.S3_ACCESS_KEY, secretAccessKey: env.S3_SECRET_KEY } });

    try {
      await s3.send(new CreateBucketCommand({ Bucket: env.S3_BUCKET }));
      const control = Buffer.from('theme gate asset positive control');
      await s3.send(new PutObjectCommand({ Bucket: env.S3_BUCKET, Key: 'control', Body: control }));
      const back = await s3.send(new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: 'control' }));
      assert.ok(back.Body); assert.deepEqual(Buffer.from(await back.Body.transformToByteArray()), control);
      await s3.send(new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: 'control' }));
    } finally { s3.destroy(); }
  }
  async bootstrap() {
    const response = await this.raw('/api/auth/sign-up/email', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: BOOTSTRAP_EMAIL, name: 'Theme Gate', password: 'Theme-fixture-918274!' }) }, false);
    assert.equal(response.status, 200, 'bootstrap sign-up');
    this.cookie = response.headers.getSetCookie().map(value => value.split(';')[0]).join('; '); assert.ok(this.cookie, 'bootstrap session');
    const account = z.object({ user: id }).parse(JSON.parse(response.bytes.toString()));
    captureSessionOwner(this.cookie, account.user.id);
  }
  async setup() {
    this.space = id.parse(await this.json('/api/spaces', 'POST', { name: 'Theme specimens' })).id;
    this.page = id.parse(await this.json('/api/pages', 'POST', { parent: this.space, title: 'Theme content sentinel' })).id;
    await this.json(`/api/pages/${this.page}`, 'PUT', { markdown });
    this.table = id.parse(await this.json('/api/pages', 'POST', { parent: this.space, title: 'Theme table', kind: 'table', columns: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'status', name: 'Status', type: 'status', options: [{ value: 'Approved', color: 'green' }] }] })).id;
    await this.json(`/api/tables/${this.table}/rows`, 'POST', { rows: [{ name: 'Stable row', status: 'Approved' }] });
    this.board = id.parse(await this.json('/api/pages', 'POST', { parent: this.space, title: 'Theme board', kind: 'board' })).id;
    const scene = { type: 'excalidraw', version: 2, source: 'theme-gate', elements: [{ id: 'stable-note', type: 'rectangle', x: 40, y: 40, width: 180, height: 180, angle: 0, strokeColor: 'transparent', backgroundColor: '#fff3a3', fillStyle: 'solid', strokeWidth: 1, strokeStyle: 'solid', roughness: 0, opacity: 100, groupIds: [], frameId: null, index: 'a0', roundness: { type: 3 }, seed: 42, version: 1, versionNonce: 1, isDeleted: false, boundElements: null, updated: 1, link: null, locked: false }], appState: { viewBackgroundColor: '#ffffff' }, files: {} };
    const encoded = Buffer.from(JSON.stringify({ version: '1', encoding: 'bstring', compressed: true, encoded: deflateSync(Buffer.from(JSON.stringify(scene))).toString('latin1') }), 'latin1').toString('base64');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="260" height="260"><metadata><!-- payload-start -->${encoded}<!-- payload-end --></metadata><rect x="40" y="40" width="180" height="180" fill="#fff3a3"/></svg>`;
    await this.json(`/api/pages/${this.board}`, 'PUT', { svg });
    const form = new FormData(); form.append('file', new Blob([new Uint8Array(this.attachmentBytes)]), 'theme-sentinel.txt');
    const upload = await this.raw(`/api/spaces/${this.space}/assets`, { method: 'POST', body: form }); assert.equal(upload.status, 201, 'attachment positive control');
    this.attachment = z.object({ url: z.string() }).parse(JSON.parse(upload.bytes.toString())).url;
    const shared = await this.json(`/api/nodes/${this.page}/share-links`, 'POST', {});
    this.share = z.string().parse(shared.token);
    await this.json(`/api/nodes/${this.space}/publication`, 'PUT', {});
  }
  async instructions() {
    const pat = await this.json('/api/me/tokens', 'POST', { name: 'Theme gate', scopes: ['read'] });
    const client = new Client({ name: 'theme-gate', version: '1' });

    try {
      await client.connect(new StreamableHTTPClientTransport(new URL('/mcp', this.stack.base), { requestInit: { headers: { Authorization: `Bearer ${z.string().parse(pat.token)}` } } }));

      return client.getInstructions() ?? '';
    } finally { await client.close(); }
  }
  async snapshot() {
    const body = await this.json(`/api/pages/${this.page}`);
    const board = await this.json(`/api/pages/${this.board}`);
    const table = await this.json(`/api/tables/${this.table}`);
    const attachment = await this.raw(this.attachment); assert.equal(attachment.status, 200); assert.deepEqual(attachment.bytes, this.attachmentBytes);
    const exported = await this.raw(`/api/pages/${this.page}/export.md`); assert.equal(exported.status, 200);
    const svg = z.string().parse(board.svg);
    const encoded = /<!-- payload-start -->([\s\S]+?)<!-- payload-end -->/.exec(svg)?.[1]; assert.ok(encoded, 'board scene payload');
    const wrapper = z.object({ compressed: z.literal(true), encoding: z.literal('bstring'), encoded: z.string() }).parse(JSON.parse(Buffer.from(encoded, 'base64').toString('latin1')));
    const scene = z.object({ elements: z.array(object), files: object, appState: z.object({ viewBackgroundColor: z.string() }) }).parse(JSON.parse(inflateSync(Buffer.from(wrapper.encoded, 'latin1')).toString()));
    assert.ok(scene.elements.some(el => el.backgroundColor === '#fff3a3'), 'sticky note colour missing');

    return { markdown: body.markdown, board: scene, table, attachment: sha(attachment.bytes), exportMarkdown: exported.bytes.toString() };
  }
}
