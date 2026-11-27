import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { parseArgs } from 'node:util';
import * as h from './harness.ts';
import { ROOT, redact } from './stack.ts';
import { cases } from './cases.ts';
import './versions-structure.ts';
import './structured.ts';
import './faults-import.ts';
import './regressions.ts';
import { stopCommand } from './regressions.ts';

const args = process.argv.slice(2);

const { values: { only, match, regressions = false } } = parseArgs({ args, options: { only: { type: 'string' }, match: { type: 'string' }, regressions: { type: 'boolean' } } });

if (only && !/^[BWDVSFIR][1-6]?(,[BWDVSFIR][1-6]?)*$/.test(only)) throw new Error('--only needs comma-separated items or groups');

if (match && !/^[a-zA-Z0-9-]+$/.test(match)) throw new Error('--match needs a word or hyphenated label');

const filters = only?.split(',');

if (filters?.some(filter => (filter[0] === 'R') !== regressions)) throw new Error('--regressions selects R items; omit it for content items. Do not mix the two invocations.');

const selected = cases.filter(c => (c.id[0] === 'R') === regressions && (!filters || filters.some(filter => c.id === filter || c.id[0] === filter)) && (!match || c.name.includes(match)));

if (!selected.length) throw new Error(`No scenarios match --only ${only ?? 'all'} and --match ${match ?? 'all'}`);

const ids = [...new Set([...fs.readFileSync(path.join(ROOT, 'e2e/content-store/FAILURE-LIST.md'), 'utf8').matchAll(/^\| ([BWDVSFIR]\d+) \|/gm)].map(m => m[1]))].filter(id => id !== 'I1' && id !== 'I2');

// The 2026-10-23 amendment removes I1 and I2; their original rows stay in the frozen list.
for (const id of ids) if (!cases.some(c => c.id === id)) throw new Error(`Failure-list item ${id} has no gate case`);

const started = new Date().toISOString();

const start = Date.now();

const source = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();

const productDiff = execFileSync('git', ['diff', 'HEAD', '--', 'server', 'web', 'shared', 'db'], { encoding: 'utf8' });

const command = `npm run gate:content-store${args.length ? ` -- ${args.join(' ')}` : ''}`;

const folder = path.join(ROOT, 'e2e/content-store');

fs.mkdirSync(path.join(folder, 'artifacts'), { recursive: true });

const gateHashes = Object.fromEntries(fs.readdirSync(folder).filter(name => /\.(ts|json|yaml)$/.test(name)).sort().map(name => [name, createHash('sha256').update(fs.readFileSync(path.join(folder, name))).digest('hex')]));

const sourceSnapshot = `artifacts/observer-${process.pid}.json`;

fs.writeFileSync(path.join(folder, sourceSnapshot), JSON.stringify(Object.fromEntries(Object.keys(gateHashes).map(name => [name, fs.readFileSync(path.join(folder, name), 'utf8')])), null, 2) + '\n');

type Result = { id: string; name: string; status: 'PASS' | 'RED' | 'PREREQUISITE-RED' | 'PARKED' | 'HARNESS_ERROR' | 'BUDGET'; elapsedMs: number; evidence: string[]; error?: string };

const results: Result[] = [];

let cleaning = false;

let current: typeof selected[number] | undefined;

let cursor = 0;

const escaped = (s: string) => redact(s).replaceAll('|', '\\|').replaceAll('\n', ' ').slice(0, 1800);

const contractHash = createHash('sha256').update(fs.readFileSync(path.join(folder, 'FAILURE-LIST.md'))).digest('hex');

function report() {
  const totals = Object.fromEntries(['PASS', 'RED', 'PREREQUISITE-RED', 'PARKED', 'HARNESS_ERROR', 'BUDGET'].map(s => [s, results.filter(r => r.status === s).length]));
  const lines = ['# Content store gate run', '', `Source: \`${source}\`. Product diff from HEAD: ${productDiff.length} bytes.`, '', `Started: ${started}. Elapsed: ${Date.now() - start} ms. Budget: 1,200,000 ms.`, '', `Reproduce: \`${command}\`.`, '', `Frozen failure list SHA-256: \`${contractHash}\`.`, '', `Results: ${JSON.stringify(totals)}.`, '', 'I1 and I2 are out of scope under the 2026-10-23 greenfield amendment.', '', 'PASS requires all assertions in a case. PREREQUISITE-RED means a layer 1 table, column or row is absent; it is not behavior proof. PARKED and BUDGET are incomplete. HARNESS_ERROR is a gate or environment fault.', '', '| Item | Scenario | Result | Evidence and first failure |', '|---|---|---|---|'];
  const summary = ['| Item | Outcome | Finished scenarios |', '|---|---|---|'];

  for (const id of ids.filter(id => selected.some(test => test.id === id))) {
    const finished = results.filter(r => r.id === id);
    const count = selected.filter(test => test.id === id).length;
    const outcome = finished.length < count ? 'INCOMPLETE' : finished.every(r => r.status === 'PASS') ? 'PASS' : 'FAIL';
    summary.push(`| ${id} | ${outcome} | ${finished.length}/${count} |`);
  }

  lines.splice(lines.length - 2, 0, ...summary, '');

  for (const r of results) {
    const sample = r.evidence.length > 8 ? [...r.evidence.slice(0, 2), `${r.evidence.length - 7} evidence entries omitted; see JSON`, ...r.evidence.slice(-5)] : r.evidence;
    lines.push(`| ${r.id} | ${escaped(r.name)} | ${r.status} | ${escaped([r.error ?? '', ...sample].join('; '))} |`);
  }

  const serverOutput = fs.existsSync(h.stack.logFile) ? `Owned server output: \`${path.relative(folder, h.stack.logFile)}\`.` : 'This regression selection did not start the content fixture; command logs are listed in the evidence.';
  lines.push('', `Full evidence: \`artifacts/results.json\`. ${serverOutput} All fixture content is synthetic.`, '', 'The source SHA names the merged checkout under test. Gate hashes identify the independent observer. This focused follow-up run does not judge the unfinished implementation. See GATE-REPORT.md for scope and remaining contract decisions.', '');
  fs.writeFileSync(path.join(folder, 'report.md'), lines.join('\n'));
  fs.writeFileSync(path.join(folder, 'artifacts/results.json'), JSON.stringify({ mode: regressions ? 'regressions' : 'content', source, productDiffBytes: productDiff.length, started, command, contractHash, gateHashes, sourceSnapshot, stack: { project: h.stack.project, ports: h.stack.ports, serverPids: h.stack.serverPids }, elapsedMs: Date.now() - start, totals, results }, null, 2) + '\n');
}

async function finish(reason?: string) {
  if (cleaning) return;
  cleaning = true;

  if (reason) {
    if (current) results.push({ id: current.id, name: current.name, status: 'BUDGET', elapsedMs: Date.now() - start, evidence: [...h.evidence], error: reason });

    for (const test of selected.slice(cursor + 1)) results.push({ id: test.id, name: test.name, status: 'BUDGET', elapsedMs: 0, evidence: [], error: reason });
  }

  for (const cleanup of [stopCommand, ...[...h.cleanupCallbacks].reverse(), h.closeClients, () => h.stack.close()]) {
    try { await cleanup(); }
    catch (e) { results.push({ id: 'SETUP', name: 'cleanup', status: 'HARNESS_ERROR', elapsedMs: 0, evidence: [], error: String(e) }); }
  }

  report();
}

const budget = setTimeout(() => { void finish('20-minute run budget exhausted').finally(() => process.exit(1)); }, 20 * 60_000);

for (const signal of ['SIGTERM', 'SIGINT'] as const) process.once(signal, () => { void finish(`runner interrupted by ${signal}`).finally(() => process.exit(130)); });

try {
  if (selected.some(test => test.id[0] !== 'R')) await h.setup(selected.some(test => test.id === 'I3' || (test.id === 'B2' && test.name.startsWith('canvas:'))));

  for (cursor = 0; cursor < selected.length; cursor++) {
    current = selected[cursor]; h.evidence.length = 0; const begin = Date.now();

    if (current.id[0] !== 'R' && !h.stack.alive) {
      h.note('Recovering the owned server after the previous fault; the previous result stays unchanged');
      await h.stack.start();
    }

    console.log(`START ${current.id} ${current.name}`);
    let result: Result;

    try {
      await current.run();
      result = { ...current, status: 'PASS', elapsedMs: Date.now() - begin, evidence: [...h.evidence] };
    } catch (e) {
      const status = e instanceof h.Prerequisite ? 'PREREQUISITE-RED' : e instanceof h.Parked ? 'PARKED' : e instanceof Error && e.name === 'AssertionError' ? 'RED' : 'HARNESS_ERROR';
      result = { id: current.id, name: current.name, status, elapsedMs: Date.now() - begin, evidence: [...h.evidence], error: redact(String(e)) };
    } finally { h.c.closeAll(); }

    if (cleaning) break;
    results.push(result); console.log(`${result.status} ${result.id}: ${result.error?.split('\n')[0] ?? result.name}`); report();
    current = undefined;
  }
} catch (e) {
  const error = redact(String(e));

  for (const test of selected.slice(cursor)) results.push({ id: test.id, name: test.name, status: 'HARNESS_ERROR', elapsedMs: 0, evidence: [], error: `setup: ${error}` });
} finally { clearTimeout(budget); await finish(); }

process.exitCode = results.every(r => r.status === 'PASS') ? 0 : 1;
