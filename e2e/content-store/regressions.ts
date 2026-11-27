import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';
import { ROOT } from './stack.ts';
import * as h from './harness.ts';
import { test } from './cases.ts';
import { judgeSuite } from './suite-result.ts';

let active: ReturnType<typeof spawn> | undefined;

let activeDone: Promise<void> | undefined;

let commandCleanupErrors: unknown[] = [];

function reapCompose(receipt: string) {
  if (!fs.existsSync(receipt)) return;
  const projects = new Set<string>();

  for (const line of fs.readFileSync(receipt, 'utf8').split('\n').filter(Boolean)) {
    const entry = z.object({ project: z.string().regex(/^sotai-[a-z0-9-]+$/), file: z.string() }).parse(JSON.parse(line));
    assert.ok(fs.realpathSync(path.resolve(ROOT, entry.file)).startsWith(ROOT + path.sep), 'Compose receipt escaped the gate checkout');
    projects.add(entry.project);
  }

  for (const project of projects) {
    for (const [kind, format] of [['container', '{{.ID}}'], ['volume', '{{.Name}}'], ['network', '{{.ID}}']] as const) {
      const ids = execFileSync('docker', [kind, 'ls', ...(kind === 'container' ? ['-a'] : []), '--filter', `label=com.docker.compose.project=${project}`, '--format', format], { encoding: 'utf8', timeout: 30_000 }).trim().split('\n').filter(Boolean);

      if (ids.length) { execFileSync('docker', [kind, 'rm', ...(kind === 'container' ? ['-f'] : []), ...ids], { stdio: 'ignore', timeout: 30_000 }); h.note(`Removed ${ids.length} remaining ${kind} resource(s) from owned Compose project ${project}`); }
    }
  }
}

export async function stopCommand() {
  const child = active; const done = activeDone;

  if (child && child.exitCode === null && child.signalCode === null && child.pid) {
    process.kill(-child.pid, 'SIGTERM');
    await Promise.race([once(child, 'exit'), new Promise(resolve => setTimeout(resolve, 8000))]);

    if (child.exitCode === null && child.signalCode === null) { process.kill(-child.pid, 'SIGKILL'); await once(child, 'exit'); }
  }

  await done;

  if (commandCleanupErrors.length) throw new Error(`Regression command cleanup failed: ${commandCleanupErrors.map(String).join('; ')}`);
}

export async function command(name: string, executable: string, args: string[], env: NodeJS.ProcessEnv = {}) {
  const output = path.join(ROOT, `e2e/content-store/artifacts/${name}-${process.pid}.txt`);
  const original = new Map<string, Buffer>();
  const tracked = execFileSync('git', ['ls-files', '-z', 'e2e'], { encoding: 'utf8' }).split('\0').filter(Boolean);

  for (const file of tracked) if (!['e2e/content-store/', 'e2e/content-layer23/'].some(owned => file.startsWith(owned)) && (file.endsWith('/report.md') || file.includes('/artifacts/'))) original.set(file, fs.readFileSync(path.join(ROOT, file)));
  const log = fs.openSync(output, 'w');
  const composeReceipt = `${output}.compose.jsonl`;
  const nodeOptions = `${process.env.NODE_OPTIONS ?? ''} --import=${pathToFileURL(path.join(ROOT, 'e2e/content-store/compose-receipt.mjs')).href}`.trim();
  let settled!: () => void;
  commandCleanupErrors = [];
  activeDone = new Promise<void>(resolve => { settled = resolve; });

  try {
    active = spawn(executable, args, { cwd: ROOT, env: { ...process.env, ...env, CONTENT_COMPOSE_RECEIPT: composeReceipt, NODE_OPTIONS: nodeOptions }, detached: true, stdio: ['ignore', log, log] });
    const [code, signal] = await once(active, 'exit');
    h.note(`${path.basename(executable)} ${args.join(' ')}: exit=${code}, signal=${signal}; log=${path.relative(ROOT, output)}`);

    return code;
  } finally {
    active = undefined;

    try {
      fs.closeSync(log);

      for (const [file, before] of original) {
        const target = path.join(ROOT, file);

        if (!fs.existsSync(target) || !fs.readFileSync(target).equals(before)) {
          if (fs.existsSync(target)) {
            const evidence = path.join(ROOT, 'e2e/content-store/artifacts', name, file);
            fs.mkdirSync(path.dirname(evidence), { recursive: true });
            fs.copyFileSync(target, evidence);
          }

          fs.mkdirSync(path.dirname(target), { recursive: true });
          fs.writeFileSync(target, before);
        }
      }
    } catch (error) { commandCleanupErrors.push(error); throw error; }
    finally {
      try { reapCompose(composeReceipt); }
      catch (error) { commandCleanupErrors.push(error); throw error; }
      finally { activeDone = undefined; settled(); }
    }
  }
}

for (const gate of ['authz', 'authz-http', 'authz-sockets', 'authz-scale', 'offline-ids', 'auth', 'pele-export']) {
  test('R1', `existing ${gate} gate`, async () => {
    // Each existing E2E runner owns data/ and its own services. Release the
    // content fixture before invoking it; never share a live data directory.
    await h.closeClients(); await h.stack.close();

    const args = gate === 'auth' ? ['--import', 'tsx', 'e2e/auth/run.ts', '--maxWorkers', '2']
      : gate === 'pele-export' ? ['node_modules/vitest/vitest.mjs', 'run', '--config', 'vitest.gate.config.ts', 'server/export/peleExport.gate.ts', '--maxWorkers', '2']
      : ['--import', 'tsx', `e2e/${gate}/${gate === 'authz' || gate === 'authz-http' ? 'gate' : 'run'}.ts`, ...(gate === 'authz-sockets' ? ['--maxWorkers', '2'] : [])];

    if (gate === 'pele-export') {
      const { Stack } = await import('./stack.ts');
      const services = new Stack(path.join(ROOT, 'e2e/content-store/artifacts/R1-pele-server.txt'), { server: 4994, postgres: 5594, redis: 6494 });
      const cleanup = () => services.close(); h.cleanupCallbacks.push(cleanup);

      try {
        await services.open(); await services.stop();
        const json = path.join(ROOT, `e2e/content-store/artifacts/Pele-results-${process.pid}.json`);
        const runtime = path.join(ROOT, `e2e/content-store/artifacts/Pele-runtime-${process.pid}.json`);
        args.push('--reporter=default', '--reporter=json', '--reporter=./e2e/content-store/suite-reporter.ts', `--outputFile=${json}`);
        const code = await command(`R1-${gate}`, process.execPath, args, { DATABASE_URL: services.databaseUrl(), REDIS_URL: `redis://127.0.0.1:${services.ports.redis}`, CONTENT_SUITE_RECEIPT: runtime });
        assert.equal(code, 0, `${gate} regression gate failed`);
        const result = judgeSuite(JSON.parse(fs.readFileSync(json, 'utf8')), JSON.parse(fs.readFileSync(runtime, 'utf8')), typeof code === 'number' ? code : null);
        h.note(`Pele result=${JSON.stringify(result)}; runtime receipt=${path.relative(ROOT, runtime)}`);
      } finally { await cleanup(); h.cleanupCallbacks.splice(h.cleanupCallbacks.indexOf(cleanup), 1); }
    } else assert.equal(await command(`R1-${gate}`, process.execPath, args), 0, `${gate} regression gate failed`);
  });
}

test('R2', 'full suite has only the two allowed baseline failures', async () => {
  // R1 closes the original stack. This new disposable stack supplies only the
  // test services; the real server is stopped before Vitest starts.
  const { Stack } = await import('./stack.ts');
  const services = new Stack(path.join(ROOT, 'e2e/content-store/artifacts/R2-server.txt'), { server: 4994, postgres: 5594, redis: 6494 });
  const cleanup = () => services.close();
  h.cleanupCallbacks.push(cleanup);
  await h.closeClients(); await h.stack.close();

  try {
    await services.open(); await services.stop();
    const json = path.join(ROOT, `e2e/content-store/artifacts/R2-results-${process.pid}.json`);
    const runtime = path.join(ROOT, `e2e/content-store/artifacts/R2-runtime-${process.pid}.json`);

    const code = await command('R2-suite', process.execPath, ['node_modules/vitest/vitest.mjs', 'run', '--maxWorkers', '2', '--reporter=default', '--reporter=json', '--reporter=./e2e/content-store/suite-reporter.ts', `--outputFile=${json}`], {
      DATABASE_URL: services.databaseUrl(), REDIS_URL: `redis://127.0.0.1:${services.ports.redis}`,
      CONTENT_SUITE_RECEIPT: runtime,
    });

    if (!fs.existsSync(json)) assert.fail(`npm test equivalent failed before writing results (exit ${code})`);
    assert.ok(fs.existsSync(runtime), 'Vitest did not write its runtime-error receipt');
    const result = judgeSuite(JSON.parse(fs.readFileSync(json, 'utf8')), JSON.parse(fs.readFileSync(runtime, 'utf8')), typeof code === 'number' ? code : null);
    h.note(`Suite result=${JSON.stringify(result)}; runtime receipt=${path.relative(ROOT, runtime)}`);
  } finally { await cleanup(); h.cleanupCallbacks.splice(h.cleanupCallbacks.indexOf(cleanup), 1); }
});

test('R3', 'existing E2E test files are unchanged', async () => {
  const changed = execFileSync('git', ['diff', '--name-only', '03865f1', '--', 'e2e', ':(exclude)e2e/content-store/**', ':(exclude)e2e/**/artifacts/**'], { encoding: 'utf8' }).split('\n').filter(name => /\.(?:[cm]?[jt]sx?|sh|json|ya?ml)$/.test(name));
  h.note(`Existing E2E test and fixture source changes: ${JSON.stringify(changed)}`);
  assert.deepEqual(changed, [], 'R3 forbids changes to existing E2E test files; the coordinator reviewer judges product assertion strength');
});

test('R4', 'page-write-order verification skill binds code to the model', async () => {
  const code = await command('R4-model', 'bash', ['tla/page-write-order/check.sh']);
  assert.equal(code, 0, 'verify-page-write-order failed or has a pending implementation sync; see model output');
});
