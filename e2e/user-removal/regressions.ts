import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { z } from 'zod';
import { Stack } from './regression-stack.ts';
import { ROOT } from './stack.ts';
import { S3Client, CreateBucketCommand } from '@aws-sdk/client-s3';
import { command } from './command.ts';
import { type Case, note, Prerequisite, save } from './evidence.ts';
import { judgeSuite } from '../content-store/suite-result.ts';

export const BASELINE = '7b06925b474d5333a6190ba0414b57469ec413ae';

export const cleanups = new Set<() => Promise<void>>();

export function regressionCases(folder: string): Case[] {
  const cases: Case[] = [];
  const test = (id: string, name: string, run: () => Promise<void>) => cases.push({ id, name, run });
  const cmd = (name: string, file: string, args: string[], env: NodeJS.ProcessEnv = {}) => command(folder, name, file, args, env);

  async function services(name: string, run: (stack: Stack) => Promise<void>) {
    const stack = new Stack(path.join(folder, `${name}-server.txt`));
    const close = () => stack.close();
    cleanups.add(close);

    try {
      await stack.open(false);
      const env = stack.assetEnv();

      const s3 = new S3Client({
        endpoint: env.S3_ENDPOINT,
        region: env.S3_REGION,
        forcePathStyle: true,
        credentials: { accessKeyId: env.S3_ACCESS_KEY, secretAccessKey: env.S3_SECRET_KEY },
      });

      try {
        await s3.send(new CreateBucketCommand({ Bucket: env.S3_BUCKET }));
      } finally {
        s3.destroy();
      }

      await run(stack);
    } finally {
      await close();
      cleanups.delete(close);
    }
  }

  for (const gate of ['content-layer23', 'authz-http', 'offline-ids', 'auth'])
    test('R1', `${gate} existing content/sign-in gate`, async () => {
      if (gate === 'content-layer23') {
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
      const temp = path.join(ROOT, 'e2e/content-store/artifacts', `removal-suite-${process.pid}-runtime.json`);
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
    const args = ['--', '.', ':(exclude)e2e/user-removal/**', ':(exclude)e2e/**/artifacts/**'];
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

  return cases;
}
