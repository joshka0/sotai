import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import http from 'node:http';
import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { S3Client, CreateBucketCommand, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, ListObjectsV2Command } from '@aws-sdk/client-s3';
import { z } from 'zod';
import * as h from '../content-store/harness.ts';
import { DATA, ROOT } from '../content-store/stack.ts';

export const folder = path.join(ROOT, 'e2e/content-layer23');

export const artifacts = path.join(folder, 'artifacts');

fs.mkdirSync(artifacts, { recursive: true });

export const observer = path.join(artifacts, `observer-${process.pid}.jsonl`);

export const gitTrace = path.join(artifacts, `git-${process.pid}.jsonl`);

const monitor = z.object({ pid: z.number(), kind: z.string(), op: z.string().optional(), path: z.string().optional() }).passthrough();

export function observations() {
  return fs.existsSync(observer)
    ? fs
        .readFileSync(observer, 'utf8')
        .trim()
        .split('\n')
        .filter(Boolean)
        .map((s) => monitor.parse(JSON.parse(s)))
    : [];
}

export let backend: 's3' | 'local' = 's3';

const name = `sotai-layer23-${process.pid}-${randomBytes(4).toString('hex')}`;

const user = 'gate-fixture';

const secret = randomBytes(24).toString('hex');

const endpoint = 'http://127.0.0.1:5994';

const bucket = 'gate-fixture';

export const s3 = new S3Client({ endpoint, region: 'us-east-1', forcePathStyle: true, credentials: { accessKeyId: user, secretAccessKey: secret } });

let owned = false;

let failPuts = false;

const gateway = http.createServer((request, response) => {
  if (failPuts && request.method === 'PUT') {
    response.writeHead(503);
    response.end('fixture upload outage');
    request.resume();

    return;
  }

  const upstream = http.request(new URL(request.url ?? '/', endpoint), { method: request.method, headers: request.headers }, (answer) => {
    response.writeHead(answer.statusCode ?? 502, answer.headers);
    answer.pipe(response);
  });

  upstream.on('error', () => {
    response.writeHead(502);
    response.end();
  });
  request.pipe(upstream);
});

export async function open() {
  await new Promise<void>((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(5994, '127.0.0.1', () => server.close(() => resolve()));
  });
  execFileSync(
    'docker',
    [
      'run',
      '-d',
      '--name',
      name,
      '--tmpfs',
      '/data:rw,mode=1777',
      '-p',
      '127.0.0.1:5994:9000',
      '-e',
      'MINIO_ROOT_USER',
      '-e',
      'MINIO_ROOT_PASSWORD',
      'cgr.dev/chainguard/minio@sha256:0f95aa412a12351a95bb43c3b54b66440eb0aa022bb3f3458942678a489e915b',
      'server',
      '/data',
      '--address',
      ':9000',
    ],
    { env: { ...process.env, MINIO_ROOT_USER: user, MINIO_ROOT_PASSWORD: secret }, stdio: 'ignore', timeout: 120_000 },
  );
  owned = true;
  h.cleanupCallbacks.push(close);
  await new Promise<void>((resolve, reject) => {
    gateway.once('error', reject);
    gateway.listen(5995, '127.0.0.1', resolve);
  });
  const until = Date.now() + 30_000;

  while (true) {
    try {
      if ((await fetch(`${endpoint}/minio/health/ready`, { signal: AbortSignal.timeout(1000) })).ok) break;
    } catch {}

    assert.ok(Date.now() < until, 'owned MinIO did not become ready');
    await delay(200);
  }

  await s3.send(new CreateBucketCommand({ Bucket: bucket }));
  const bytes = Buffer.from('MinIO fixture control');
  await s3.send(new PutObjectCommand({ Bucket: bucket, Key: 'fixture-control', Body: bytes }));
  assert.deepEqual(await blob('fixture-control'), bytes);
  await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: 'fixture-control' }));
  h.stack.extraEnv = {
    ASSET_BACKEND: 's3',
    S3_ENDPOINT: 'http://127.0.0.1:5995',
    S3_REGION: 'us-east-1',
    S3_ACCESS_KEY: user,
    S3_SECRET_KEY: secret,
    S3_BUCKET: bucket,
    LAYER23_OBSERVER: observer,
    LAYER23_DATA: DATA,
    GIT_TRACE2_EVENT: gitTrace,
  };

  for (const key of ['ASSET_BACKEND', 'S3_ENDPOINT', 'S3_REGION', 'S3_ACCESS_KEY', 'S3_SECRET_KEY', 'S3_BUCKET']) process.env[key] = h.stack.extraEnv[key];
  h.stack.nodeImports = [path.join(folder, 'observe.mjs')];
  const root = fs.mkdtempSync(path.join(artifacts, 'monitor-control-'));
  const log = path.join(root, 'control.jsonl');
  const controlGit = path.join(root, 'git.jsonl');
  h.cleanupCallbacks.push(() => fs.rmSync(root, { recursive: true, force: true }));
  execFileSync(
    process.execPath,
    [
      '--import',
      path.join(folder, 'observe.mjs'),
      '--input-type=module',
      '-e',
      "import fs from 'node:fs'; import {execFileSync} from 'node:child_process'; fs.mkdirSync(process.env.LAYER23_DATA+'/repos'); fs.writeFileSync(process.env.LAYER23_DATA+'/repos/probe','control'); fs.readFileSync(process.env.LAYER23_DATA+'/repos/probe'); execFileSync('git',['--version']);",
    ],
    { env: { PATH: process.env.PATH, LAYER23_OBSERVER: log, LAYER23_DATA: root, GIT_TRACE2_EVENT: controlGit }, stdio: 'ignore' },
  );

  const control = fs
    .readFileSync(log, 'utf8')
    .trim()
    .split('\n')
    .map((s) => monitor.parse(JSON.parse(s)));

  assert.ok(control.some((r) => r.kind === 'disk' && r.op === 'readFileSync'));
  assert.ok(control.some((r) => r.kind === 'disk' && r.op === 'writeFileSync'));
  assert.ok(control.some((r) => r.kind === 'git'));
  fs.writeFileSync(path.join(artifacts, `monitor-control-${process.pid}.json`), JSON.stringify(control, null, 2) + '\n');
  assert.ok(
    fs
      .readFileSync(controlGit, 'utf8')
      .split('\n')
      .filter(Boolean)
      .some((line) => z.object({ event: z.string() }).parse(JSON.parse(line)).event === 'start'),
    'Git trace control did not record the probe process',
  );
  fs.copyFileSync(controlGit, path.join(artifacts, `git-control-${process.pid}.jsonl`));
}

export async function switchBackend(next: 's3' | 'local') {
  await h.stack.stop();
  backend = next;
  h.stack.extraEnv.ASSET_BACKEND = next;
  await h.stack.start();
}

export async function blob(key: string): Promise<Buffer | undefined> {
  if (backend === 'local') {
    const file = path.join(DATA, 'assets', key.slice(0, 2), key);

    return fs.existsSync(file) ? fs.readFileSync(file) : undefined;
  }

  try {
    const r = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));

    return r.Body ? Buffer.from(await r.Body.transformToByteArray()) : undefined;
  } catch (e) {
    if (e instanceof Error && e.name === 'NoSuchKey') return undefined;
    throw e;
  }
}

export async function inventory() {
  const found: string[] = [];
  let token: string | undefined;

  do {
    const r = await s3.send(new ListObjectsV2Command({ Bucket: bucket, ContinuationToken: token }));

    for (const o of r.Contents ?? []) {
      assert.ok(o.Key);
      found.push(o.Key);
    }

    token = r.NextContinuationToken;
  } while (token);

  return found.sort();
}

export async function denyPuts(denied: boolean) {
  failPuts = denied;
}

export async function close() {
  if (!owned) return;
  await h.stack.stop();
  gateway.closeAllConnections();

  if (gateway.listening) await new Promise<void>((resolve) => gateway.close(() => resolve()));
  execFileSync('docker', ['rm', '-f', name], { stdio: 'ignore', timeout: 30_000 });
  owned = false;
  s3.destroy();
}

export function receipt() {
  return {
    minio: name,
    endpoint,
    bucket,
    backend,
    observer: path.basename(observer),
    gitTrace: path.basename(gitTrace),
    serverPids: h.stack.serverPids,
    compose: h.stack.project,
  };
}
