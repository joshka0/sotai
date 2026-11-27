import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

export const TOOLS = [
  'sotai_begin_asset_upload',
  'sotai_write_asset_upload_chunk',
  'sotai_get_asset_upload',
  'sotai_complete_asset_upload',
  'sotai_cancel_asset_upload',
];

export const CHUNK = 524288;

export const MAX = 52428800;

export const sha = (b) => createHash('sha256').update(b).digest('hex');

export const key = () => randomBytes(24).toString('hex');

export class Prerequisite extends Error {}

export class Observation extends Prerequisite {}

export const save = (folder, file, value) => fs.writeFileSync(path.join(folder, file), JSON.stringify(value, null, 2) + '\n');

export const object = (v) => {
  assert.ok(v && typeof v === 'object' && !Array.isArray(v), 'expected an object');

  return v;
};

export const success = (r, label = 'HTTP setup') => {
  assert.ok(r.status >= 200 && r.status < 300, `${label}: HTTP ${r.status}`);

  return object(r.body);
};

export function rpcBody(text) {
  try {
    return JSON.parse(text);
  } catch {}

  const events = text
    .split(/\r?\n/)
    .filter((s) => s.startsWith('data:'))
    .map((s) => {
      try {
        return JSON.parse(s.slice(5));
      } catch {
        return null;
      }
    })
    .filter(Boolean);

  assert.equal(events.length, 1, 'expected exactly one JSON-RPC response');

  return events[0];
}

export function result(r) {
  assert.equal(r.status, 200, 'MCP success HTTP status');
  assert.ok(!r.body.error, `JSON-RPC error ${r.body.error?.code}`);
  const out = object(r.body.result);
  assert.notEqual(out.isError, true, 'MCP tool returned isError');
  const structured = object(out.structuredContent);
  const text = out.content?.find((c) => c.type === 'text')?.text;
  assert.deepEqual(JSON.parse(text), structured, 'text/structuredContent disagree');

  return structured;
}

export function denied(r, code) {
  assert.equal(r.status, 200, 'expected tool-level refusal');
  assert.ok(!r.body.error, 'unknown-tool/protocol error cannot prove a tool refusal');
  const out = object(r.body.result);
  assert.equal(out.isError, true, 'expected isError');
  assert.equal(out.structuredContent, undefined, 'shared error convention has no structured content');
  const reason = out.content?.find((c) => c.type === 'text')?.text ?? '';
  assert.ok(reason.length > 0 && reason.length < 512, 'safe bounded error');

  if (code) assert.match(reason, new RegExp(`\\b${code}\\b`));
  assert.doesNotMatch(reason, /(?:bytea|postgresql:|s3:\/\/|\/app\/data|sotai_(?:pat|oat)_|stack trace)/i);

  return reason;
}

export function status(v) {
  object(v);
  assert.match(v.uploadId, /^[\x21-\x7e]{22,128}$/);
  assert.ok(['receiving', 'ready', 'complete', 'cancelled', 'expired', 'failed'].includes(v.state));

  if (['receiving', 'ready'].includes(v.state)) {
    assert.equal(v.chunkSize, CHUNK);
    assert.ok(Number.isSafeInteger(v.size) && v.size >= 0 && v.size <= MAX);
    assert.ok(Number.isSafeInteger(v.nextOffset) && v.nextOffset >= 0 && v.nextOffset <= v.size);
    assert.equal(v.state === 'ready', v.nextOffset === v.size);
    assert.equal(v.asset, undefined);

    for (const name of ['expiresAt', 'absoluteExpiresAt']) assert.match(v[name], /^\d{4}-\d\d-\d\dT.*Z$/);
    assert.ok(Date.parse(v.expiresAt) <= Date.parse(v.absoluteExpiresAt));
  } else {
    assert.ok(Number.isFinite(Date.parse(v.receiptExpiresAt)));

    if (v.state === 'complete') object(v.asset);
    else {
      assert.match(v.reason, /^[a-z][a-z0-9_]{0,127}$/);
      assert.equal(v.asset, undefined);
    }
  }

  return v;
}

export class API {
  sequence = 0;
  secrets = new Set();
  receipts = [];
  onlyMcp = false;
  constructor(stack, folder, base = stack.base) {
    this.stack = stack;
    this.folder = folder;
    this.base = base;
    this.receiptFd = fs.openSync(path.join(folder, 'http.jsonl'), 'a');
  }
  secret(v) {
    this.secrets.add(v);

    return v;
  }
  async http(route, method = 'GET', body, auth = {}, extra = {}) {
    const url = new URL(route, this.base);
    assert.equal(url.origin, this.base, 'fixture cannot contact external hosts');

    if (this.onlyMcp) assert.equal(url.pathname, '/mcp', 'MCP-only client attempted another HTTP route');
    const headers = { Origin: this.stack.base, Accept: 'application/json, text/event-stream', ...extra };

    if (auth.cookie) headers.Cookie = auth.cookie;

    if (auth.token) headers.Authorization = `Bearer ${auth.token}`;

    if (body !== undefined) headers['Content-Type'] = body instanceof URLSearchParams ? 'application/x-www-form-urlencoded' : 'application/json';
    const wireBody = body === undefined ? undefined : body instanceof URLSearchParams ? body.toString() : JSON.stringify(body);
    let response;
    let bytes;

    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        response = await fetch(url, { method, headers, body: wireBody, redirect: 'manual', signal: AbortSignal.timeout(45000) });
        bytes = Buffer.from(await response.arrayBuffer());
        break;
      } catch (e) {
        if (!['TimeoutError', 'AbortError'].includes(e.name)) throw e;
        this.receipts.push({ route: url.pathname, timeoutAttempt: attempt, uptime: execFileSync('uptime', { encoding: 'utf8' }).trim() });

        if (attempt === 2) assert.fail('HTTP timed out on two unchanged attempts; uptime saved');
      }
    }

    const text = bytes.toString();
    let parsed = null;

    if (url.pathname === '/mcp' && response.status === 200) parsed = rpcBody(text);
    else {
      try {
        parsed = JSON.parse(text);
      } catch {}
    }

    const receipt = {
      route: url.pathname.replace(/\/invite\/[^/]+/, '/invite/[redacted]'),
      method,
      status: response.status,
      bytes: bytes.length,
      sha256: sha(bytes),
    };

    this.receipts.push(receipt);
    fs.appendFileSync(this.receiptFd, JSON.stringify(receipt) + '\n');

    return { status: response.status, body: parsed, text, bytes, headers: response.headers };
  }
  async rpc(token, method, params, auth = {}, extra = {}, id) {
    return this.http('/mcp', 'POST', { jsonrpc: '2.0', id: id ?? ++this.sequence, method, ...(params ? { params } : {}) }, { token, ...auth }, extra);
  }
  async call(token, name, args, extra = {}, id) {
    return this.rpc(token, 'tools/call', { name, arguments: args }, {}, extra, id);
  }
  async tools(token) {
    return success(await this.rpc(token, 'tools/list'), 'tools/list').result.tools;
  }
  async begin(token, target, bytes, patch = {}) {
    const manifest = { space: target.slug, pageId: target.page, filename: 'specimen.bin', size: bytes.length, sha256: sha(bytes), retryKey: key(), ...patch };
    const out = status(result(await this.call(token, TOOLS[0], manifest)));

    return { manifest, ...out };
  }
  async get(token, id) {
    return status(result(await this.call(token, TOOLS[2], { uploadId: id })));
  }
  async chunk(token, id, offset, bytes) {
    return this.call(token, TOOLS[1], { uploadId: id, offset, dataBase64: bytes.toString('base64') });
  }
  async ready(token, target, bytes, patch = {}) {
    const session = await this.begin(token, target, bytes, patch);

    for (let offset = session.nextOffset; offset < bytes.length; offset += CHUNK) {
      const next = status(result(await this.chunk(token, session.uploadId, offset, bytes.subarray(offset, offset + CHUNK))));
      assert.equal(next.nextOffset, Math.min(offset + CHUNK, bytes.length));
    }

    return session;
  }
  async cancel(token, id) {
    return status(result(await this.call(token, TOOLS[4], { uploadId: id })));
  }
  async complete(token, id) {
    const s = status(result(await this.call(token, TOOLS[3], { uploadId: id })));
    assert.equal(s.state, 'complete');

    return s;
  }
  async upload(token, target, bytes, patch = {}) {
    const s = await this.ready(token, target, bytes, patch);

    return this.complete(token, s.uploadId);
  }
  async readback(asset, bytes, auth) {
    assert.ok(auth?.cookie || auth?.token, 'readback requires an authorized reader');
    assert.equal(asset.sha256, sha(bytes));
    assert.equal(asset.size, bytes.length);
    assert.ok(['image', 'link'].includes(asset.insertion));
    assert.ok(asset.filename.length > 0 && Buffer.byteLength(asset.filename) <= 255);
    assert.doesNotMatch(asset.filename, /[\/\\\x00-\x1f]/);
    assert.match(asset.url, /^\/(?:a|files)\//);
    assert.doesNotMatch(JSON.stringify(asset), /s3:\/\/|amazonaws|\/app\/data|secret|Bearer /i);
    const r = await this.http(asset.url, 'GET', undefined, auth);
    assert.equal(r.status, 200);
    assert.equal(r.bytes.length, bytes.length);
    assert.equal(sha(r.bytes), sha(bytes));
    assert.deepEqual(r.bytes, bytes);
    assert.match(r.headers.get('x-content-type-options') ?? '', /nosniff/i);
    assert.equal(r.headers.get('content-type')?.split(';')[0], asset.contentType);
  }
}
