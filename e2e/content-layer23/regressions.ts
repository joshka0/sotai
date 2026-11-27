import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import * as h from '../content-store/harness.ts';
import { ROOT, Stack } from '../content-store/stack.ts';
import { cases as inherited } from '../content-store/cases.ts';
import { command } from '../content-store/regressions.ts';
import { judgeSuite } from '../content-store/suite-result.ts';
import { artifacts } from './runtime.ts';
import { test } from './cases.ts';

for (const c of inherited.filter(c => c.id === 'R1')) test('R1', c.name, c.run);

test('R2', 'the full suite has zero assertion or runtime failures', async () => {
  await h.closeClients(); await h.stack.close();
  const services = new Stack(path.join(artifacts, `suite-server-${process.pid}.txt`), { server: 5094, postgres: 5694, redis: 6594 });
  const cleanup = () => services.close(); h.cleanupCallbacks.push(cleanup);

  try {
    await services.open(); await services.stop();
    const output = path.join(artifacts, `suite-${process.pid}.json`); const runtime = path.join(ROOT, 'e2e/content-store/artifacts', `layer23-suite-runtime-${process.pid}.json`);
    const code = await command('layer23-suite', process.execPath, ['node_modules/vitest/vitest.mjs', 'run', '--maxWorkers', '2', '--reporter=default', '--reporter=json', '--reporter=./e2e/content-store/suite-reporter.ts', `--outputFile=${output}`], { DATABASE_URL: services.databaseUrl(), REDIS_URL: `redis://127.0.0.1:${services.ports.redis}`, CONTENT_SUITE_RECEIPT: runtime });

    if (!fs.existsSync(output) || !fs.existsSync(runtime)) throw new Error('Vitest did not write both suite receipts; inspect the command log for a harness failure');
    h.note(`Suite JSON=${path.relative(ROOT, output)}; runtime receipt=${path.relative(ROOT, runtime)}`);
    const result = judgeSuite(JSON.parse(fs.readFileSync(output, 'utf8')), JSON.parse(fs.readFileSync(runtime, 'utf8')), typeof code === 'number' ? code : null, 'none'); h.note(`Strict suite: ${JSON.stringify(result)}`);
  } finally { await cleanup(); h.cleanupCallbacks.splice(h.cleanupCallbacks.indexOf(cleanup), 1); }
});

test('R3', 'product test changes require the independent reviewer', async () => {
  const files = execFileSync('git', ['diff', '--name-status', '694e657', '--', 'server', 'db', 'shared', 'web', 'e2e', 'package.json', 'package-lock.json', 'vitest.config.ts', 'vitest.gate.config.ts', 'playwright.config.ts', ':(exclude)e2e/content-store/**', ':(exclude)e2e/content-layer23/**', ':(exclude)e2e/**/artifacts/**'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).split('\n').filter(Boolean);
  h.note(`Source, configuration and fixture diff from frozen product baseline 694e657: ${JSON.stringify(files)}`);
  // Stream the patch to its artifact: the full diff exceeds Node's default output buffer (ENOBUFS).
  const patch = fs.openSync(path.join(artifacts, `test-diff-${process.pid}.patch`), 'w');

  try {
    execFileSync('git', ['diff', '694e657', '--', 'server', 'db', 'shared', 'web', 'e2e', 'package.json', 'package-lock.json', 'vitest.config.ts', 'vitest.gate.config.ts', 'playwright.config.ts', ':(exclude)e2e/content-store/**', ':(exclude)e2e/content-layer23/**'], { cwd: ROOT, stdio: ['ignore', patch, 'inherit'] });
  } finally {
    fs.closeSync(patch);
  }

  if (files.length) throw new h.Parked('R3 is an independent assertion-strength review, not a grep verdict. The test diff is retained. The reviewer must approve each change against the removed-module exceptions.');
});

test('R4', 'all model checks pass and the implementer binds retained rules', async () => { assert.equal(await command('layer23-model', 'bash', ['tla/page-write-order/check.sh']), 0, 'model or code binding check failed; pending bindings stay RED'); });
