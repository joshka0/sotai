#!/usr/bin/env node
// The test gate: runs the full vitest suite and fails only on a failure that
// is not in the known-failure baseline (vitest-baseline.txt next to this file).
//
//   npm run test:gate                      run the suite, then compare
//   npm run test:gate -- --report <file>   compare an existing vitest JSON report
//
// Other arguments go to vitest (for example --maxWorkers 2).
// Exit code: 0 no new failure, 1 a new failure, 2 the suite did not report.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

const root = path.resolve(here, '../..');

const args = process.argv.slice(2);

const reportFlag = args.indexOf('--report');

const vitestArgs = args.filter(
  (a, i) => reportFlag < 0 || (i !== reportFlag && i !== reportFlag + 1),
);

let reportPath;

if (reportFlag >= 0) {
  reportPath = path.resolve(args[reportFlag + 1] ?? '');
} else {
  reportPath = path.join(mkdtempSync(path.join(tmpdir(), 'vitest-gate-')), 'report.json');
  spawnSync('npx', ['vitest', 'run', '--reporter=default', '--reporter=json', `--outputFile.json=${reportPath}`, ...vitestArgs], {
    cwd: root,
    stdio: 'inherit',
  });
}

if (!existsSync(reportPath)) {
  console.error(`test:gate: no vitest JSON report at ${reportPath}`);
  process.exit(2);
}

const baseline = new Set(
  readFileSync(path.join(here, 'vitest-baseline.txt'), 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#')),
);

const report = JSON.parse(readFileSync(reportPath, 'utf8'));

const fresh = [];

const matched = new Set();

for (const file of report.testResults ?? []) {
  const rel = path.relative(root, file.name).split(path.sep).join('/');
  const failed = (file.assertionResults ?? []).filter((a) => a.status === 'failed');
  // A file that failed with no failed test failed to load or in a hook.
  const fileFailed = file.status === 'failed' && failed.length === 0;

  if (baseline.has(rel) && (fileFailed || failed.length > 0)) {
    matched.add(rel);
    continue;
  }

  if (fileFailed) {
    const first = (file.message ?? '').split('\n')[0].slice(0, 160);
    fresh.push(`${rel}  (file failed: ${first})`);
    continue;
  }

  for (const a of failed) {
    const key = [rel, ...(a.ancestorTitles ?? []), a.title].join(' > ');

    if (baseline.has(key)) {
      matched.add(key);
      continue;
    }

    fresh.push(key);
  }
}

const passed = [...baseline].filter((k) => !matched.has(k));

console.log(`\ntest:gate: known failures seen ${matched.size} of ${baseline.size}`);

if (passed.length) console.log(`\nbaseline lines that did not fail (fixed, renamed or not run): ${passed.length}\n  ${passed.join('\n  ')}`);

console.log(`\nNEW failures: ${fresh.length}${fresh.length ? '\n  ' + fresh.join('\n  ') : ''}`);

process.exit(fresh.length ? 1 : 0);
