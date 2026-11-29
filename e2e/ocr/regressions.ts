import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { z } from 'zod';
import { Stack, ROOT, BOOTSTRAP_EMAIL, redact } from './stack.ts';
import { API, note, Prerequisite } from './api.ts';
import { command } from './command.ts';
import { judgeSuite } from '../content-store/suite-result.ts';
import type { Case } from './cases.ts';

export const regressionCleanup = new Set<() => Promise<void>>();

export const BASELINE = 'b52f7cfbcaa2a2e63a73ace9ef07dcc4dcc31ebd';

export function regressionCases(folder: string): Case[] {
  const cases: Case[] = [];
  const test = (id: string, name: string, run: () => Promise<void>) => cases.push({ id, name, run });

  async function withServices(run: (stack: Stack, api: API) => Promise<void>) {
    const stack = new Stack(path.join(folder, `regression-server-${Date.now()}.txt`));
    const api = new API(stack, path.join(folder, 'regression-trace.jsonl'));

    const close = async () => {
      await api.close();
      await stack.close();
    };

    regressionCleanup.add(close);

    try {
      await stack.open();
      await stack.stop();
      await run(stack, api);
    } finally {
      await close();
      regressionCleanup.delete(close);
    }
  }

  const cmd = (name: string, file: string, args: string[], env: NodeJS.ProcessEnv = {}) => command(folder, name, file, args, env);

  for (const gate of ['content-layer23', 'authz', 'authz-http', 'authz-sockets', 'offline-ids', 'auth', 'pele-export'])
    test('R1', `${gate} existing gate`, async () => {
      if (gate === 'content-layer23') {
        assert.equal(await cmd(gate, process.execPath, ['--import', 'tsx', 'e2e/content-layer23/run.ts']), 0, `${gate} failed`);

        return;
      }

      if (gate === 'pele-export') {
        await suite('R1-pele', ['--config', 'vitest.gate.config.ts', 'server/export/peleExport.gate.ts']);

        return;
      }

      // These runners own their Postgres and data/. Supply only the S3 service to their servers.
      await withServices(async (stack, api) => {
        await api.assets();
        stack.releaseData();
        const args = ['--import', 'tsx', `e2e/${gate}/${['authz', 'authz-http'].includes(gate) ? 'gate' : 'run'}.ts`];
        assert.equal(await cmd(gate, process.execPath, args, { ...stack.assetEnv(), OCR_FORWARD_ASSETS: '1' }), 0, `${gate} failed`);
      });
    });

  async function suite(name: string, selection: string[] = []) {
    await withServices(async (stack, api) => {
      await api.assets();
      // The shared reporter accepts only paths under the content gate's artifacts; copy the receipt here afterwards.
      const json = path.join(folder, `${name}.json`);
      const runtime = path.join(folder, `${name}-runtime.json`);
      const reporterReceipt = path.join(ROOT, 'e2e', 'content-store', 'artifacts', `ocr-${name}-${process.pid}-runtime.json`);
      fs.mkdirSync(path.dirname(reporterReceipt), { recursive: true });

      const code = await cmd(
        name,
        'npm',
        [
          'test',
          '--',
          ...selection,
          '--maxWorkers',
          '2',
          '--reporter=default',
          '--reporter=json',
          '--reporter=./e2e/content-store/suite-reporter.ts',
          `--outputFile=${json}`,
        ],
        {
          ...stack.assetEnv(),
          DATABASE_URL: stack.databaseUrl(),
          REDIS_URL: `redis://127.0.0.1:${stack.ports.redis}`,
          CONTENT_SUITE_RECEIPT: reporterReceipt,
        },
      );

      if (fs.existsSync(reporterReceipt)) fs.renameSync(reporterReceipt, runtime);
      assert.ok(fs.existsSync(json) && fs.existsSync(runtime), 'suite must write assertion and runtime receipts');
      note(
        `Strict suite: ${JSON.stringify(judgeSuite(JSON.parse(fs.readFileSync(json, 'utf8')), JSON.parse(fs.readFileSync(runtime, 'utf8')), code, 'none'))}`,
      );
    });
  }

  test('R2', 'Full Vitest suite has zero failures and no unhandled errors', async () => {
    await suite('R2-suite');
  });
  test('R3', 'No existing tests are deleted, skipped, loosened or given longer timeouts', async () => {
    const files = execFileSync('git', ['diff', '--name-status', BASELINE, '--', '.', ':(exclude)e2e/ocr/**'], {
      cwd: ROOT,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    });

    const patch = execFileSync('git', ['diff', BASELINE, '--', '.', ':(exclude)e2e/ocr/**'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    fs.writeFileSync(path.join(folder, 'R3-changes.patch'), patch);
    note(`Diff from ${BASELINE}: ${files.trim() || '(none)'}`);
    const manifest = z.object({ scripts: z.record(z.string(), z.string()) });
    const before = manifest.parse(JSON.parse(execFileSync('git', ['show', `${BASELINE}:package.json`], { encoding: 'utf8' })));
    const after = manifest.parse(JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')));
    const scriptChanges = Object.keys(before.scripts).filter((key) => before.scripts[key] !== after.scripts[key]);

    if (scriptChanges.length) throw new Prerequisite(`R3 needs independent review of changed scripts: ${scriptChanges.join(', ')}`);
    const changed = files.split('\n').filter((line) => /(?:\.test\.|\.spec\.|\.gate\.|e2e\/|vitest|playwright|test.?setup|test.?config)/i.test(line));
    assert.ok(!changed.some((line) => /^D\s/.test(line)), 'a retained test was deleted');

    if (changed.length) throw new Prerequisite('R3 needs independent assertion-strength review of R3-changes.patch; source grep cannot approve changed tests');
  });
  test('R4', 'Page write-order TLA+ verification passes', async () => {
    assert.equal(await cmd('R4-model', 'bash', ['tla/page-write-order/check.sh']), 0, 'write-order model failed');
  });
  test('R5', 'Docker image builds and deploy smoke passes on a fresh private stack', async () => {
    const image = `sotai:ocr-gate-${process.pid}`;
    const container = `sotai-ocr-smoke-${process.pid}`;
    let built = false;
    let owned = false;

    const closeImage = async () => {
      if (owned) {
        const exists = execFileSync('docker', ['ps', '-aq', '--filter', `name=^/${container}$`], { encoding: 'utf8' }).trim();

        if (exists) {
          const logs = execFileSync('docker', ['logs', container], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30_000 });
          fs.writeFileSync(path.join(folder, 'R5-container-log.txt'), redact(logs));
          execFileSync('docker', ['rm', '-f', container], { stdio: 'ignore', timeout: 30_000 });
        }

        owned = false;
      }

      if (built) {
        const images = execFileSync('docker', ['image', 'ls', '-q', image], { encoding: 'utf8' }).trim();

        if (images) execFileSync('docker', ['image', 'rm', image], { stdio: 'ignore', timeout: 30_000 });
        built = false;
      }
    };

    regressionCleanup.add(closeImage);

    try {
      built = true;
      assert.equal(await cmd('R5-build', 'docker', ['build', '-t', image, '.']), 0, 'Docker build failed');
      await withServices(async (stack, api) => {
        await api.assets();
        const endpoint = stack.assetEnv();
        const database = new URL(stack.databaseUrl());
        database.hostname = 'host.docker.internal';

        const env = {
          ...endpoint,
          S3_ENDPOINT: 'http://host.docker.internal:5997',
          DATABASE_URL: database.href,
          REDIS_URL: `redis://host.docker.internal:${stack.ports.redis}`,
          PUBLIC_URL: stack.base,
          FOLIO_BOOTSTRAP_ADMIN_EMAIL: BOOTSTRAP_EMAIL,
          FOLIO_SECRET: 'ocr-smoke-fixture-secret-at-least-32-bytes',
          PORT: '4870',
        };

        owned = true;
        assert.equal(
          await cmd(
            'R5-container',
            'docker',
            [
              'run',
              '-d',
              '--name',
              container,
              '--tmpfs',
              '/app/data:rw,mode=1777',
              '-p',
              `127.0.0.1:${stack.ports.server}:4870`,
              ...Object.keys(env).flatMap((key) => ['-e', key]),
              image,
            ],
            env,
          ),
          0,
          'built image failed to start',
        );
        const deadline = Date.now() + 120_000;

        while (true) {
          try {
            if ((await fetch(`${stack.base}/api/health`, { signal: AbortSignal.timeout(1000) })).ok) break;
          } catch {}

          assert.ok(Date.now() < deadline, 'built container did not become healthy');
          await delay(250);
        }

        assert.equal(await cmd('R5-smoke', process.execPath, ['deploy/smoke.mjs', stack.base, BOOTSTRAP_EMAIL]), 0, 'deploy smoke failed');
      });
    } finally {
      await closeImage();
      regressionCleanup.delete(closeImage);
    }
  });

  return cases;
}
