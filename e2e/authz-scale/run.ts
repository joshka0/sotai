// Scale gate (FAILURE-LIST.md P1-P5). Builds one space with 5,000 pages
// through the real create route and measures create and read latency.
// Thresholds are fixed; see README.md.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { ROOT, Stack, redact, type Ports } from '../authz-sockets/stack.ts';

const folder = path.join(ROOT, 'e2e/authz-scale');

const artifacts = path.join(folder, 'artifacts');

const TARGET = Number(process.env.AUTHZ_SCALE_PAGES ?? 5000);

const FOLDERS = 50;

const READS = 300;

const WINDOW = 100;

const BUDGET_MS = Number(process.env.AUTHZ_SCALE_BUDGET_MS ?? 15 * 60_000);

const CREATE_P95_MS = 200;

const READ_P95_MS = 50;

const CHECKPOINTS = [1000, 2500, 5000].filter((n) => n <= TARGET);

const ports: Ports = {
  server: Number(process.env.AUTHZ_SCALE_SERVER_PORT ?? 4991),
  postgres: Number(process.env.AUTHZ_SCALE_PG_PORT ?? 5591),
  redis: Number(process.env.AUTHZ_SCALE_REDIS_PORT ?? 6491),
};

class Budget extends Error {}

const started = new Date().toISOString();

const source = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();

fs.mkdirSync(artifacts, { recursive: true });

const stack = new Stack(path.join(artifacts, 'server.txt'), ports);

let deadline = Infinity;

async function call(route: string, method: string, body: unknown, cookie: string) {
  const left = deadline - Date.now();

  if (left <= 0) throw new Budget('budget spent');
  const headers: Record<string, string> = { Origin: stack.base, Cookie: cookie, Accept: 'application/json' };

  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const t0 = performance.now();
  let r: Response;

  try {
    r = await fetch(new URL(route, stack.base), { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(Math.min(left, 60_000)) });
  } catch (error) {
    if (Date.now() >= deadline) throw new Budget('budget spent during a request');
    throw error;
  }

  const text = await r.text();
  const ms = performance.now() - t0;
  let json: any = null;

  try { json = JSON.parse(text); } catch { /* not JSON */ }

  return { status: r.status, json, text: text.slice(0, 200), ms };
}

function ok(r: { status: number; text: string }, label: string) {
  assert.ok(r.status >= 200 && r.status < 300, `P3: ${label} answered ${r.status} ${r.text}`);
}

function cookieOf(res: Response) { return res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; '); }

async function signIn(route: string, body: object) {
  const r = await fetch(new URL(route, stack.base), { method: 'POST', headers: { Origin: stack.base, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  assert.ok(r.ok, `${route} answered ${r.status}`);

  return cookieOf(r);
}

const PASSWORD = 'Scale-gate-local-password-904!';

async function invite(adminCookie: string, email: string) {
  const inv = await call('/api/invites', 'POST', { email, grants: [] }, adminCookie);
  ok(inv, 'invite');
  const token = new URL(inv.json.url, stack.base).pathname.split('/').at(-1);
  const cookie = await signIn(`/api/invite/${token}/accept`, { email, password: PASSWORD, name: email });
  const s = await call('/api/auth/get-session', 'GET', undefined, cookie);

  return { id: s.json.user.id as string, cookie };
}

const pct = (xs: number[], p: number) => {
  const s = [...xs].sort((a, b) => a - b);

  return s.length ? s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)] : NaN;
};

const stats = (xs: number[]) => ({ n: xs.length, p50: +pct(xs, 50).toFixed(1), p95: +pct(xs, 95).toFixed(1), max: +Math.max(...xs).toFixed(1) });

const createMs: number[] = [];

const readMs: number[] = [];

const nodeMs: number[] = [];

const SAMPLE_EVERY = 500;

const SAMPLE = 30;

let sampling: { pages: number; pr: number[]; nr: number[] } | undefined;

const results: any = { started, source, target: TARGET, folders: FOLDERS, thresholds: { createP95Ms: CREATE_P95_MS, readP95Ms: READ_P95_MS, budgetMs: BUDGET_MS }, route: 'POST /api/pages {parent, title} as the space manager', windows: {}, curve: [], readCurve: [], reads: null, nodeReads: null, control: null, reached: 0, failures: [] as string[], load: { start: os.loadavg(), end: [] as number[] }, cpus: os.cpus().length };

let code = 1;

let measureStart = 0;

try {
  await stack.open();
  results.serverStartMs = stack.startupMs;
  measureStart = Date.now();
  deadline = measureStart + BUDGET_MS;
  const admin = await signIn('/api/auth/sign-up/email', { email: 'bootstrap@example.com', password: PASSWORD, name: 'Scale Admin' });
  const space = await call('/api/spaces', 'POST', { name: 'Scale space' }, admin);
  ok(space, 'create space');
  const viewer = await invite(admin, 'viewer@example.com');
  const outsider = await invite(admin, 'outsider@example.com');
  ok(await call(`/api/nodes/${space.json.id}/grants/user/${viewer.id}`, 'PUT', { role: 'viewer' }, admin), 'grant viewer');
  const folders: string[] = [];

  for (let i = 0; i < FOLDERS; i++) {
    const f = await call('/api/folders', 'POST', { parent: space.json.id, name: `folder-${i}` }, admin);
    ok(f, 'create folder');
    folders.push(f.json.id);
  }

  const pages: string[] = [];
  const pick = () => pages[Math.floor(Math.random() * pages.length)];

  for (let i = 1; i <= TARGET; i++) {
    const r = await call('/api/pages', 'POST', { parent: folders[i % FOLDERS], title: `Page ${i}` }, admin);
    ok(r, `create page ${i}`);
    pages.push(r.json.id);
    createMs.push(r.ms);
    results.reached = i;

    if (i % 250 === 0) {
      results.curve.push({ pages: i, ...stats(createMs.slice(-250)), elapsedS: Math.round((Date.now() - measureStart) / 1000) });
      console.log(`scale: ${i} pages, last 250 creates p50 ${pct(createMs.slice(-250), 50).toFixed(0)} ms p95 ${pct(createMs.slice(-250), 95).toFixed(0)} ms`);
    }

    if (CHECKPOINTS.includes(i)) results.windows[i] = stats(createMs.slice(-WINDOW));

    if (i % SAMPLE_EVERY === 0 && i < TARGET) {
      // A small read sample along the way, so a run that stops early still has read numbers.
      const pr: number[] = [], nr: number[] = [];
      sampling = { pages: i, pr, nr };

      for (let k = 0; k < SAMPLE; k++) {
        const id = pick();
        const r = await call(`/api/pages/${id}`, 'GET', undefined, viewer.cookie); ok(r, 'sample page read'); pr.push(r.ms);
        const n = await call(`/api/nodes/${id}`, 'GET', undefined, viewer.cookie); ok(n, 'sample node read'); nr.push(n.ms);
      }

      results.readCurve.push({ pages: i, page: stats(pr), node: stats(nr) });
      sampling = undefined;
    }
  }

  const control = await call(`/api/pages/${pages[0]}`, 'GET', undefined, outsider.cookie);
  results.control = control.status;

  if (control.status !== 404) results.failures.push(`P5: a user without a grant read a page (status ${control.status})`);

  for (let i = 0; i < 20; i++) ok(await call(`/api/pages/${pick()}`, 'GET', undefined, viewer.cookie), 'warm-up read');

  for (let i = 0; i < READS; i++) {
    const id = pick();
    const r = await call(`/api/pages/${id}`, 'GET', undefined, viewer.cookie);
    ok(r, 'page read');
    readMs.push(r.ms);
    const n = await call(`/api/nodes/${id}`, 'GET', undefined, viewer.cookie);
    ok(n, 'node read');
    nodeMs.push(n.ms);
  }

  results.reads = stats(readMs);
  results.nodeReads = stats(nodeMs);
  const last = results.windows[TARGET];

  if (TARGET !== 5000) results.failures.push(`the run used ${TARGET} pages, not 5,000 (AUTHZ_SCALE_PAGES); thresholds are not judged`);

  if (last && last.p95 >= CREATE_P95_MS) results.failures.push(`P1: create p95 ${last.p95} ms at ${TARGET} pages (threshold < ${CREATE_P95_MS} ms)`);

  if (results.reads.p95 >= READ_P95_MS) results.failures.push(`P2: page read p95 ${results.reads.p95} ms at ${TARGET} pages (threshold < ${READ_P95_MS} ms)`);
  code = results.failures.length ? 1 : 0;
} catch (error) {
  if (error instanceof Budget) results.failures.push(`P4: the ${BUDGET_MS / 60_000}-minute budget ran out at ${results.reached} pages${readMs.length ? `, after ${readMs.length} of ${READS} final reads` : ''}`);
  else results.failures.push(redact(String(error)));

  if (readMs.length) { results.reads = stats(readMs); results.nodeReads = stats(nodeMs); results.partialReads = readMs.length < READS; }

  for (const n of CHECKPOINTS) if (!results.windows[n] && createMs.length >= WINDOW && results.reached >= n) results.windows[n] = stats(createMs.slice(n - WINDOW, n));

  if (sampling?.pr.length) results.readCurve.push({ pages: sampling.pages, partial: sampling.pr.length, page: stats(sampling.pr), node: sampling.nr.length ? stats(sampling.nr) : null });

  if (createMs.length) results.lastWindow = { endsAt: results.reached, ...stats(createMs.slice(-WINDOW)) };
  code = 1;
} finally {
  results.elapsedS = measureStart ? Math.round((Date.now() - measureStart) / 1000) : 0;
  results.load.end = os.loadavg();

  try { await stack.close(); } catch (error) { results.failures.push(`cleanup: ${String(error)}`); code = 1; }

  results.exitCode = code;
  fs.writeFileSync(path.join(artifacts, 'results.json'), JSON.stringify(results, null, 2) + '\n');
  const w = (n: number) => results.windows[n] ? `p50 ${results.windows[n].p50} ms, p95 ${results.windows[n].p95} ms, max ${results.windows[n].max} ms` : 'not reached';

  const lines = [
    '# Authorization scale gate', '',
    `Run: ${started}. Source under test: \`${source}\`. Command: \`npm run gate:authz-scale\`.`, '',
    `Result: ${code === 0 ? 'PASS' : 'FAIL'}. Pages reached: ${results.reached} of ${TARGET}. Measured time: ${results.elapsedS} s of ${BUDGET_MS / 1000} s.`, '',
    `Machine: ${results.cpus} CPUs, load average ${results.load.start.map((x: number) => x.toFixed(1)).join(' / ')} at start and ${results.load.end.map((x: number) => x.toFixed(1)).join(' / ')} at end. Other agents share this machine.`, '',
    '| Measure | Value | Threshold |', '|---|---|---|',
    ...CHECKPOINTS.map((n) => `| Create, last ${WINDOW} before ${n} pages | ${w(n)} | ${n === 5000 ? `p95 < ${CREATE_P95_MS} ms` : 'none'} |`),
    ...(results.lastWindow ? [`| Create, last ${WINDOW} before the stop at ${results.lastWindow.endsAt} pages | p50 ${results.lastWindow.p50} ms, p95 ${results.lastWindow.p95} ms, max ${results.lastWindow.max} ms | none |`] : []),
    `| \`GET /api/pages/:id\` by a viewer, ${results.reads?.n ?? READS} reads at ${results.reached} pages | ${results.reads ? `p50 ${results.reads.p50} ms, p95 ${results.reads.p95} ms, max ${results.reads.max} ms` : 'not reached'} | p95 < ${READ_P95_MS} ms |`,
    `| \`GET /api/nodes/:id\` by a viewer, ${results.nodeReads?.n ?? READS} reads at ${results.reached} pages | ${results.nodeReads ? `p50 ${results.nodeReads.p50} ms, p95 ${results.nodeReads.p95} ms, max ${results.nodeReads.max} ms` : 'not reached'} | none |`,
    `| Control: outsider reads a page | ${results.control ?? 'not reached'} | 404 |`, '',
    'Failures:', '', ...(results.failures.length ? results.failures.map((f: string) => `- ${f}`) : ['- none']), '',
    'Create curve (each row: the 250 creates that end at that size):', '',
    '| Pages | p50 ms | p95 ms | max ms | Elapsed s |', '|---:|---:|---:|---:|---:|',
    ...results.curve.map((c: any) => `| ${c.pages} | ${c.p50} | ${c.p95} | ${c.max} | ${c.elapsedS} |`), '',
    `Read samples (${SAMPLE} reads of each route by the viewer every ${SAMPLE_EVERY} pages):`, '',
    '| Pages | page p50 ms | page p95 ms | node p50 ms | node p95 ms |', '|---:|---:|---:|---:|---:|',
    ...results.readCurve.map((c: any) => `| ${c.pages}${c.partial ? ` (${c.partial} reads, cut by the budget)` : ''} | ${c.page.p50} | ${c.page.p95} | ${c.node?.p50 ?? '-'} | ${c.node?.p95 ?? '-'} |`), '',
  ];

  fs.writeFileSync(path.join(folder, 'report.md'), lines.join('\n'));
  console.log(`gate:authz-scale ${code === 0 ? 'PASS' : 'FAIL'}: reached ${results.reached}/${TARGET} pages; ${results.failures.join('; ') || 'no failures'}`);
}

process.exitCode = code;
