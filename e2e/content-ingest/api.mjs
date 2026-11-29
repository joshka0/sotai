import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { setTimeout as delay } from 'node:timers/promises';

export class Prerequisite extends Error {}

export const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');

const object = z.record(z.string(), z.unknown());

const pageSchema = z.object({ id: z.string(), path: z.string(), title: z.string() }).passthrough();

export const reportSchema = z
  .object({
    imported: z.array(z.object({ id: z.string(), title: z.string(), url: z.string() }).strict()),
    skipped: z.array(z.object({ title: z.string(), reason: z.string(), reasonCode: z.string() }).strict()),
    failed: z.array(z.object({ title: z.string(), reason: z.string(), reasonCode: z.string() }).strict()),
    counts: z
      .object({ imported: z.number().int(), skipped: z.number().int(), failed: z.number().int(), attachments: z.number().int(), bytes: z.number().int() })
      .strict(),
  })
  .strict();

export const jobSchema = z
  .object({
    id: z.string(),
    status: z.enum(['queued', 'running', 'done', 'error']),
    sourceKind: z.enum(['markdown', 'confluence']),
    report: reportSchema,
    error: z.string().nullable(),
    reasonCode: z.string().nullable().optional(),
    warnings: z.array(z.string()),
    targetSpace: z.string().nullable(),
  })
  .passthrough();

export class API {
  constructor(stack, folder) {
    this.stack = stack;
    this.folder = folder;
    this.cookies = new Set();
  }
  async raw(route, { actor = '', method = 'GET', body, headers = {}, timeout = 30_000 } = {}) {
    const response = await fetch(`${this.stack.base}${route}`, {
      method,
      body,
      redirect: 'manual',
      headers: { Origin: this.stack.base, ...(actor ? { Cookie: actor } : {}), ...headers },
      signal: AbortSignal.timeout(timeout),
    });

    const bytes = Buffer.from(await response.arrayBuffer());
    const text = bytes.toString();
    fs.appendFileSync(
      path.join(this.folder, 'http.jsonl'),
      JSON.stringify({ route: route.replace(/invite\/.+?\//, 'invite/[redacted]/'), method, status: response.status, size: bytes.length, sha256: sha(bytes) }) +
        '\n',
    );

    return { status: response.status, text, bytes, headers: response.headers };
  }
  async json(route, actor, method = 'GET', body) {
    const r = await this.raw(route, {
      actor,
      method,
      ...(body === undefined ? {} : { body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } }),
    });

    assert.ok(r.status >= 200 && r.status < 300, `${method} ${route}: ${r.status}: ${r.text.slice(0, 200)}`);

    return object.parse(JSON.parse(r.text));
  }
  cookie(headers) {
    const value = headers
      .getSetCookie()
      .map((v) => v.split(';')[0])
      .join('; ');

    assert.ok(value);
    this.cookies.add(value);

    return value;
  }
  async signup() {
    const r = await this.raw('/api/auth/sign-up/email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@example.com', name: 'Gate Admin', password: 'Local-fixture-password-5837!' }),
    });

    assert.equal(r.status, 200, 'first-admin fixture sign-up');

    return this.cookie(r.headers);
  }
  async invite(admin, name, space, role) {
    const email = `${name}@example.com`;
    const invite = await this.json('/api/invites', admin, 'POST', { email, grants: space ? [{ node: space, role }] : [] });
    const token = new URL(z.string().parse(invite.url)).pathname.split('/').pop();

    const r = await this.raw(`/api/invite/${token}/accept`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, name, username: name.replace(/[^a-z0-9]/g, ''), password: 'Local-fixture-password-5837!' }),
    });

    assert.equal(r.status, 201, 'invite acceptance fixture');
    const cookie = this.cookie(r.headers);
    const state = await this.json('/api/auth/state', cookie);

    return { cookie, id: z.string().parse(object.parse(state.user).id) };
  }
  async space(actor, name) {
    return z.string().parse((await this.json('/api/spaces', actor, 'POST', { name })).slug);
  }
  async create(actor, space, title, content, parentPath = '') {
    const p = pageSchema.parse(await this.json('/api/pages', actor, 'POST', { space, title, parentPath, kind: 'doc' }));

    if (content) await this.json(`/api/pages/${p.id}`, actor, 'PUT', { markdown: content });

    return p;
  }
  async page(actor, id) {
    const p = pageSchema.extend({ markdown: z.string() }).parse(await this.json(`/api/pages/${id}`, actor));

    return { ...p, content: p.markdown };
  }
  async textEventually(actor, id, predicate) {
    const until = Date.now() + 10_000;

    while (Date.now() < until) {
      const p = await this.page(actor, id);

      if (predicate(p.content)) return p;
      await delay(100);
    }

    assert.fail(`text acknowledgement timeout for ${id}`);
  }
  async upload(actor, space, pageId, bytes, name = 'fixture.bin', extra = []) {
    const form = new FormData();

    if (pageId !== undefined) form.append('pageId', pageId);

    for (const [key, value] of extra) form.append(key, value);
    form.append('file', new Blob([bytes]), name);

    return this.raw(`/api/spaces/${space}/assets`, { actor, method: 'POST', body: form });
  }
  async start(
    actor,
    space,
    files,
    { kind = 'folder', archive, name = 'Notebook', targetPath = '', retryKey = randomUUID(), manifestPatch = {}, extra = [] } = {},
  ) {
    const form = new FormData();

    const manifest = {
      kind,
      name,
      targetSpace: space,
      targetPath,
      retryKey,
      ...(kind === 'folder' ? { files: files.map((f, i) => ({ path: f.path, size: f.bytes.length, field: `file${i}` })) } : {}),
      ...manifestPatch,
    };

    form.append('manifest', JSON.stringify(manifest));

    if (kind === 'zip') form.append('archive', new Blob([archive]), `${name}.zip`);
    else for (const [i, f] of files.entries()) form.append(`file${i}`, new Blob([f.bytes]), `input-${i}`);

    for (const [key, value] of extra) form.append(key, value);

    return this.raw('/api/import/markdown', { actor, method: 'POST', body: form });
  }
  async wait(actor, id) {
    for (const attempt of [1, 2]) {
      const until = Date.now() + 310_000;

      while (Date.now() < until) {
        const j = jobSchema.parse(await this.json(`/api/import/jobs/${id}`, actor));

        if (['done', 'error'].includes(j.status)) return j;
        await delay(100);
      }

      fs.appendFileSync(
        path.join(this.folder, 'timeouts.jsonl'),
        JSON.stringify({ id, attempt, uptime: execFileSync('uptime', { encoding: 'utf8' }).trim() }) + '\n',
      );
    }

    assert.fail(`job ${id} did not terminate after two unchanged polls`);
  }
  async import(actor, space, files, options = {}) {
    const r = await this.start(actor, space, files, options);
    assert.equal(r.status, 201, `Markdown start returned ${r.status}: ${r.text.slice(0, 200)}`);

    return this.wait(actor, z.string().parse(object.parse(JSON.parse(r.text)).id));
  }
  async imported(actor, job) {
    return Promise.all(job.report.imported.map(async (item) => ({ ...item, ...(await this.page(actor, item.id)) })));
  }
}
