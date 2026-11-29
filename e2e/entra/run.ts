// Entra gate runner: the sign-in screen (S1-S10) and the Graph sync (G1-G15, X1-X3)
// against the real server, PostgreSQL, Redis, Chromium and a fake Microsoft.
//
//   gondr run -- npm run gate:entra [-- --only=S1,G3] [-- --reuse-build]
//
// Writes e2e/entra/report.md and artifacts/<run>/ (results.json, server logs, screens).
// Exit 0 only when every selected case passes.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { Prerequisite, evidence, type Case } from '../theme/evidence.ts';
import { BrowserGate } from './browser.ts';
import { FakeEntra } from './fakeEntra.ts';
import { DATA, PORTS, ROOT, Stack } from './stack.ts';
import type { Ctx, Group } from './types.ts';
import { World } from './world.ts';
import { signInGroups } from './groups-signin.ts';
import { syncGroups } from './groups-sync.ts';

const { values: { only, 'reuse-build': reuseBuild = false } } = parseArgs({ args: process.argv.slice(2), options: { only: { type: 'string' }, 'reuse-build': { type: 'boolean' } } });

const here = import.meta.dirname;

const stamp = `${Date.now()}-${process.pid}`;

const folder = path.join(here, 'artifacts', stamp);

fs.mkdirSync(folder, { recursive: true });

const started = Date.now();

const command = `gondr run -- npm run gate:entra${process.argv.length > 2 ? ` -- ${process.argv.slice(2).join(' ')}` : ''}`;

const source = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();

const dirty = execFileSync('git', ['status', '--porcelain', '--', 'e2e/entra', 'server', 'web/src', 'shared'], { cwd: ROOT, encoding: 'utf8' }).trim().split('\n').filter(Boolean).length;

const ids = [...fs.readFileSync(path.join(here, 'FAILURE-LIST.md'), 'utf8').matchAll(/^\| ([SGXRTCNL]\d+) \|/gm)].map((m) => m[1]);

const filter = only?.split(',');

assert.ok(!filter || filter.every((id) => ids.includes(id)), '--only must name ids of FAILURE-LIST.md');

const groups: Group[] = [...signInGroups, ...syncGroups].filter((g) => !filter || g.ids.some((id) => filter.includes(id)));

type Status = 'PASS' | 'RED' | 'PREREQUISITE-RED' | 'HARNESS_ERROR';

interface Result { id: string; name: string; status: Status; ms: number; evidence: string[]; error?: string }

const results: Result[] = [];

let cleanupDone = false;

function report() {
  const totals = Object.fromEntries(['PASS', 'RED', 'PREREQUISITE-RED', 'HARNESS_ERROR'].map((s) => [s, results.filter((r) => r.status === s).length]));
  fs.writeFileSync(path.join(folder, 'results.json'), JSON.stringify({ source, dirty, command, started: new Date(started).toISOString(), elapsedMs: Date.now() - started, ports: PORTS, cleanupDone, totals, results }, null, 2) + '\n');
  const cell = (t: string) => t.replaceAll('|', '\\|').replaceAll('\n', ' ').slice(0, 900);
  const lines = ['# Entra gate run', '', `Source: \`${source}\` (${dirty} uncommitted files in the gate and product folders).`, `Reproduce: \`${command}\``, `Started ${new Date(started).toISOString()}, ${Math.round((Date.now() - started) / 1000)} s. Results: ${JSON.stringify(totals)}. Cleanup complete: ${cleanupDone}.`, `Receipt: \`artifacts/${stamp}/results.json\` (server logs and screens are beside it).`, '', '| Item | Cases | Result |', '|---|---:|---|'];

  for (const id of ids) {
    const rows = results.filter((r) => r.id === id);
    lines.push(`| ${id} | ${rows.length} | ${rows.length ? [...new Set(rows.map((r) => r.status))].join(', ') : 'NOT RUN'} |`);
  }

  lines.push('', '| Item | Case | Result | Evidence and failure |', '|---|---|---|---|');

  for (const r of results) lines.push(`| ${r.id} | ${cell(r.name)} | ${r.status} | ${cell([r.error ?? '', ...r.evidence].join('; '))} |`);
  fs.writeFileSync(path.join(here, 'report.md'), lines.join('\n') + '\n');
}

async function runCase(test: Case) {
  evidence.length = 0;
  const begin = Date.now();
  console.log(`START ${test.id} ${test.name}`);
  let status: Status = 'PASS', error: string | undefined;

  try { await test.run(); }
  catch (caught) {
    status = caught instanceof Prerequisite ? 'PREREQUISITE-RED' : caught instanceof assert.AssertionError ? 'RED' : 'HARNESS_ERROR';
    error = caught instanceof Error ? `${caught.name}: ${caught.message}`.slice(0, 1500) : String(caught);
  }

  results.push({ id: test.id, name: test.name, status, ms: Date.now() - begin, evidence: [...evidence], ...(error ? { error } : {}) });
  console.log(`${status} ${test.id}: ${error?.split('\n')[0] ?? test.name}`);
  report();
}

const fake = new FakeEntra();

const stack = new Stack(folder);

const browser = new BrowserGate(stack.base, folder);

let ownBuild = false, browserOpen = false;

async function main() {
  assert.ok(!fs.existsSync(DATA), 'data/ exists; move it aside, the gate needs a clean worktree');
  const dist = path.join(ROOT, 'web/dist');
  const needsBuild = groups.some((g) => g.browser);

  if (needsBuild) {
    if (fs.existsSync(dist)) assert.ok(reuseBuild, 'web/dist exists; move it aside, or pass --reuse-build to use it');
    else {
      console.log('building the frontend');
      execFileSync('npm', ['run', 'build'], { cwd: ROOT, stdio: 'ignore', env: { ...process.env, SENTRY_AUTH_TOKEN: '', POSTHOG_API_KEY: '' }, timeout: 600_000 });
      ownBuild = true;
    }

    await browser.open(); browserOpen = true;
  }

  await fake.listen();
  await stack.open();
  const ctx: Ctx = { stack, fake, folder, browser };

  for (const group of groups) {
    console.log(`INSTANCE ${group.name}`);
    fake.reset();
    let world: World | undefined;

    try {
      await stack.instance(group.name, group.env);
      world = await new World(stack, fake, group.name).open(group.bootstrap !== false);
      const cases = group.cases(world, ctx).filter((c) => !filter || filter.includes(c.id));

      for (const test of cases) await runCase(test);
    } catch (error) {
      results.push({ id: 'SETUP', name: `instance ${group.name}`, status: 'HARNESS_ERROR', ms: 0, evidence: [], error: String(error instanceof Error ? error.stack : error).slice(0, 1500) });
      report();
    } finally { await world?.close(); }
  }
}

async function cleanup() {
  for (const close of [() => browserOpen ? browser.close() : undefined, () => stack.close(), () => fake.close()]) {
    try { await close(); } catch (error) { results.push({ id: 'CLEANUP', name: 'owned resource cleanup', status: 'HARNESS_ERROR', ms: 0, evidence: [], error: String(error) }); }
  }

  if (ownBuild) fs.rmSync(path.join(ROOT, 'web/dist'), { recursive: true, force: true });
  cleanupDone = !results.some((r) => r.id === 'CLEANUP');
}

process.on('unhandledRejection', (error) => { results.push({ id: 'SETUP', name: 'unhandled rejection in the gate', status: 'HARNESS_ERROR', ms: 0, evidence: [], error: String(error instanceof Error ? error.stack : error).slice(0, 1500) }); });

for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => void cleanup().then(() => { report(); process.exit(1); }));

try { await main(); }
catch (error) { results.push({ id: 'SETUP', name: 'gate setup', status: 'HARNESS_ERROR', ms: 0, evidence: [], error: String(error instanceof Error ? error.stack : error).slice(0, 1500) }); }
finally { await cleanup(); report(); }

console.log(`report: e2e/entra/report.md (artifacts/${stamp}/results.json)`);

console.log(`reproduce: ${command}`);

process.exitCode = results.length > 0 && results.every((r) => r.status === 'PASS') ? 0 : 1;
