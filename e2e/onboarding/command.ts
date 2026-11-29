// Copied from e2e/theme/command.ts: child commands in an owned process group, with report and Compose receipts.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { createInterface } from 'node:readline';
import { setTimeout as delay } from 'node:timers/promises';
import { ROOT, redact } from './stack.ts';
import { note } from '../theme/evidence.ts';
import { z } from 'zod';

let active: ChildProcess | undefined;

let activeDone: Promise<void> | undefined;

async function stopChild() {
  const child = active;

  if (!child?.pid) return;
  const group = -child.pid;

  const exists = () => {
    try {
      process.kill(group, 0);

      return true;
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ESRCH') return false;
      throw error;
    }
  };

  if (!exists()) return;
  process.kill(group, 'SIGTERM');
  const until = Date.now() + 8000;

  while (exists() && Date.now() < until) await delay(100);

  if (exists()) {
    process.kill(group, 'SIGKILL');
    const killed = Date.now() + 3000;

    while (exists() && Date.now() < killed) await delay(100);
    assert.ok(!exists(), `owned command group ${child.pid} did not exit`);
  }
}

export async function stopCommand() {
  const done = activeDone;
  await stopChild();
  await done;
}

export async function command(folder: string, name: string, executable: string, args: string[], env: NodeJS.ProcessEnv = {}) {
  const output = path.join(folder, `${name}.txt`);
  const receipt = path.join(folder, `${name}.compose.jsonl`);
  const original = new Map<string, Buffer>();

  for (const file of execFileSync('git', ['ls-files', '-z', 'e2e'], { encoding: 'utf8' }).split('\0').filter(Boolean)) {
    if (!file.startsWith('e2e/onboarding/') && (file.endsWith('report.md') || file.includes('/artifacts/')))
      original.set(file, fs.readFileSync(path.join(ROOT, file)));
  }

  let settled: () => void = () => {};

  activeDone = new Promise<void>((resolve) => {
    settled = resolve;
  });
  const stream = fs.createWriteStream(output);

  const preloads = [path.join(import.meta.dirname, 'compose-receipt.mjs'), path.join(import.meta.dirname, '../theme/forward-assets.mjs')]
    .map((file) => `--import=${file}`)
    .join(' ');

  try {
    active = spawn(executable, args, {
      cwd: ROOT,
      detached: true,
      env: { ...process.env, ...env, ONBOARDING_COMPOSE_RECEIPT: receipt, NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ''} ${preloads}`.trim() },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    for (const output of [active.stdout, active.stderr])
      if (output) createInterface({ input: output, crlfDelay: Infinity }).on('line', (line: string) => stream.write(redact(line) + '\n'));
    const [code, signal] = await once(active, 'close');
    note(`${name}: exit=${code}, signal=${signal}; log=${path.relative(ROOT, output)}`);

    return z.number().nullable().parse(code);
  } finally {
    try {
      await stopChild();
      active = undefined;
      await new Promise<void>((resolve) => stream.end(resolve));

      for (const [file, bytes] of original) {
        const target = path.join(ROOT, file);

        if (fs.existsSync(target) && fs.readFileSync(target).equals(bytes)) continue;

        if (fs.existsSync(target)) {
          const saved = path.join(folder, name, file);
          fs.mkdirSync(path.dirname(saved), { recursive: true });
          fs.copyFileSync(target, saved);
        }

        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, bytes);
      }

      if (fs.existsSync(receipt)) {
        const projects = new Set<string>();

        for (const line of fs.readFileSync(receipt, 'utf8').split('\n').filter(Boolean)) {
          const entry = z
            .union([
              z.object({ project: z.string().regex(/^sotai-[a-z0-9-]+$/), file: z.string() }),
              z.object({ container: z.string().regex(/^sotai-[a-z0-9-]+$/) }),
            ])
            .parse(JSON.parse(line));

          if ('container' in entry) {
            const ids = execFileSync('docker', ['ps', '-aq', '--filter', `name=^/${entry.container}$`], { encoding: 'utf8', timeout: 30_000 })
              .trim()
              .split('\n')
              .filter(Boolean);

            if (ids.length) execFileSync('docker', ['rm', '-f', ...ids], { stdio: 'ignore', timeout: 30_000 });
          } else {
            assert.ok(fs.realpathSync(path.resolve(ROOT, entry.file)).startsWith(ROOT + path.sep));
            projects.add(entry.project);
          }
        }

        for (const project of projects)
          for (const [kind, format] of [
            ['container', '{{.ID}}'],
            ['volume', '{{.Name}}'],
            ['network', '{{.ID}}'],
          ] as const) {
            const ids = execFileSync(
              'docker',
              [kind, 'ls', ...(kind === 'container' ? ['-a'] : []), '--filter', `label=com.docker.compose.project=${project}`, '--format', format],
              { encoding: 'utf8', timeout: 30_000 },
            )
              .trim()
              .split('\n')
              .filter(Boolean);

            if (ids.length) execFileSync('docker', [kind, 'rm', ...(kind === 'container' ? ['-f'] : []), ...ids], { stdio: 'ignore', timeout: 30_000 });
          }
      }
    } finally {
      activeDone = undefined;
      settled();
    }
  }
}
