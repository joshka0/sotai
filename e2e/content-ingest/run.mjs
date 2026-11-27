import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { ZodError } from 'zod';
import { Stack, ROOT } from './stack.mjs';
import { API, Prerequisite, sha } from './api.mjs';
import { BrowserGate, browserCases } from './browser.mjs';
import { importCases } from './imports.mjs';
import { conversionCases } from './conversion.mjs';
import { accessCases } from './access.mjs';
import { jobCases } from './jobs.mjs';
import { uploadCases } from './uploads.mjs';
import { limitCases } from './limits.mjs';
import { importUiCases } from './import-ui.mjs';
import { editorLifecycleCases } from './editor-lifecycle.mjs';
import { PNG, validateFixtures } from './fixtures.mjs';

const { values } = parseArgs({
  options: { only: { type: 'string' }, image: { type: 'string' }, port: { type: 'string', default: '5337' }, list: { type: 'boolean' } },
});

const started = new Date();

const source = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();

const main = execFileSync('git', ['rev-parse', 'main'], { encoding: 'utf8' }).trim();

const folder = path.join(import.meta.dirname, 'artifacts', `${started.toISOString().replace(/[:.]/g, '-')}-${process.pid}`);

const image = values.image ?? `sotai:content-ingest-gate-${source.slice(0, 12)}`;

const stack = new Stack(folder, image, Number(values.port));

const api = new API(stack, folder);

const c = {
  stack,
  api,
  folder,
  note: (value) => currentEvidence.push(value),
  save: (name, value) => {
    fs.writeFileSync(path.join(folder, name), JSON.stringify(value, null, 2));
    currentEvidence.push(name);
  },
};

c.browser = new BrowserGate(c);

const cases = [];

let currentEvidence = [];

function test(id, failureIds, name, run) {
  assert.ok(!cases.some((t) => t.id === id));
  cases.push({ id, failureIds, name, run });
}

importCases(c, test);

conversionCases(c, test);

limitCases(c, test);

accessCases(c, test);

jobCases(c, test);

uploadCases(c, test);

browserCases(c, test);

editorLifecycleCases(c, test);

importUiCases(c, test);

const selected = values.only?.split(',');

if (selected)
  assert.ok(
    selected.every((id) => cases.some((t) => t.id === id || t.failureIds.includes(id))),
    '--only contains an unknown test or failure id',
  );

const wanted = cases.filter((t) => !selected || selected.some((id) => t.id === id || t.failureIds.includes(id)));

if (values.list) {
  console.log(
    JSON.stringify(
      wanted.map(({ id, failureIds, name }) => ({ id, failureIds, name })),
      null,
      2,
    ),
  );
  process.exit(0);
}

fs.mkdirSync(folder, { recursive: true });

const sources = Object.fromEntries(
  fs
    .readdirSync(import.meta.dirname)
    .filter((f) => /\.(mjs|yaml|md)$/.test(f) && !/REPORT/.test(f))
    .map((f) => [f, sha(fs.readFileSync(path.join(import.meta.dirname, f)))]),
);

const results = [];

let cleanupDone = false;

let setupError;

let fixtureCheck;

const statuses = ['PASS', 'RED', 'PREREQUISITE-RED', 'HARNESS_ERROR'];

function receipt(final = false) {
  const totals = Object.fromEntries(statuses.map((s) => [s, results.filter((r) => r.status === s).length]));

  const value = {
    source,
    main,
    productDiffFromMain: execFileSync('git', ['diff', '--name-only', 'main', 'HEAD', '--', 'server', 'shared', 'db', 'web', 'Dockerfile'], {
      encoding: 'utf8',
    }).trim(),
    command: `npm run gate:content-ingest${process.argv.length > 2 ? ` -- ${process.argv.slice(2).join(' ')}` : ''}`,
    started: started.toISOString(),
    elapsedMs: Date.now() - started.getTime(),
    image,
    imageId: stack.imageId,
    imageSource: stack.imageSource,
    project: stack.project,
    fixtureCheck,
    sourceHashes: sources,
    selected: wanted.map((t) => t.id),
    totals,
    cleanupDone,
    commands: stack.commands,
    setupError,
    results,
  };

  fs.writeFileSync(path.join(folder, 'results.json'), JSON.stringify(value, null, 2) + '\n');

  if (final) console.log(JSON.stringify({ artifact: path.relative(ROOT, folder), totals, cleanupDone }));
}

async function setup() {
  fixtureCheck = await validateFixtures();
  await stack.open(!values.image);
  await c.browser.open();
  c.admin = await api.signup();
  c.space = await api.space(c.admin, 'Ingest gate');
  c.otherSpace = await api.space(c.admin, 'Other gate space');
  c.viewer = await api.invite(c.admin, 'viewer', c.space, 'viewer');
  c.editor = await api.invite(c.admin, 'editor', c.space, 'editor');
  c.unrelated = await api.invite(c.admin, 'unrelated');
  c.outsider = await api.invite(c.admin, 'outside-admin');
  await api.json(`/api/users/${c.outsider.id}`, c.admin, 'PATCH', { isAdmin: true });
  c.page = await api.create(c.admin, c.space, 'Gate page', '# Gate page\n\nAnchor paragraph.');
  c.restricted = await api.create(c.admin, c.space, 'Restricted', '# Restricted\nHidden body.');
  await api.json(`/api/nodes/${c.restricted.id}/restriction`, c.admin, 'PUT');
  const home = await api.json('/api/pages', c.admin, 'POST', { space: c.space, title: 'Space home sentinel', fileStem: 'index', kind: 'doc' });
  c.homeId = home.id;
  await api.json(`/api/pages/${c.homeId}`, c.admin, 'PUT', { markdown: '# Space home sentinel\nPreserve this body.' });
  const r = await api.upload(c.admin, c.space, undefined, PNG, 'fixture.png');
  assert.equal(r.status, 201, 'existing upload fixture');
  c.imageUrl = JSON.parse(r.text).url;
  assert.equal((await api.raw(c.imageUrl)).status, 200);
  c.save('setup.json', {
    firstAdminSignup: 200,
    existingUpload: 201,
    space: c.space,
    homeId: c.homeId,
    pngSha256: sha(PNG),
    archiveSelfCheck: fixtureCheck,
    memory: stack.memory(),
  });
}

try {
  await setup();

  for (const t of wanted) {
    const begin = Date.now();
    let status = 'PASS';
    let error;
    const attempts = [];
    currentEvidence = [];

    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        await t.run();
        break;
      } catch (e) {
        const timeout = e instanceof Error && /timeout|timed out|TimeoutError/i.test(e.name + e.message);
        attempts.push({ attempt, uptime: execFileSync('uptime', { encoding: 'utf8' }).trim(), timeout });

        if (timeout && attempt === 1) {
          console.log(`RETRY unchanged ${t.id}; ${attempts.at(-1).uptime}`);
          continue;
        }

        status =
          e instanceof Prerequisite
            ? 'PREREQUISITE-RED'
            : e instanceof assert.AssertionError || e instanceof ZodError
              ? 'RED'
              : timeout
                ? 'RED'
                : 'HARNESS_ERROR';
        error = stack.redact(e instanceof Error ? `${e.name}: ${e.message}` : String(e));
        break;
      }
    }

    results.push({
      id: t.id,
      failureIds: t.failureIds,
      name: t.name,
      status,
      elapsedMs: Date.now() - begin,
      attempts,
      evidence: currentEvidence,
      ...(error ? { error } : {}),
    });
    console.log(`${status} ${t.id}: ${t.name}`);
    receipt();
  }
} catch (e) {
  setupError = stack.redact(e instanceof Error ? `${e.name}: ${e.message}` : String(e));
  results.push({ id: 'SETUP', failureIds: [], status: 'HARNESS_ERROR', error: setupError });
} finally {
  try {
    await c.browser.close();
    await stack.close();
    cleanupDone = true;
  } catch (e) {
    results.push({ id: 'CLEANUP', failureIds: [], status: 'HARNESS_ERROR', error: stack.redact(String(e)) });
  }

  receipt(true);
}

process.exitCode = results.some((r) => r.status === 'HARNESS_ERROR') ? 2 : results.some((r) => r.status !== 'PASS') ? 1 : 0;
