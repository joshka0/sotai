// The sotai_list_my_tasks acceptance gate: the real server, PostgreSQL and Redis
// (e2e/entra stack), the fake Microsoft for Entra tokens, and /mcp called with a
// read-only PAT, an OAuth `read` token and an Entra `Folio.Read` token.
//   node --import tsx e2e/my-tasks/run.ts [--only=R02,R16]
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { FakeEntra } from '../entra/fakeEntra.ts';
import { ROOT, Stack } from '../entra/stack.ts';
import { World } from '../entra/world.ts';
import { ENV, Client, HarnessError, fixture } from '../entra-delegated/client.ts';
import { build } from './fixtures.ts';
import { cases, type Phase } from './cases.ts';
import { Kit, KIRITIMATI, PAGO } from './world.ts';

const { values: { only } } = parseArgs({ options: { only: { type: 'string' } } });

const filter = only?.split(',');

const stamp = `${Date.now()}-${process.pid}`;

const folder = path.join(ROOT, 'e2e/my-tasks/artifacts', stamp);

fs.mkdirSync(folder, { recursive: true });

const source = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();

const dirty = execFileSync('git', ['status', '--porcelain', '--untracked-files=no', '--', 'server', 'shared', 'db'], { cwd: ROOT, encoding: 'utf8' }).trim();

const command = `node --import tsx e2e/my-tasks/run.ts${only ? ` --only=${only}` : ''}`;

type Status = 'PASS' | 'RED' | 'HARNESS_ERROR';

type Result = { id: string; name: string; phase: string; status: Status; error?: string; observations: Client['observations'] };

const results: Result[] = [];

let cleanupDone = false;

const base = { ...ENV, AGENT_SERVICE_URL: '', TASK_DONE_STATES: null };

const phases: { phase: Phase; env: Record<string, string | null> }[] = [
  { phase: 'pago', env: { ...base, TASK_REMINDER_TIME_ZONE: PAGO } },
  { phase: 'kiritimati', env: { ...base, TASK_REMINDER_TIME_ZONE: KIRITIMATI } },
  { phase: 'shipped', env: { ...base, TASK_REMINDER_TIME_ZONE: PAGO, TASK_DONE_STATES: 'Shipped' } },
];

function report() {
  const totals = Object.fromEntries(['PASS', 'RED', 'HARNESS_ERROR'].map((status) => [status, results.filter((result) => result.status === status).length]));
  fs.writeFileSync(path.join(folder, 'results.json'), JSON.stringify({ source, productTreeDirty: dirty || null, command, cleanupDone, totals, results }, null, 2) + '\n');
  fs.writeFileSync(path.join(folder, 'report.md'), [
    '# sotai_list_my_tasks gate', '', `Source: \`${source}\`${dirty ? ' (product tree changed: a planted fault)' : ''}.`, `Command: \`${command}\`.`, `Cleanup complete: ${cleanupDone}.`, '',
    '| Check | Phase | Result | Failure |', '|---|---|---|---|',
    ...results.map((result) => `| ${result.id} | ${result.phase} | ${result.status} | ${(result.error ?? '').replaceAll('|', '\\|').replaceAll('\n', ' ').slice(0, 400)} |`),
  ].join('\n') + '\n');
}

async function runCase(phase: string, test: { id: string; name: string; run: () => Promise<void> }, c: Client) {
  c.observations = [];
  console.log(`START ${test.id} ${test.name}`);
  let status: Status = 'PASS', error: string | undefined;

  try { await test.run(); }
  catch (caught) {
    status = caught instanceof HarnessError ? 'HARNESS_ERROR' : caught instanceof assert.AssertionError ? 'RED' : 'HARNESS_ERROR';
    error = caught instanceof Error ? `${caught.name}: ${caught.message}` : String(caught);
  }

  results.push({ id: test.id, name: test.name, phase, status, error, observations: c.observations });
  console.log(`${status} ${test.id}: ${error?.split('\n')[0] ?? test.name}`);
  report();
}

const fake = new FakeEntra(), stack = new Stack(folder);

let world: World | undefined;

try {
  await fixture('fake Microsoft', () => fake.listen());
  await fixture('private stack', async () => { await stack.open(); await stack.instance('my-tasks', phases[0].env); });
  world = await fixture('bootstrap administrator', () => new World(stack, fake, 'my-tasks').open());
  const c = new Client(world, fake);
  const kit = new Kit(c, folder);
  const f = await fixture('people, spaces, task pages and tokens', () => build(kit));
  results.push({ id: 'FIXTURE', name: 'specimens and their access controls', phase: 'pago', status: 'PASS', observations: [] });

  for (const { phase, env } of phases) {
    if (phase !== 'pago') await fixture(`restart for ${phase}`, () => stack.restart(env));

    for (const test of cases(kit, f, phase).filter((entry) => !filter || filter.some((id) => entry.id === id || entry.id.startsWith(`${id}.`)))) await runCase(phase, test, c);
  }

  if (!filter || filter.includes('R28')) {
    await runCase('startup', { id: 'R28', name: 'an unknown TASK_REMINDER_TIME_ZONE stops the server start with AGENT_SERVICE_URL empty, naming the variable', run: async () => {
      let refused: unknown;

      try { await stack.restart({ ...base, TASK_REMINDER_TIME_ZONE: 'Mars/Olympus_Mons' }); }
      catch (error) { refused = error; }

      assert.ok(refused instanceof Error && /exited during startup/.test(refused.message), `the server must refuse to start: ${String(refused)}`);
      assert.match(stack.log(), /TASK_REMINDER_TIME_ZONE[^\n]*Mars\/Olympus_Mons/, 'the log names the variable and its value');
    } }, c);
  }
} catch (error) {
  results.push({ id: 'SETUP', name: 'fixture setup', phase: 'setup', status: 'HARNESS_ERROR', error: error instanceof Error ? error.stack : String(error), observations: [] });
  console.error(error);
} finally {
  for (const close of [() => world?.close(), () => stack.close(), () => fake.close()]) {
    try { await close(); } catch (error) { results.push({ id: 'CLEANUP', name: 'owned resources', phase: 'cleanup', status: 'HARNESS_ERROR', error: String(error), observations: [] }); }
  }

  cleanupDone = !results.some((result) => result.id === 'CLEANUP');
  report();
}

console.log(`Receipt: ${path.join(folder, 'results.json')}`);

// Known product failures this gate does not own. A listed check that passes is stale and fails the gate.
const baseline: Record<string, string> = JSON.parse(fs.readFileSync(path.join(ROOT, 'e2e/my-tasks/baseline.json'), 'utf8'));

const unexpected = results.filter((result) => result.status !== 'PASS' && !(result.status === 'RED' && result.id in baseline));

const stale = results.filter((result) => result.status === 'PASS' && result.id in baseline);

for (const result of results.filter((entry) => entry.status === 'RED' && entry.id in baseline)) console.log(`BASELINE ${result.id}: ${baseline[result.id]}`);

for (const result of stale) console.log(`STALE BASELINE ${result.id}: it passes now; remove it from baseline.json`);

process.exitCode = results.length > 1 && unexpected.length === 0 && stale.length === 0 ? 0 : 1;
