import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { z } from 'zod';
import { Stack, ROOT, BOOTSTRAP_EMAIL, redact } from './stack.ts';
import { API } from './api.ts';
import { command } from './command.ts';
import { type Case, note, Prerequisite, save } from './evidence.ts';
import { judgeSuite } from '../content-store/suite-result.ts';
import { generate } from './fixtures.ts';
import { sourceScan } from './scan.ts';

export const BASELINE = '8f2ae7490e49935f7ba22907febf6c4f6e5bd1e1';

export const cleanups = new Set<() => Promise<void>>();

export function regressionCases(folder: string): Case[] {
  const cases: Case[] = [];
  const test = (id: string, name: string, run: () => Promise<void>) => cases.push({ id, name, run });
  const cmd = (name: string, file: string, args: string[], env: NodeJS.ProcessEnv = {}) => command(folder, name, file, args, env);

  async function services(name: string, run: (stack: Stack, api: API) => Promise<void>) {
    const stack = new Stack(path.join(folder, `${name}-server.txt`));
    const api = new API(stack, folder);
    const close = () => stack.close();
    cleanups.add(close);

    try {
      await stack.open(false);
      await api.assets();
      await run(stack, api);
    } finally {
      await close();
      cleanups.delete(close);
    }
  }

  for (const gate of ['ocr', 'content-layer23', 'authz-http', 'offline-ids', 'auth'])
    test('R1', `${gate} existing content/sign-in gate`, async () => {
      if (gate === 'ocr' || gate === 'content-layer23') {
        assert.equal(await cmd(`R1-${gate}`, process.execPath, ['--import', 'tsx', `e2e/${gate}/run.ts`]), 0, `${gate} content gate failed`);

        return;
      }

      await services(`R1-${gate}`, async (stack) => {
        stack.releaseData();
        const script = gate === 'authz-http' ? 'gate.ts' : 'run.ts';
        assert.equal(
          await cmd(`R1-${gate}`, process.execPath, ['--import', 'tsx', `e2e/${gate}/${script}`], { ...stack.assetEnv(), OCR_FORWARD_ASSETS: '1' }),
          0,
          `${gate} failed`,
        );
      });
    });
  test('R2', 'full npm test suite has no assertion or runtime errors', async () => {
    await services('R2', async (stack) => {
      const output = path.join(folder, 'R2-suite.json');
      const runtime = path.join(folder, 'R2-runtime.json');
      const temp = path.join(ROOT, 'e2e/content-store/artifacts', `theme-suite-${process.pid}-runtime.json`);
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
        { ...stack.assetEnv(), DATABASE_URL: stack.databaseUrl(), REDIS_URL: `redis://127.0.0.1:${stack.ports.redis}`, CONTENT_SUITE_RECEIPT: temp },
      );

      if (fs.existsSync(temp)) fs.renameSync(temp, runtime);

      if (!fs.existsSync(output) || !fs.existsSync(runtime)) {
        assert.fail('npm test did not produce assertion and runtime receipts; see R2-tests.txt');
      }

      note(JSON.stringify(judgeSuite(JSON.parse(fs.readFileSync(output, 'utf8')), JSON.parse(fs.readFileSync(runtime, 'utf8')), code, 'none')));
    });
  });
  test('R3', 'retained test strength and timeouts unchanged', async () => {
    const args = ['--', '.', ':(exclude)e2e/theme/**', ':(exclude)e2e/**/artifacts/**'];
    const patch = execFileSync('git', ['diff', BASELINE, ...args], { cwd: ROOT, encoding: 'utf8', maxBuffer: 128 * 1024 * 1024 });
    fs.writeFileSync(path.join(folder, 'R3-changes.patch'), patch);

    const changed = execFileSync('git', ['diff', '--name-status', BASELINE, ...args], { cwd: ROOT, encoding: 'utf8' })
      .split('\n')
      .filter(Boolean);

    const checks = changed.filter((line) => /\.test\.|\.spec\.|\.gate\.|e2e\/|vitest|playwright|test.?setup|test.?config/i.test(line));
    const manifest = z.object({ scripts: z.record(z.string(), z.string()) });
    const before = manifest.parse(JSON.parse(execFileSync('git', ['show', `${BASELINE}:package.json`], { encoding: 'utf8' })));
    const after = manifest.parse(JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')));
    const scripts = Object.keys(before.scripts).filter((name) => before.scripts[name] !== after.scripts[name]);
    save(folder, 'R3-review.json', { baseline: BASELINE, changedChecks: checks, changedScripts: scripts });
    assert.ok(!checks.some((line) => /^D\s/.test(line)), 'a retained test was deleted');

    if (checks.length || scripts.length)
      throw new Prerequisite('R3 needs independent review of R3-changes.patch for deleted assertions, skips, loosened checks and increased timeouts');
  });
  const image = `sotai:theme-gate-${process.pid}`;
  let built = false;
  let container = '';

  const closeImage = async () => {
    if (container) {
      const ids = execFileSync('docker', ['ps', '-aq', '--filter', `name=^/${container}$`], { encoding: 'utf8' }).trim();

      if (ids) {
        const logs = execFileSync('docker', ['logs', container], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
        fs.writeFileSync(path.join(folder, `${container}.txt`), redact(logs));
        execFileSync('docker', ['rm', '-f', container], { stdio: 'ignore' });
      }

      container = '';
    }

    const images = execFileSync('docker', ['image', 'ls', '-q', image], { encoding: 'utf8' }).trim();

    if (images) execFileSync('docker', ['image', 'rm', image], { stdio: 'ignore' });
    built = false;
  };

  test('R4', 'Docker image builds', async () => {
    cleanups.add(closeImage);
    assert.equal(await cmd('R4-build', 'docker', ['build', '-t', image, '.']), 0, 'Docker image build failed');
    built = true;
  });

  for (const variant of ['default', 'custom'] as const)
    test('R4', `${variant} image passes deploy smoke`, async () => {
      if (!built) throw new Prerequisite('R4 Docker build failed; image smoke unavailable');
      const fixtureDir = path.join(folder, 'fixtures');
      const brand = generate(fixtureDir).find((f) => f.key === 'brand');
      assert.ok(brand);
      await services(`R4-${variant}`, async (stack) => {
        const database = new URL(stack.databaseUrl());
        database.hostname = 'host.docker.internal';

        const env: NodeJS.ProcessEnv = {
          ...stack.assetEnv(),
          S3_ENDPOINT: 'http://host.docker.internal:5998',
          DATABASE_URL: database.href,
          REDIS_URL: `redis://host.docker.internal:${stack.ports.redis}`,
          PUBLIC_URL: stack.base,
          SOTAI_BOOTSTRAP_ADMIN_EMAIL: BOOTSTRAP_EMAIL,
          SOTAI_SECRET: 'theme-smoke-fixture-secret-at-least-32-bytes',
          PORT: '4870',
          ...(variant === 'custom' ? { THEME_FILE: '/theme/theme.json' } : {}),
        };

        container = `sotai-theme-smoke-${variant}-${process.pid}`;
        const mount = variant === 'custom' ? ['--mount', `type=bind,source=${path.dirname(brand.file)},target=/theme,readonly`] : [];

        try {
          // This container must outlive the launch command. Its owner cleanup is registered above.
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
              `127.0.0.1:${stack.ports.server}:4870`,
              ...mount,
              ...Object.keys(env).flatMap((key) => ['-e', key]),
              image,
            ],
            { env: { PATH: process.env.PATH, HOME: process.env.HOME, ...env }, stdio: 'pipe' },
          );
          const until = Date.now() + 120_000;

          while (true) {
            try {
              if ((await fetch(`${stack.base}/api/health`, { signal: AbortSignal.timeout(1000) })).ok) break;
            } catch {}

            assert.ok(Date.now() < until, 'container health timeout');
            await delay(250);
          }

          assert.equal(
            await cmd(`R4-${variant}-smoke`, process.execPath, ['deploy/smoke.mjs', stack.base, BOOTSTRAP_EMAIL]),
            0,
            `${variant} deploy smoke failed`,
          );

          if (variant === 'custom') {
            const html = await (await fetch(stack.base)).text();
            assert.ok(html.includes(brand.theme.name), 'mounted custom theme was ignored');
          }
        } finally {
          const logs = execFileSync('docker', ['logs', container], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
          fs.writeFileSync(path.join(folder, `R4-${variant}-container.txt`), redact(logs));
          execFileSync('docker', ['rm', '-f', container], { stdio: 'ignore' });
          container = '';
        }
      });
    });
  test('R5', 'UI chrome has no raw palette classes or hex colours', () => sourceScan(folder));

  return cases;
}
