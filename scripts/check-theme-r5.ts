// CI check for R5 of the theme gate: UI chrome uses theme tokens, never raw palette
// classes or hex colours. It runs the scanner's positive controls first, then compares
// the findings with e2e/theme/r5-baseline.json, a ratchet of the raw colours that were
// already in the tree when the check was added:
//   - a finding beyond the baseline fails (print file:line value);
//   - a baselined finding that is gone fails until the baseline shrinks with --update.
// --update only removes entries; it refuses while there is a new finding. --init writes
// the first baseline and refuses to overwrite one. Without a flag it writes no file.
// The strict theme gate (npm run gate:theme -- --regressions --only=R5) still fails on
// every entry, baselined or not.
// Usage: npm run check:theme-r5 [-- --update | --init]
import fs from 'node:fs';
import path from 'node:path';
import { r5Findings, r5Ratchet, type R5Counts } from '../e2e/theme/r5.js';

const root = path.resolve(import.meta.dirname, '..');
const baselinePath = path.join(root, 'e2e/theme/r5-baseline.json');
const relative = path.relative(root, baselinePath);
const args = process.argv.slice(2);
const mode = args.length === 0 ? 'check' : args.length === 1 && ['--update', '--init'].includes(args[0]) ? args[0].slice(2) : null;

if (mode === null) {
  console.error('Usage: npm run check:theme-r5 [-- --update | --init]');
  process.exit(1);
}

const findings = r5Findings(root);
const exists = fs.existsSync(baselinePath);

if (mode === 'init' && exists) {
  console.error(`${relative} already exists. --init cannot overwrite it.`);
  process.exit(1);
}

if (mode !== 'init' && !exists) {
  console.error(`${relative} is missing. Create it once with --init.`);
  process.exit(1);
}

const baseline: R5Counts = exists ? JSON.parse(fs.readFileSync(baselinePath, 'utf8')) : {};
const { current, added, removed } = r5Ratchet(baseline, findings);
const write = (counts: R5Counts) => fs.writeFileSync(baselinePath, `${JSON.stringify(Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b))), null, 2)}\n`);

if (mode === 'init') {
  write(current);
  console.log(`theme R5: wrote ${relative} with ${findings.length} finding(s)`);
  process.exit(0);
}

if (added.length > 0) {
  const keys = new Set(added);

  for (const finding of findings.filter(f => keys.has(`${f.file} ${f.value}`))) console.error(`${finding.file}:${finding.line} ${finding.value}`);
  console.error(`theme R5: raw colours beyond ${relative}:\n  ${added.join('\n  ')}\nUse a theme token (web/src/theme/) instead.`);
  process.exit(1);
}

if (mode === 'update') {
  write(current);
  console.log(`theme R5: ${relative} now holds ${findings.length} finding(s)`);
  process.exit(0);
}

if (removed.length > 0) {
  console.error(`theme R5: raw colours fixed; shrink the baseline with npm run check:theme-r5 -- --update:\n  ${removed.join('\n  ')}`);
  process.exit(1);
}

console.log(`theme R5: 0 new raw colours (${findings.length} baselined in ${relative})`);
