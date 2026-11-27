// Artifact page gate runner. Starts the gate's servers (proxy, counter, foreign page), optionally
// the self-check stub, and runs the Playwright cases once clean and once per planted fault.
//
//   npm run gate:artifact-page -- --target=app     the running application (see README.md)
//   npm run gate:artifact-page -- --target=stub    the self-check stub
// Flags: --plant=<name> one plant only (no clean run); --plants clean run plus every plant;
// anything else is a case-title regular expression, e.g. 'AF01a'.
// A plant run passes when every case listed in its `red` field failed.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { plants } from './plants.ts';
import { startSupport } from './support.ts';
import { startStub } from './stub-app.ts';
import { appBase, proxyBase, target } from './env.ts';
import { db, endDb } from './db.ts';

const folder = import.meta.dirname;

const out = path.join(folder, 'artifacts');

const args = process.argv.slice(2);

const flag = (n: string) => args.find(a => a.startsWith(`--${n}=`))?.slice(n.length + 3);

const only = flag('plant');

const grep = args.filter(a => !a.startsWith('--')).join('|');

const command = `npm run gate:artifact-page -- ${args.join(' ')}`.trim();

interface Result { title: string; ok: boolean; error?: string }

function runCases(label: string, extra: string[] = []): Promise<{ code: number; results: Result[] }> {
  fs.mkdirSync(out, { recursive: true });
  const json = path.join(out, `playwright-${label}.json`);
  const cli = path.join(path.dirname(import.meta.resolve('@playwright/test').replace('file://', '')), 'cli.js');

  const proc = spawn(process.execPath, [cli, 'test', '-c', path.join(folder, 'playwright.config.ts'), ...(grep ? ['--grep', grep] : extra)],
    { cwd: folder, stdio: ['ignore', 'inherit', 'inherit'], env: { ...process.env, AP_JSON: json, AP_OUT: path.join(out, `test-results-${label}`), AP_TARGET: target, AP_APP_URL: appBase } });

  return new Promise(done => proc.on('exit', code => {
    const results: Result[] = [];

    try {
      const walk = (s: any) => { for (const sp of s.specs ?? []) results.push({ title: sp.title, ok: sp.ok, error: sp.tests?.[0]?.results?.[0]?.error?.message?.split('\n')[0] }); (s.suites ?? []).forEach(walk); };

      (JSON.parse(fs.readFileSync(json, 'utf8')).suites ?? []).forEach(walk);
    } catch { /* no report: the run failed to start */ }

    done({ code: code ?? 1, results });
  }));
}

const support = await startSupport();

const stub = target === 'stub' ? await startStub() : undefined;

console.log(`gate: target=${target} app=${appBase} proxy=${proxyBase} (the application's PUBLIC_URL must be the proxy origin)`);

let failed = false;

const report: string[] = [`# Artifact page gate report`, '', `Command: \`${command}\``, `Target: ${target}`, ''];

try {
  if (!only) {
    support.setPlant('');
    const clean = await runCases('clean');
    failed ||= clean.code !== 0 || clean.results.length === 0;
    report.push('## Clean run', '', '| Case | Result |', '| --- | --- |', ...clean.results.map(r => `| ${r.title} | ${r.ok ? 'pass' : `FAIL ${r.error ?? ''}`.replaceAll('|', '/')} |`), '');
  }

  if (only || args.includes('--plants')) {
    const run = plants.filter(p => (!only || p.name === only) && (target !== 'stub' || !p.database));

    if (only && !run.length) throw new Error(`no plant named ${only}`);
    report.push('## Planted faults', '', '| Plant | Must fail | Failed | Verdict |', '| --- | --- | --- | --- |');
    const covered = new Set<string>();

    for (const p of run) {
      support.setPlant(p.name);
      const revert = await p.database?.(async q => (await db().query(q)).rows);
      let r: Awaited<ReturnType<typeof runCases>>;

      try { r = await runCases(`plant-${p.name}`, p.database ? ['--grep', '\\[LC'] : target === 'stub' ? [] : ['--grep-invert', '\\[LC']); } finally { await revert?.(); }

      const red = r.results.filter(x => !x.ok).map(x => x.title);
      // A harness failure (sign-in limit, upload, connection) is not a case turning red.
      // A database plant may legitimately break a write (an upload that fails on the planted collector), so only sign-in and connection faults count.
      const broken = r.results.filter(x => !x.ok && (p.database ? /TOO_MANY_ATTEMPTS|bootstrap admin|ECONNREFUSED|AP_DATABASE_URL/ : /TOO_MANY_ATTEMPTS|bootstrap admin|artifact upload|ECONNREFUSED|fetch failed|AP_DATABASE_URL/).test(x.error ?? ''));
      const missing = p.red.filter(id => !red.some(t => t.startsWith(id)));
      p.red.forEach(id => { if (!missing.includes(id)) covered.add(id); });
      const verdict = broken.length ? `INVALID RUN: ${broken.length} cases failed on the harness (${broken[0].error?.slice(0, 80)})` : r.results.length && !missing.length ? 'red as planned' : `NOT RED: ${missing.join(' ') || 'no report'}`;

      if (verdict.startsWith('NOT') || verdict.startsWith('INVALID')) failed = true;
      report.push(`| ${p.name}: ${p.what} | ${p.red.join(' ')} | ${red.map(t => t.slice(0, t.indexOf(']') + 1)).join(' ') || 'none'} | ${verdict} |`);
    }

    if (!only) {
      const all = new Set(plants.flatMap(p => p.red));
      report.push('', `Cases with no plant that turns them red: ${[...new Set(['isolation.spec.ts', 'access.spec.ts', 'viewer.spec.ts', ...(target === 'stub' ? [] : ['lifecycle.spec.ts'])].map(f => fs.readFileSync(path.join(folder, f), 'utf8')).join('\n').match(/test\('(\[[A-Za-z0-9]+\])/g)?.map(s => s.slice(6)))].filter(id => !covered.has(id)).join(' ') || 'none'}`);

      if (all.size === 0) failed = true;
    }
  }
} finally {
  support.setPlant('');
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'report.md'), report.join('\n') + '\n');
  await support.close();
  await endDb();
  stub?.close();
}

console.log(report.join('\n'));

process.exit(failed ? 1 : 0);
