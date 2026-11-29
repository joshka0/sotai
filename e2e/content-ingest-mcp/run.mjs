import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { Stack, ROOT } from './stack.mjs';
import { setup } from './fixtures.mjs';
import { Database, ident } from './observe.mjs';
import { TOOLS, Prerequisite, Observation, save, sha } from './protocol.mjs';
import { probes } from './probes.mjs';
import { accessCases } from './cases-access.mjs';
import { chunkCases } from './cases-chunks.mjs';
import { commitCases } from './cases-commit.mjs';
import { lifecycleCases } from './cases-lifecycle.mjs';

const { values } = parseArgs({
  options: {
    only: { type: 'string' },
    backend: { type: 'string', default: 'both' },
    image: { type: 'string' },
    build: { type: 'boolean' },
    source: { type: 'string' },
    port: { type: 'string', default: '5486' },
    out: { type: 'string' },
    list: { type: 'boolean' },
  },
});

const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();

const baseline = git('rev-parse', values.source ?? 'HEAD');

const designCommit = git('rev-parse', 'HEAD');

const ids = Array.from({ length: 64 }, (_, i) => `MT${String(i + 1).padStart(2, '0')}`);

const selected = values.only ? values.only.split(',') : ids;

for (const id of selected) assert.ok(ids.includes(id), `unknown --only id ${id}`);

assert.ok(['local', 's3', 'both'].includes(values.backend), '--backend must be local, s3, or both');

if (values.list) {
  console.log(ids.join('\n'));
  process.exit(0);
}

const stamp = new Date().toISOString().replaceAll(':', '-');

const folder = path.resolve(values.out ?? path.join(import.meta.dirname, 'artifacts', stamp));

fs.mkdirSync(folder, { recursive: true });

const image = values.image ?? `ingest-mcp-gate:${baseline.slice(0, 7)}`;

const results = [];

const stacks = [];

const begun = new Date().toISOString();

let cleanupDone = false;

const reasons = {};

function reason(error) {
  const text = String(error.message ?? error).slice(0, 1000);
  let found = Object.keys(reasons).find((k) => reasons[k] === text);

  if (!found) {
    found = `R${Object.keys(reasons).length + 1}`;
    reasons[found] = text;
  }

  return found;
}

function report() {
  const totals = Object.fromEntries(['PASS', 'RED', 'PREREQUISITE-RED', 'HARNESS_ERROR'].map((s) => [s, results.filter((r) => r.status === s).length]));
  save(folder, 'results.json', {
    source: baseline,
    design: designCommit,
    command: `npm run gate:content-ingest-mcp -- ${process.argv.slice(2).join(' ')}`,
    started: begun,
    cleanupDone,
    totals,
    reasons,
    results,
  });

  const gateHashes = Object.fromEntries(
    fs
      .readdirSync(import.meta.dirname)
      .filter((n) => n.endsWith('.mjs') || n === 'compose.yaml')
      .map((n) => [n, sha(fs.readFileSync(path.join(import.meta.dirname, n)))]),
  );

  save(folder, 'environment.json', {
    source: baseline,
    gateHashes,
    node: process.version,
    uptime: execFileSync('uptime', { encoding: 'utf8' }).trim(),
    stacks: stacks.map((s) => ({
      backend: s.backend,
      project: s.project,
      image: s.image,
      imageId: s.imageId,
      imageSource: s.imageSource,
      commands: s.commands,
    })),
  });
}

async function record(id, backend, body) {
  const start = Date.now();
  let status = 'PASS';
  let why;

  try {
    await body();
  } catch (e) {
    status = e instanceof Prerequisite ? 'PREREQUISITE-RED' : e instanceof assert.AssertionError ? 'RED' : 'HARNESS_ERROR';
    why = reason(e);
  }

  results.push({ id, backend, status, ...(why ? { reason: why } : {}), ms: Date.now() - start });
  console.log(`${backend} ${id} ${status}${why ? ` ${why}` : ''}`);
  report();
}

function schemas(tools) {
  for (const name of TOOLS) {
    const tool = tools.find((t) => t.name === name);
    assert.ok(tool, `${name} is absent from tools/list`);
    assert.equal(tool.inputSchema?.type, 'object');
    assert.equal(tool.inputSchema?.additionalProperties, false, 'strict input controls');
    assert.equal(tool.outputSchema?.type, 'object');

    const wanted =
      name === TOOLS[0]
        ? ['space', 'pageId', 'filename', 'size', 'sha256', 'retryKey']
        : name === TOOLS[1]
          ? ['uploadId', 'offset', 'dataBase64']
          : ['uploadId'];

    assert.deepEqual([...tool.inputSchema.required].sort(), wanted.sort());
    assert.deepEqual(Object.keys(tool.inputSchema.properties).sort(), wanted.sort());
    const a = tool.annotations;
    assert.ok(a);
    assert.equal(a.readOnlyHint, name === TOOLS[2]);
    assert.equal(a.destructiveHint, name === TOOLS[4]);
    assert.equal(a.idempotentHint, true);
    assert.equal(a.openWorldHint, false);
  }

  assert.ok(!tools.some((t) => t.name === 'upload_asset'), 'superseded small-file tool must be absent');
}

try {
  assert.equal(
    git('diff', baseline, '--name-only', '--', 'server', 'shared', 'db', 'web', 'Dockerfile', 'package-lock.json'),
    '',
    'baseline must match current product inputs',
  );

  for (const backend of values.backend === 'both' ? ['local', 's3'] : [values.backend]) {
    const dir = path.join(folder, backend);
    fs.mkdirSync(dir, { recursive: true });
    const stack = new Stack(dir, image, backend, Number(values.port) + (backend === 's3' ? 2 : 0));
    stack.source = baseline;
    stacks.push(stack);
    let c;

    try {
      await stack.open(Boolean(values.build || !values.image) && stacks.length === 1);

      if (backend === 's3')
        stack.appNode(
          `const {S3Client,CreateBucketCommand,PutObjectCommand,GetObjectCommand}=await import('@aws-sdk/client-s3');const c=new S3Client({endpoint:process.env.S3_ENDPOINT,region:'us-east-1',forcePathStyle:true,credentials:{accessKeyId:process.env.S3_ACCESS_KEY,secretAccessKey:process.env.S3_SECRET_KEY}});await c.send(new CreateBucketCommand({Bucket:'ingest-mcp'}));await c.send(new PutObjectCommand({Bucket:'ingest-mcp',Key:'fixture-store-control',Body:'invented store fixture'}));const r=await c.send(new GetObjectCommand({Bucket:'ingest-mcp',Key:'fixture-store-control'}));if(await r.Body.transformToString()!=='invented store fixture')process.exit(2);console.log('s3 write/read control passed');c.destroy();`,
        );
      c = await setup(stack, dir);
      c.db = new Database(stack);
      Object.assign(c, { baseline, designCommit, root: ROOT, evidence: [] });
      Object.assign(c, probes(c));
      save(dir, 'positive-controls.json', { PAT: true, OAuth: true, replicaHealth: true, backend, imageId: stack.imageId, tools: c.names });
      await record('CONTRACT', backend, () => schemas(c.tools));
      const missing = TOOLS.filter((n) => !c.names.includes(n));
      let staging;

      if (!missing.length) {
        try {
          await c.db.discover();
        } catch (e) {
          if (e instanceof Observation) staging = e;
          else throw e;
        }
      }

      const cases = { ...accessCases(c), ...chunkCases(c), ...commitCases(c), ...lifecycleCases(c) };
      assert.deepEqual(Object.keys(cases).sort(), ids);

      for (const id of selected) {
        c.evidence = [];
        await record(id, backend, async () => {
          if (missing.length) throw new Prerequisite(`missing transfer tools: ${missing.join(', ')}`);

          if (
            staging &&
            ![
              'MT01',
              'MT02',
              'MT04',
              'MT05',
              'MT06',
              'MT07',
              'MT08',
              'MT09',
              'MT10',
              'MT12',
              'MT13',
              'MT14',
              'MT19',
              'MT57',
              'MT60',
              'MT61',
              'MT62',
              'MT63',
              'MT64',
            ].includes(id)
          )
            throw staging;

          if (!staging) await c.clearActive();
          await cases[id]();
        });

        if (c.evidence.length) save(dir, `${id}-receipts.json`, c.evidence);
      }
    } catch (e) {
      await record('SETUP', backend, async () => {
        throw e;
      });
    } finally {
      if (c) save(dir, 'http.json', c.api.receipts);

      try {
        await stack.close();
      } catch (e) {
        await record('CLEANUP', backend, async () => {
          throw e;
        });
      }
    }
  }

  cleanupDone = stacks.every((s) => !s.started);
} catch (e) {
  await record('PREFLIGHT', 'all', async () => {
    throw e;
  });
} finally {
  if (!values.image && stacks.length && stacks.every((s) => !s.started)) {
    try {
      await stacks[0].command('remove-owned-image', ['image', 'rm', image]);
    } catch (e) {
      await record('IMAGE-CLEANUP', 'all', async () => {
        throw e;
      });
      cleanupDone = false;
    }
  }

  report();
}

console.log(`results: ${path.join(folder, 'results.json')}`);

process.exitCode = results.some((r) => r.status !== 'PASS') ? 1 : 0;
