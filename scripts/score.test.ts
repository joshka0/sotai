/**
 * `npm run score` (FAILURE-LIST S1-S5). Each test runs the real scripts/score.ts as a child process, in a scratch
 * copy of the repository layout (the script reads `e2e/` relative to its own location), against fixture run.json
 * and results.json files and a fake Maple on 127.0.0.1. No real Maple is contacted: MAPLE_URL is always set
 * explicitly, or removed.
 *
 * The fake Maple stands in for ClickHouse: it reads the `ResourceAttributes[...]` conditions out of the SQL it
 * receives and returns the aggregate of the spans that satisfy them. A condition the script forgets to send
 * therefore lets foreign spans into the numbers, and the test sees it.
 */
import { execFile, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// Each case starts score.ts in a tsx child process, which takes seconds on a loaded machine.
vi.setConfig({ testTimeout: 60_000 });

const SCRIPT = path.resolve(import.meta.dirname, 'score.ts');

const TSX = path.resolve(import.meta.dirname, '../node_modules/.bin/tsx');

const NAMESPACE = 'sotai-workload';

const scratchDirs: string[] = [];

interface Scratch {
  dir: string;
  git: (...args: string[]) => string;
  commit: (message: string) => { sha: string; version: string };
}

/** A scratch repository with the script copied in, so that `import.meta.dirname/..` is the scratch root. */
function scratch(): Scratch {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sotai-score-'));
  scratchDirs.push(dir);
  fs.mkdirSync(path.join(dir, 'scripts'));
  fs.copyFileSync(SCRIPT, path.join(dir, 'scripts/score.ts'));
  fs.writeFileSync(path.join(dir, 'package.json'), '{ "type": "module" }\n'); // as in the repository: the script is an ES module

  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.com', '-c', 'commit.gpgsign=false', ...args], {
      cwd: dir,
      encoding: 'utf8',
      env: { PATH: process.env.PATH, HOME: dir, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' },
    }).trim();

  git('init', '--quiet');

  return {
    dir,
    git,
    commit(message) {
      git('commit', '--quiet', '--allow-empty', '-m', message);
      const sha = git('rev-parse', 'HEAD');

      return { sha, version: sha.slice(0, 12) };
    },
  };
}

interface Operation {
  count: number;
  errors?: number;
  p95Ms?: number | null;
}

/** A run.json as e2e/workload/run.ts writes it. */
function writeRun(s: Scratch, stamp: string, run: { version: string; runId: string; status?: 'PASS' | 'FAIL'; exported?: boolean; operations: Record<string, Operation> }) {
  const folder = path.join(s.dir, 'e2e/workload/out', stamp);
  fs.mkdirSync(folder, { recursive: true });

  const operations = Object.fromEntries(
    Object.entries(run.operations).map(([name, op]) => [name, { count: op.count, errors: op.errors ?? 0, statuses: { 200: op.count }, p50Ms: 5, p95Ms: op.p95Ms === undefined ? 20 : op.p95Ms, maxMs: 40 }]),
  );

  const record = {
    schema: 1,
    kind: 'workload',
    status: run.status ?? 'PASS',
    sha: run.version.slice(0, 12),
    dirty: run.version.endsWith('-dirty'),
    version: run.version,
    runId: run.runId,
    command: 'npm run workload -- --iterations=40',
    iterations: 40,
    started: '2026-11-02T10:00:00.000Z',
    elapsedMs: 61000,
    spans: run.exported === false ? { exported: false } : { exported: true, serviceNamespace: NAMESPACE, serviceVersion: run.version, runId: run.runId },
    cleanupDone: true,
    signals: { saveIndexPending: 0 },
    operations,
  };

  fs.writeFileSync(path.join(folder, 'run.json'), JSON.stringify(record, null, 2));
}

function writeGate(s: Scratch, gate: string, sub: 'out' | 'artifacts', stamp: string, source: string, totals: Record<string, number>) {
  const folder = path.join(s.dir, 'e2e', gate, sub, stamp);
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, 'results.json'), JSON.stringify({ source, started: '2026-11-02T09:00:00.000Z', totals }));
}

interface Result {
  code: number | null;
  stdout: string;
  stderr: string;
}

function score(s: Scratch, args: string[], env: Record<string, string> = {}): Promise<Result> {
  return new Promise((resolve) => {
    // An explicit environment: nothing of the developer's MAPLE_URL or OTLP endpoint leaks in.
    execFile(TSX, [path.join(s.dir, 'scripts/score.ts'), ...args], { cwd: s.dir, env: { PATH: process.env.PATH, HOME: s.dir, ...env }, timeout: 60_000 }, (error, stdout, stderr) => {
      resolve({ code: error ? ((error as { code?: number }).code ?? 1) : 0, stdout, stderr });
    });
  });
}

/** A span of the fake Maple: the resource it came from and a root server span's outcome. */
interface FakeSpan {
  namespace: string;
  version: string;
  runId: string;
  route: string;
  status: number;
  ms: number;
  statements: number;
}

interface FakeMaple {
  url: string;
  queries: string[];
  close: () => Promise<void>;
}

function quantile(sorted: number[], q: number): number {
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1))];
}

async function fakeMaple(spans: FakeSpan[]): Promise<FakeMaple> {
  const queries: string[] = [];

  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      if (req.method !== 'POST' || req.url !== '/local/query') {
        res.statusCode = 404;
        res.end('not found');

        return;
      }

      const sql: string = JSON.parse(Buffer.concat(chunks).toString('utf8')).sql;
      queries.push(sql);
      const equals = (key: string) => new RegExp(`ResourceAttributes\\['${key.replaceAll('.', '\\.')}'\\] = '([^']*)'`).exec(sql)?.[1];
      const namespace = equals('service.namespace');
      const version = equals('service.version');
      const runIds = /ResourceAttributes\['sotai\.run\.id'\] IN \(([^)]*)\)/.exec(sql)?.[1]?.split(',').map((x) => x.trim().replace(/^'|'$/g, ''));
      const matching = spans.filter((s) => (namespace === undefined || s.namespace === namespace) && (version === undefined || s.version === version) && (runIds === undefined || runIds.includes(s.runId)));
      const byRoute = new Map<string, FakeSpan[]>();

      for (const s of matching) byRoute.set(s.route, [...(byRoute.get(s.route) ?? []), s]);

      const rows = [...byRoute.entries()].sort().map(([route, list]) => {
        const sorted = list.map((s) => s.ms).sort((a, b) => a - b);

        return {
          route,
          requests: list.length,
          serverErrors: list.filter((s) => s.status >= 500).length,
          p50Ms: quantile(sorted, 0.5),
          p95Ms: quantile(sorted, 0.95),
          statementsPerRequest: list.reduce((n, s) => n + s.statements, 0) / list.length,
        };
      });

      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify(rows));
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    queries,
    close: () => new Promise((resolve) => { server.closeAllConnections(); server.close(() => resolve()); }),
  };
}

const spans = (n: number, over: Partial<FakeSpan>): FakeSpan[] =>
  Array.from({ length: n }, () => ({ namespace: NAMESPACE, version: 'unset', runId: 'unset', route: 'GET /api/pages/:id', status: 200, ms: 12, statements: 3, ...over }));

const one = (text: string) => JSON.parse(text);

beforeAll(() => {
  expect(fs.existsSync(TSX), 'tsx must be installed').toBe(true);
});

afterAll(() => {
  for (const dir of scratchDirs) if (dir.startsWith(os.tmpdir())) fs.rmSync(dir, { recursive: true, force: true });
});

describe('what score prints (S1)', () => {
  it('prints one JSON document on stdout, and nothing else, for a commit that has a workload record', async () => {
    const s = scratch();
    const { sha, version } = s.commit('first build');
    writeRun(s, '1', { version, runId: 'run-a1', exported: false, operations: { 'page-save': { count: 40, p95Ms: 31.5 } } });
    const result = await score(s, [sha]);
    expect(result.code).toBe(0);
    const card = one(result.stdout).cards;
    expect(card).toHaveLength(1);
    expect(card[0].build).toBe(version);
    expect(card[0].workload).toMatchObject({ runs: 1, passed: 1, iterations: 40 });
    expect(card[0].workload.operations['page-save']).toMatchObject({ count: 40, p95Ms: 31.5 });
    expect(result.stdout.trimEnd().split('\n').filter((l) => l === '{').length, 'one document').toBe(1);
  });

  it('exits non-zero with a message on stderr and no JSON when it found no data for the commit', async () => {
    const s = scratch();
    const first = s.commit('with a record');
    const other = s.commit('without any');
    writeRun(s, '1', { version: first.version, runId: 'run-a1', exported: false, operations: { 'page-save': { count: 40 } } });
    const result = await score(s, [other.sha]);
    expect(result.code).not.toBe(0);
    expect(result.stdout).toBe('');
    expect(result.stderr).toContain(other.version);
  });

  it.each([
    ['no build', []],
    ['three builds', ['a', 'b', 'c']],
    ['a name that is no commit', ['no-such-branch']],
  ])('refuses %s with one line on stderr and no stdout', async (_name, args) => {
    const s = scratch();
    s.commit('only commit');
    const result = await score(s, args);
    expect(result.code).not.toBe(0);
    expect(result.stdout).toBe('');
    expect(result.stderr.trim().split('\n')).toHaveLength(1);
  });
});

describe('what score counts', () => {
  it('uses the spans of the passed runs of the build, in the workload namespace, and nothing else (S2)', async () => {
    const s = scratch();
    const a = 'aaaaaaaaaaaa-dirty';
    const b = 'bbbbbbbbbbbb-dirty';
    writeRun(s, '1', { version: a, runId: 'run-a1', operations: { 'page-read': { count: 40 } } });
    writeRun(s, '2', { version: b, runId: 'run-b1', operations: { 'page-read': { count: 40 } } });

    // The decoys all take 900 ms: any one of them in a metric moves its p95 away from 12 or 30 ms.
    const decoys = [
      ...spans(30, { version: a, runId: 'run-a1', namespace: 'sotai', ms: 900 }),
      ...spans(30, { version: a, runId: 'run-other', ms: 900 }),
      ...spans(30, { version: 'cccccccccccc-dirty', runId: 'run-a1', ms: 900 }),
      ...spans(30, { version: b, runId: 'run-a1', ms: 900 }),
    ];

    const maple = await fakeMaple([...spans(25, { version: a, runId: 'run-a1', ms: 12 }), ...spans(22, { version: b, runId: 'run-b1', ms: 30, statements: 5 }), ...decoys]);

    try {
      const result = await score(s, [a, b], { MAPLE_URL: maple.url });
      expect(result.code, result.stderr).toBe(0);
      const out = one(result.stdout);
      expect(out.cards.map((c: { build: string }) => c.build)).toEqual([a, b]);
      expect(out.cards[0].routes['GET /api/pages/:id']).toMatchObject({ requests: 25, p50Ms: 12, p95Ms: 12, statementsPerRequest: 3 });
      expect(out.cards[1].routes['GET /api/pages/:id']).toMatchObject({ requests: 22, p50Ms: 30, p95Ms: 30, statementsPerRequest: 5 });
      expect(out.change['GET /api/pages/:id']).toMatchObject({ p95Ms: 18, statementsPerRequest: 2 });
    } finally {
      await maple.close();
    }
  });

  it('counts only the workload records of the build in the operation totals (S2)', async () => {
    const s = scratch();
    const a = 'aaaaaaaaaaaa-dirty';
    writeRun(s, '1', { version: a, runId: 'run-a1', exported: false, operations: { 'page-read': { count: 40, errors: 0 } } });
    writeRun(s, '2', { version: a, runId: 'run-a2', exported: false, operations: { 'page-read': { count: 40, errors: 0 } } });
    writeRun(s, '3', { version: 'bbbbbbbbbbbb-dirty', runId: 'run-b1', exported: false, operations: { 'page-read': { count: 777, errors: 9 } } });
    writeRun(s, '4', { version: a, runId: 'run-a3', status: 'FAIL', exported: false, operations: { 'page-read': { count: 5, errors: 5 } } });
    const out = one((await score(s, [a])).stdout).cards[0].workload;
    expect(out).toMatchObject({ runs: 3, passed: 2, iterations: 80 });
    expect(out.operations['page-read']).toMatchObject({ count: 80, errors: 0 });
  });

  it('marks a percentile from fewer samples than the minimum as not comparable (S3)', async () => {
    const s = scratch();
    const a = 'aaaaaaaaaaaa-dirty';
    writeRun(s, '1', { version: a, runId: 'run-a1', operations: { 'page-save': { count: 19 }, 'page-read': { count: 20 } } });

    const maple = await fakeMaple([
      ...spans(19, { version: a, runId: 'run-a1', route: 'PUT /api/pages/:id' }),
      ...spans(20, { version: a, runId: 'run-a1', route: 'GET /api/pages/:id' }),
    ]);

    try {
      const out = one((await score(s, [a], { MAPLE_URL: maple.url })).stdout);
      expect(out.minSamples).toBe(20);
      expect(out.cards[0].workload.operations['page-save'].comparable).toBe(false);
      expect(out.cards[0].workload.operations['page-read'].comparable).toBe(true);
      expect(out.cards[0].routes['PUT /api/pages/:id'].comparable).toBe(false);
      expect(out.cards[0].routes['GET /api/pages/:id'].comparable).toBe(true);
    } finally {
      await maple.close();
    }
  });

  it('marks the change of a route not comparable when either side has too few samples (S3)', async () => {
    const s = scratch();
    const a = 'aaaaaaaaaaaa-dirty';
    const b = 'bbbbbbbbbbbb-dirty';
    writeRun(s, '1', { version: a, runId: 'run-a1', operations: { 'page-read': { count: 40 } } });
    writeRun(s, '2', { version: b, runId: 'run-b1', operations: { 'page-read': { count: 40 } } });
    const maple = await fakeMaple([...spans(40, { version: a, runId: 'run-a1' }), ...spans(8, { version: b, runId: 'run-b1', ms: 50 })]);

    try {
      const out = one((await score(s, [a, b], { MAPLE_URL: maple.url })).stdout);
      expect(out.change['GET /api/pages/:id'].comparable).toBe(false);
    } finally {
      await maple.close();
    }
  });
});

describe('an unreachable Maple (S4)', () => {
  async function closedPort(): Promise<number> {
    const probe = net.createServer();
    await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve));
    const { port } = probe.address() as AddressInfo;
    await new Promise((resolve) => probe.close(resolve));

    return port;
  }

  it('prints one line that names MAPLE_URL, no stack trace and no JSON, for a closed port', async () => {
    const s = scratch();
    const a = 'aaaaaaaaaaaa-dirty';
    writeRun(s, '1', { version: a, runId: 'run-a1', operations: { 'page-read': { count: 40 } } });
    const result = await score(s, [a], { MAPLE_URL: `http://127.0.0.1:${await closedPort()}` });
    expect(result.code).not.toBe(0);
    expect(result.stdout).toBe('');
    expect(result.stderr.trim().split('\n')).toHaveLength(1);
    expect(result.stderr).toContain('MAPLE_URL');
    expect(result.stderr).not.toMatch(/\n\s+at |node:internal|TypeError|Error:/);
  });

  it('prints one line that names MAPLE_URL when Maple answers with a server error', async () => {
    const s = scratch();
    const a = 'aaaaaaaaaaaa-dirty';
    writeRun(s, '1', { version: a, runId: 'run-a1', operations: { 'page-read': { count: 40 } } });

    const broken = http.createServer((_req, res) => {
      res.statusCode = 503;
      res.end('maintenance');
    });

    await new Promise<void>((resolve) => broken.listen(0, '127.0.0.1', resolve));

    try {
      const result = await score(s, [a], { MAPLE_URL: `http://127.0.0.1:${(broken.address() as AddressInfo).port}` });
      expect(result.code).not.toBe(0);
      expect(result.stdout).toBe('');
      expect(result.stderr.trim().split('\n')).toHaveLength(1);
      expect(result.stderr).toContain('MAPLE_URL');
    } finally {
      broken.closeAllConnections();
      await new Promise((resolve) => broken.close(resolve));
    }
  });
});

describe('gate receipts (S5)', () => {
  it('lists the results.json of the commit, from out/ and artifacts/, and none of another commit', async () => {
    const s = scratch();
    const first = s.commit('first build');
    const second = s.commit('second build');
    writeGate(s, 'authz', 'out', '100', first.sha, { passed: 12, failed: 0 });
    writeGate(s, 'authz', 'artifacts', '101', first.sha, { passed: 13, failed: 1 });
    writeGate(s, 'authz', 'out', '102', second.sha, { passed: 99, failed: 0 });
    writeGate(s, 'entra', 'out', '103', first.sha, { passed: 4, failed: 0 });
    writeGate(s, 'scim', 'out', '104', second.sha, { passed: 7, failed: 0 });

    const a = await score(s, [first.sha]);
    expect(a.code, a.stderr).toBe(0);
    const gates = one(a.stdout).cards[0].gates;
    expect(Object.keys(gates).sort()).toEqual(['authz', 'entra']);
    expect(gates.authz.map((g: { totals: unknown }) => g.totals)).toEqual(expect.arrayContaining([{ passed: 12, failed: 0 }, { passed: 13, failed: 1 }]));
    expect(gates.authz).toHaveLength(2);
    expect(gates.entra).toHaveLength(1);

    const b = one((await score(s, [second.sha])).stdout).cards[0].gates;
    expect(Object.keys(b).sort()).toEqual(['authz', 'scim']);
    expect(b.authz).toHaveLength(1);
    expect(b.authz[0].totals).toEqual({ passed: 99, failed: 0 });
  });

  it('counts a gate receipt as data: a commit with receipts and no workload record is scored', async () => {
    const s = scratch();
    const only = s.commit('only build');
    writeGate(s, 'authz', 'out', '100', only.sha, { passed: 12, failed: 0 });
    const result = await score(s, [only.sha]);
    expect(result.code, result.stderr).toBe(0);
    expect(one(result.stdout).cards[0].workload.runs).toBe(0);
  });

  it('ignores a receipt whose source is another commit, so that commit alone has no data', async () => {
    const s = scratch();
    const first = s.commit('first build');
    const second = s.commit('second build');
    writeGate(s, 'authz', 'out', '100', first.sha, { passed: 12, failed: 0 });
    const result = await score(s, [second.sha]);
    expect(result.code).not.toBe(0);
    expect(result.stdout).toBe('');
  });
});
