// R1-R4, adapted from e2e/theme/regressions.ts.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { z } from 'zod';
import { Stack, ROOT, DATA, BOOTSTRAP_EMAIL, PORTS, redact } from './stack.ts';
import { HTTP } from './api.ts';
import { command } from './command.ts';
import { BASELINE } from './static.ts';
import { type Case, note, Prerequisite, save } from '../theme/evidence.ts';
import { judgeSuite } from '../content-store/suite-result.ts';

export const cleanups = new Set<() => Promise<void>>();

const CHECK = /\.test\.|\.spec\.|\.gate\.|e2e\/|vitest|playwright|test.?setup|test.?config/i;

const LOOSENED = /\.(?:skip|only|todo)\(|\b(?:xit|xdescribe|xtest)\(|\btimeout\s*[:=(]|testTimeout|hookTimeout|\{\s*retry\s*:/;

export function regressionCases(folder: string): Case[] {
  const cases: Case[] = [];
  const test = (id: string, name: string, run: () => Promise<void>) => cases.push({ id, name, run });
  const cmd = (name: string, file: string, args: string[], env: NodeJS.ProcessEnv = {}) => command(folder, name, file, args, env);

  /** Postgres, Redis and MinIO only; the child gate starts its own server. */
  async function services(name: string, run: (stack: Stack) => Promise<void>) {
    const stack = new Stack(path.join(folder, `${name}-services.txt`));
    const close = () => stack.close();
    cleanups.add(close);

    try {
      await stack.open();
      await new HTTP(stack, folder).bucket();
      await run(stack);
    } finally {
      await close();
      cleanups.delete(close);
    }
  }

  for (const gate of ['theme', 'ocr', 'content-layer23', 'authz-http', 'offline-ids', 'auth'])
    test('R1', `${gate} gate`, async () => {
      if (['theme', 'ocr', 'content-layer23'].includes(gate)) {
        assert.equal(await cmd(`R1-${gate}`, process.execPath, ['--import', 'tsx', `e2e/${gate}/run.ts`]), 0, `${gate} gate failed`);

        return;
      }

      await services(`R1-${gate}`, async (stack) => {
        assert.equal(
          await cmd(`R1-${gate}`, process.execPath, ['--import', 'tsx', `e2e/${gate}/${gate === 'authz-http' ? 'gate.ts' : 'run.ts'}`], {
            ...stack.assetEnv(),
            OCR_FORWARD_ASSETS: '1',
          }),
          0,
          `${gate} gate failed`,
        );
      });
    });
  test('R2', 'full npm test suite has no assertion or runtime errors', async () => {
    assert.ok(!fs.existsSync(DATA), 'data/ exists before npm test');
    await services('R2', async (stack) => {
      const output = path.join(folder, 'R2-suite.json');
      const runtime = path.join(folder, 'R2-runtime.json');
      const temp = path.join(ROOT, 'e2e/content-store/artifacts', `onboarding-suite-${process.pid}-runtime.json`);
      fs.mkdirSync(path.dirname(temp), { recursive: true });

      const code = await cmd(
        'R2-tests',
        'npm',
        [
          'test',
          '--',
          '--maxWorkers',
          '1',
          '--reporter=default',
          '--reporter=json',
          '--reporter=./e2e/content-store/suite-reporter.ts',
          `--outputFile=${output}`,
        ],
        { ...stack.assetEnv(), DATABASE_URL: stack.databaseUrl(), REDIS_URL: `redis://127.0.0.1:${PORTS.redis}`, CONTENT_SUITE_RECEIPT: temp },
      );

      if (fs.existsSync(temp)) fs.renameSync(temp, runtime);

      // The suite leaves empty asset folders in data/; later stages refuse an existing data/.
      if (fs.existsSync(DATA)) {
        note(`npm test left data/: ${fs.readdirSync(DATA, { recursive: true }).join(', ')}`);
        fs.rmSync(DATA, { recursive: true, force: true });
      }

      if (!fs.existsSync(output) || !fs.existsSync(runtime)) assert.fail('npm test did not produce assertion and runtime receipts; see R2-tests.txt');
      note(JSON.stringify(judgeSuite(JSON.parse(fs.readFileSync(output, 'utf8')), JSON.parse(fs.readFileSync(runtime, 'utf8')), code, 'none')));
    });
  });
  test('R3', 'no test deleted, skipped, loosened or slowed, except listed wizard tests', async () => {
    const args = ['--', '.', ':(exclude)e2e/onboarding/**', ':(exclude)e2e/**/artifacts/**'];
    const patch = execFileSync('git', ['diff', BASELINE, ...args], { cwd: ROOT, encoding: 'utf8', maxBuffer: 128 * 1024 * 1024 });
    fs.writeFileSync(path.join(folder, 'R3-changes.patch'), patch);

    const changed = execFileSync('git', ['diff', '--name-status', BASELINE, ...args], { cwd: ROOT, encoding: 'utf8' })
      .split('\n')
      .filter(Boolean)
      .map((line) => {
        const [status, ...rest] = line.split('\t');

        return { status, file: rest.at(-1)! };
      });

    const checks = changed.filter((c) => CHECK.test(c.file));
    const listFile = path.join(ROOT, 'e2e/onboarding/REMOVED-TESTS.md');

    const listed = new Map(
      fs.existsSync(listFile) ? [...fs.readFileSync(listFile, 'utf8').matchAll(/^- `([^`]+)`:\s*(\S.*)$/gm)].map((m) => [m[1], m[2]]) : [],
    );

    const loosened: string[] = [];
    let file = '';

    for (const line of patch.split('\n')) {
      if (line.startsWith('+++ ')) file = line.replace(/^\+\+\+ b\//, '');
      else if (line.startsWith('+') && CHECK.test(file) && LOOSENED.test(line) && !listed.has(file))
        loosened.push(`${file}: ${line.slice(1).trim().slice(0, 160)}`);
    }

    const manifest = z.object({ scripts: z.record(z.string(), z.string()) });
    const before = manifest.parse(JSON.parse(execFileSync('git', ['show', `${BASELINE}:package.json`], { cwd: ROOT, encoding: 'utf8' })));
    const after = manifest.parse(JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')));
    const scripts = Object.keys(before.scripts).filter((name) => before.scripts[name] !== after.scripts[name]);
    const deleted = checks.filter((c) => /^D/.test(c.status) && !listed.has(c.file)).map((c) => c.file);
    const review = checks.filter((c) => !/^D/.test(c.status) && !listed.has(c.file)).map((c) => `${c.status} ${c.file}`);
    save(folder, 'R3-review.json', { baseline: BASELINE, listed: Object.fromEntries(listed), deleted, loosened, review, changedScripts: scripts });
    assert.deepEqual(deleted, [], 'a test was deleted without a REMOVED-TESTS.md entry');
    assert.deepEqual(loosened, [], 'a test was skipped, loosened or given a longer timeout');
    assert.deepEqual(scripts, [], 'an existing package script changed');

    if (review.length) throw new Prerequisite(`R3 needs independent review of ${review.length} changed checks in R3-changes.patch`);
  });
  const image = `sotai:onboarding-gate-${process.pid}`;
  let built = false;

  const closeImage = async () => {
    if (execFileSync('docker', ['image', 'ls', '-q', image], { encoding: 'utf8' }).trim()) execFileSync('docker', ['image', 'rm', image], { stdio: 'ignore' });
    built = false;
  };

  test('R4', 'Docker image builds', async () => {
    cleanups.add(closeImage);
    assert.equal(await cmd('R4-build', 'docker', ['build', '-t', image, '.']), 0, 'Docker image build failed');
    built = true;
  });
  test('R4', 'image passes deploy smoke', async () => {
    if (!built) throw new Prerequisite('R4 Docker build failed; image smoke unavailable');
    await services('R4-smoke', async (stack) => {
      const database = new URL(stack.databaseUrl());
      database.hostname = 'host.docker.internal';

      const env: NodeJS.ProcessEnv = {
        ...stack.assetEnv(),
        S3_ENDPOINT: `http://host.docker.internal:${PORTS.s3}`,
        DATABASE_URL: database.href,
        REDIS_URL: `redis://host.docker.internal:${PORTS.redis}`,
        PUBLIC_URL: stack.base,
        FOLIO_BOOTSTRAP_ADMIN_EMAIL: BOOTSTRAP_EMAIL,
        FOLIO_SECRET: 'onboarding-smoke-fixture-secret-at-least-32-bytes',
        PORT: '4870',
      };

      const container = `sotai-onboarding-smoke-${process.pid}`;

      try {
        execFileSync(
          'docker',
          [
            'run',
            '-d',
            '--name',
            container,
            '--tmpfs',
            '/app/data:rw,mode=1777',
            '-p',
            `127.0.0.1:${PORTS.server}:4870`,
            ...Object.keys(env).flatMap((key) => ['-e', key]),
            image,
          ],
          { env: { PATH: process.env.PATH, HOME: process.env.HOME, ...env }, stdio: 'pipe' },
        );
        const until = Date.now() + 180_000;

        while (true) {
          try {
            if ((await fetch(`${stack.base}/api/health`, { signal: AbortSignal.timeout(1000) })).ok) break;
          } catch {
            /* starting */
          }

          assert.ok(Date.now() < until, 'container health timeout');
          await delay(250);
        }

        assert.equal(await cmd('R4-smoke', process.execPath, ['deploy/smoke.mjs', stack.base, BOOTSTRAP_EMAIL]), 0, 'deploy smoke failed');
      } finally {
        const logs = execFileSync('docker', ['logs', container], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
        fs.writeFileSync(path.join(folder, 'R4-container.txt'), redact(logs));
        execFileSync('docker', ['rm', '-f', container], { stdio: 'ignore' });
      }
    });
  });

  return cases;
}
