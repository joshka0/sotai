// Scorecard of one or two builds, as one JSON document on stdout.
//
//   npm run score -- <build>            one build
//   npm run score -- <build> <build>    two builds and the change from the first to the second
//
// A build is a commit (any form `git rev-parse` reads: HEAD, a branch, a sha) or the `version` of a
// workload record (`<sha12>-dirty` for a run with uncommitted changes).
//
// Sources:
//   - workload records, e2e/workload/out/*/run.json (npm run workload);
//   - the spans of those runs in Maple, read with read-only SQL at MAPLE_URL (default: the OTLP endpoint);
//   - gate receipts, e2e/<gate>/{out,artifacts}/*/results.json, whose `source` is the commit.
//
// A percentile from fewer than MIN_SAMPLES samples is reported with `comparable: false` (FAILURE-LIST S3).

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

const MIN_SAMPLES = 20;

const NAMESPACE = 'sotai-workload';

const maple = (process.env.MAPLE_URL ?? process.env.OTEL_EXPORTER_OTLP_ENDPOINT ?? '').trim().replace(/\/+$/, '');

function fail(message: string): never {
  process.stderr.write(`score: ${message}\n`);
  process.exit(2);
}

const args = process.argv.slice(2);

if (args.length < 1 || args.length > 2) fail('give one or two builds: npm run score -- <build> [<build>]');

interface Build {
  version: string;
  sha: string;
}

function resolve(arg: string): Build {
  if (/^[0-9a-f]{12}-dirty$/.test(arg)) return { version: arg, sha: arg.slice(0, 12) };

  try {
    const sha = execFileSync('git', ['rev-parse', '--verify', `${arg}^{commit}`], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();

    return { version: sha.slice(0, 12), sha };
  } catch {
    fail(`"${arg}" is neither a commit nor a <sha12>-dirty version`);
  }
}

function readJson(file: string): any {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return undefined;
  }
}

function workloadRecords(build: Build) {
  const dir = path.join(ROOT, 'e2e/workload/out');

  if (!fs.existsSync(dir)) return [];

  return fs
    .readdirSync(dir)
    .map((stamp) => readJson(path.join(dir, stamp, 'run.json')))
    .filter((r) => r?.kind === 'workload' && r.version === build.version);
}

function gateReceipts(build: Build) {
  if (build.version.endsWith('-dirty')) return {};
  const gates: Record<string, Array<{ started: string; totals: unknown }>> = {};
  const e2e = path.join(ROOT, 'e2e');

  for (const gate of fs.readdirSync(e2e)) {
    for (const sub of ['out', 'artifacts']) {
      const dir = path.join(e2e, gate, sub);

      if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) continue;

      for (const stamp of fs.readdirSync(dir)) {
        const receipt = readJson(path.join(dir, stamp, 'results.json'));

        if (typeof receipt?.source !== 'string' || receipt.source !== build.sha) continue;
        (gates[gate] ??= []).push({ started: receipt.started, totals: receipt.totals });
      }
    }
  }

  return gates;
}

async function query(sql: string): Promise<any[]> {
  let response: Response;

  try {
    response = await fetch(`${maple}/local/query`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sql }),
      signal: AbortSignal.timeout(30_000),
    });
  } catch (error) {
    fail(`Maple at MAPLE_URL=${maple || '<unset>'} is unreachable (${error instanceof Error ? error.message : String(error)})`);
  }

  if (!response.ok) fail(`Maple at MAPLE_URL=${maple} answered ${response.status}: ${(await response.text()).slice(0, 200)}`);

  return (await response.json()) as any[];
}

const quote = (text: string) => `'${text.replace(/[\\']/g, (c) => `\\${c}`)}'`;

/** Per route: requests, server errors, latency percentiles, and database statements per request, from the runs' spans. */
async function routes(build: Build, runIds: string[]) {
  if (!maple || runIds.length === 0) return undefined;
  const scope = `ResourceAttributes['service.namespace'] = ${quote(NAMESPACE)} AND ResourceAttributes['service.version'] = ${quote(build.version)} AND ResourceAttributes['sotai.run.id'] IN (${runIds.map(quote).join(', ')})`;

  const rows = await query(`
    WITH roots AS (
      SELECT TraceId, concat(SpanAttributes['http.request.method'], ' ', SpanAttributes['http.route']) AS route, Duration,
             toUInt16OrZero(SpanAttributes['http.response.status_code']) AS status
        FROM traces WHERE ${scope} AND ScopeName = '@opentelemetry/instrumentation-http' AND SpanKind = 'Server' AND SpanAttributes['http.route'] != ''),
    statements AS (
      SELECT TraceId, count() AS n FROM traces WHERE ${scope} AND startsWith(SpanName, 'pg.query') GROUP BY TraceId)
    SELECT route, count() AS requests, countIf(status >= 500) AS serverErrors,
           round(quantile(0.5)(Duration) / 1e6, 2) AS p50Ms, round(quantile(0.95)(Duration) / 1e6, 2) AS p95Ms,
           round(avg(ifNull(statements.n, 0)), 2) AS statementsPerRequest
      FROM roots LEFT JOIN statements USING (TraceId)
     GROUP BY route ORDER BY route`);

  return Object.fromEntries(
    rows.map((r) => [
      r.route,
      {
        requests: Number(r.requests),
        serverErrors: Number(r.serverErrors),
        p50Ms: Number(r.p50Ms),
        p95Ms: Number(r.p95Ms),
        statementsPerRequest: Number(r.statementsPerRequest),
        comparable: Number(r.requests) >= MIN_SAMPLES,
      },
    ]),
  );
}

/** Client-side view merged over the build's runs: the latencies the caller saw, per operation. */
function operations(records: any[]) {
  const merged: Record<string, { count: number; errors: number; p95Ms: number[] }> = {};

  for (const r of records)
    for (const [name, op] of Object.entries<any>(r.operations ?? {})) {
      const row = (merged[name] ??= { count: 0, errors: 0, p95Ms: [] });
      row.count += op.count;
      row.errors += op.errors;

      if (op.p95Ms !== null) row.p95Ms.push(op.p95Ms);
    }

  return Object.fromEntries(
    Object.entries(merged).map(([name, row]) => [
      name,
      {
        count: row.count,
        errors: row.errors,
        // The median of the runs' p95: one noisy run does not move it.
        p95Ms: row.p95Ms.length ? [...row.p95Ms].sort((a, b) => a - b)[Math.floor(row.p95Ms.length / 2)] : null,
        comparable: row.count >= MIN_SAMPLES,
      },
    ]),
  );
}

async function card(build: Build) {
  const records = workloadRecords(build);
  const passed = records.filter((r) => r.status === 'PASS');
  const signals: Record<string, number> = {};

  for (const r of passed) for (const [k, v] of Object.entries<number>(r.signals ?? {})) signals[k] = (signals[k] ?? 0) + v;

  return {
    build: build.version,
    workload: {
      runs: records.length,
      passed: passed.length,
      iterations: passed.reduce((n, r) => n + r.iterations, 0),
      signals,
      operations: operations(passed),
    },
    routes: await routes(
      build,
      passed.filter((r) => r.spans?.exported).map((r) => r.runId),
    ),
    gates: gateReceipts(build),
  };
}

function change(a: any, b: any) {
  const out: Record<string, unknown> = {};

  for (const [route, rb] of Object.entries<any>(b.routes ?? {})) {
    const ra = a.routes?.[route];

    if (!ra) continue;
    out[route] = {
      p95Ms: +(rb.p95Ms - ra.p95Ms).toFixed(2),
      p95Ratio: ra.p95Ms ? +(rb.p95Ms / ra.p95Ms).toFixed(3) : null,
      statementsPerRequest: +(rb.statementsPerRequest - ra.statementsPerRequest).toFixed(2),
      comparable: ra.comparable && rb.comparable,
    };
  }

  return out;
}

const builds = args.map(resolve);

const cards = [];

for (const build of builds) cards.push(await card(build));

for (const c of cards)
  if (c.workload.runs === 0 && Object.keys(c.gates).length === 0)
    fail(`no workload record and no gate receipt for build ${c.build}; run npm run workload on it first`);

process.stdout.write(JSON.stringify({ minSamples: MIN_SAMPLES, cards, ...(cards.length === 2 ? { change: change(cards[0], cards[1]) } : {}) }, null, 2) + '\n');
