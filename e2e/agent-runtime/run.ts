import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { Stack, ROOT, DATA, redact } from '../assistant-bedrock/stack.ts';
import { Gate } from '../assistant-bedrock/gate.ts';
import { Simulator } from '../assistant-bedrock/simulator.ts';
import { cursorDefinitions, clearSharedCursorKeys, definitionsSchema } from '../assistant-bedrock/l3-tools.ts';
import { policyBoundaries, accessBoundaries } from '../assistant-bedrock/boundaries.ts';
import { AgentGate, HarnessError, object, field } from './gate.ts';
import { FakeAgent, serviceUrl, audience } from './fake.ts';
import { grants } from './grants.ts';
import { roundtrip } from './roundtrip.ts';
import { parity } from './parity.ts';
import { publicParity } from './public.ts';
import { selfCheck } from './self-check.ts';
import { extendedParity } from './extended.ts';

const { values } = parseArgs({ options: { only: { type: 'string' }, 'capture-tools': { type: 'boolean' } } });

const folder = path.join(import.meta.dirname, 'artifacts', `${Date.now()}-${process.pid}`);

fs.mkdirSync(folder, { recursive: true });

const stack = new Stack(folder, {
  environment: {
    AGENT_SERVICE_URL: serviceUrl,
    AGENT_SERVICE_AUDIENCE: audience,
    PUBLIC_ASSISTANT_RUNS_PER_HOUR: '10000',
    PUBLIC_ASSISTANT_SPACE_RUNS_PER_HOUR: '10000',
  },
  preload: path.join(import.meta.dirname, 'isolate.mjs'),
});

const fake = new FakeAgent(stack.base);

const gate = new AgentGate(stack, fake, folder);

policyBoundaries(gate);

accessBoundaries(gate);

grants(gate);

roundtrip(gate);

parity(gate);

publicParity(gate);

extendedParity(gate);

const filter = values.only?.split(',');

assert.ok(!filter || filter.every((id) => gate.cases.some((c) => c.id === id || c.id.startsWith(`${id}.`))), 'unknown --only id');

assert.equal(new Set(gate.cases.map((c) => c.id)).size, gate.cases.length, 'duplicate check id');

const selected = gate.cases.filter((c) => !filter || filter.some((id) => c.id === id || c.id.startsWith(`${id}.`)));

const independent = new Set(['P01', 'P02', 'P03', 'P04', 'P11', 'P12', 'P13']);

const results: { id: string; name: string; status: 'PASS' | 'RED' | 'HARNESS_ERROR'; error?: string; elapsedMs: number }[] = [];

const started = Date.now();

let cleanupDone = false,
  fakeOpen = false,
  dbOpen = false;

const source = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();

const hashes = Object.fromEntries(
  fs
    .readdirSync(import.meta.dirname)
    .filter((n) => /\.(ts|mjs|json|md)$/.test(n) && !['results.json', 'REPORT.md'].includes(n))
    .map((n) => [
      n,
      createHash('sha256')
        .update(fs.readFileSync(path.join(import.meta.dirname, n)))
        .digest('hex'),
    ]),
);

function report() {
  fs.writeFileSync(
    path.join(folder, 'results.json'),
    JSON.stringify(
      {
        source,
        command: `BEDROCK_GATE_PORT_OFFSET=${process.env.BEDROCK_GATE_PORT_OFFSET ?? '0'} node_modules/.bin/tsx e2e/agent-runtime/run.ts${process.argv.slice(2).length ? ` ${process.argv.slice(2).join(' ')}` : ''}`,
        node: process.version,
        started: new Date(started).toISOString(),
        elapsedMs: Date.now() - started,
        selected: selected.map((c) => c.id),
        hashes,
        totals: Object.fromEntries(['PASS', 'RED', 'HARNESS_ERROR'].map((s) => [s, results.filter((r) => r.status === s).length])),
        results,
        project: stack.project,
        serverPids: stack.pids,
        cleanupDone,
        dataAbsent: !fs.existsSync(DATA),
      },
      null,
      2,
    ) + '\n',
  );
}

async function captureBaseline() {
  const sim = new Simulator();
  const baseline = new Gate(stack, sim, folder);
  await baseline.db.connect();

  try {
    Object.assign(baseline, { admin: gate.admin, member: gate.member, owner: gate.owner, spaceAdmin: gate.spaceAdmin, space: gate.space, page: gate.page });
    const ask = await cursorDefinitions(baseline, 'ask');
    const agent = await cursorDefinitions(baseline, 'agent');
    const pub = await gate.site();
    const file = path.join(folder, 'cursor-public.jsonl');
    await clearSharedCursorKeys(baseline, pub.slug);
    await baseline.select('cursor');
    await stack.restart({ BEDROCK_GATE_CURSOR_RECEIPT: file });
    let publicTools;

    try {
      const run = await gate.publicStart(pub.slug);
      await gate.publicFinish(pub.slug, run);

      const rows = fs
        .readFileSync(file, 'utf8')
        .trim()
        .split('\n')
        .map((line) => object(JSON.parse(line)));

      publicTools = definitionsSchema.parse(rows.at(-1)?.definitions);
      assert.ok(publicTools.some((t) => t.name === 'sotai_read_page'));
    } finally {
      await stack.restart();
      await baseline.select('off');
    }

    const normalize = (items: typeof ask) => [...items].map(({ name, inputSchema }) => ({ name, inputSchema })).sort((a, b) => a.name.localeCompare(b.name));
    fs.writeFileSync(
      path.join(import.meta.dirname, 'tool-contract.json'),
      JSON.stringify(
        {
          source,
          origin: 'Real baseline Cursor adapter with local SDK fixture; context, discovery and MCP remain real.',
          ask: normalize(ask),
          agent: normalize(agent),
          public: normalize(publicTools),
        },
        null,
        2,
      ) + '\n',
    );
    results.push({ id: 'TOOL-CONTRACT', name: 'capture real baseline tools and schemas', status: 'PASS', elapsedMs: 0 });
  } finally {
    await baseline.db.end();
  }
}

let cleanupPromise: Promise<void> | undefined;

async function cleanup() {
  return (cleanupPromise ??= (async () => {
    const operations = [
      async () => {
        if (dbOpen) await gate.reset();
      },
      () => stack.stop(),
      () => gate.db.end(),
      async () => {
        if (fakeOpen) await fake.close();
      },
      () => stack.close(),
    ];

    for (const operation of operations)
      try {
        await operation();
      } catch (error) {
        results.push({ id: 'CLEANUP', name: 'owned resources', status: 'HARNESS_ERROR', error: redact(String(error)), elapsedMs: 0 });
      }

    cleanupDone = !results.some((r) => r.id === 'CLEANUP');
  })());
}

async function interrupt(reason: string) {
  results.push({ id: 'INTERRUPTED', name: reason, status: 'HARNESS_ERROR', elapsedMs: Date.now() - started });
  await cleanup();
  report();
  process.exit(1);
}

const budget = setTimeout(() => {
  void interrupt('30-minute gate deadline');
}, 30 * 60000);

budget.unref();

for (const signal of ['SIGTERM', 'SIGINT'] satisfies NodeJS.Signals[])
  process.once(signal, () => {
    void interrupt(signal);
  });

try {
  const control = await selfCheck();
  gate.save('fixture-self-check.json', control);
  results.push({
    id: 'FIXTURE',
    name: 'signed grants, fake service, MCP forwarding, fragments, malformed output and abort controls',
    status: 'PASS',
    elapsedMs: Date.now() - started,
  });
  await stack.open();
  await fake.open();
  fakeOpen = true;
  await gate.setup();
  dbOpen = true;

  if (values['capture-tools']) await captureBaseline();
  else
    for (const test of selected) {
      const begin = Date.now();

      let status: 'PASS' | 'RED' | 'HARNESS_ERROR' = 'PASS',
        error: string | undefined;

      console.log(`START ${test.id}`);

      try {
        if (!test.fresh && !independent.has(test.id.split('.')[0])) await gate.select();
        await test.run();
        assert.deepEqual(fake.errors, [], 'fake service processing errors');
      } catch (caught) {
        status =
          caught instanceof HarnessError
            ? 'HARNESS_ERROR'
            : caught instanceof assert.AssertionError || caught instanceof z.ZodError || (caught instanceof Error && caught.name === 'TimeoutError')
              ? 'RED'
              : 'HARNESS_ERROR';
        error = redact(String(caught));
      }

      gate.save(`${test.id}-service.json`, fake.receipt());
      gate.save(`${test.id}-other-http.json`, fake.receipt(fake.otherRequests));
      gate.save(`${test.id}-egress.json`, { external: gate.egress(), legacyImports: gate.legacyImports() });
      results.push({ id: test.id, name: test.name, status, error, elapsedMs: Date.now() - begin });
      console.log(`${status} ${test.id}: ${error?.split('\n')[0] ?? test.name}`);
      report();
      await gate.reset();
      await gate.select('off');
    }
} catch (caught) {
  results.push({
    id: 'SETUP',
    name: 'disposable stack and real fixtures',
    status: 'HARNESS_ERROR',
    error: redact(String(caught)),
    elapsedMs: Date.now() - started,
  });

  for (const test of selected.filter((test) => !results.some((r) => r.id === test.id)))
    results.push({ id: test.id, name: test.name, status: 'HARNESS_ERROR', error: 'setup did not complete', elapsedMs: 0 });
} finally {
  clearTimeout(budget);
  await cleanup();
  report();
}

console.log(`Receipt: ${path.join(folder, 'results.json')}`);

process.exitCode = results.every((r) => r.status === 'PASS') ? 0 : 1;
