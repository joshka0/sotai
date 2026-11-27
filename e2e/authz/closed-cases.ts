// Extracts every Kernel call that the closed cases in authz/laws/*-cases.bend
// make, with its arguments, into closed-cases.json.
//
// Each case file is compiled to JS, and each Kernel def in the output is
// patched to record its arguments. Running the file's `main` then records
// every call, including the calls inside helper defs. `main` must return
// true: the closed cases hold on the oracle.
// A call that several files make is kept once, under the first file in name
// order that makes it (a case file can run another file's cases).
//
//   tsx e2e/authz/closed-cases.ts          rewrite closed-cases.json
//   tsx e2e/authz/closed-cases.ts --check  fail if closed-cases.json is stale

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { canonical, fromBend, type Value } from './encoding.ts';
import { compileBend, FUNCTIONS, ROOT, type FunctionName } from './oracle.ts';

export const CLOSED_CASES = join(ROOT, 'e2e/authz/closed-cases.json');

export interface ClosedCase {
  file: string;
  fn: FunctionName;
  args: Value[];
}

const CONTRACT_NAME = Object.fromEntries(FUNCTIONS.map(([bend, name]) => [bend, name])) as Record<string, FunctionName>;

// Bend 2.0.39 names a def of Kernel.bend `$___Kernel_<def>` in a case file; the
// capital K tells it from the kernel/ modules (`$___kernel_commands_apply`).
const KERNEL_DEF = /function (\$_*Kernel_([a-z_]+))\(([^)]*)\) \{/g;

function caseFiles(): string[] {
  const dir = join(ROOT, 'authz/laws');

  return readdirSync(dir).filter((f) => f.endsWith('-cases.bend')).sort().map((f) => join(dir, f));
}

function lawSources(): string[] {
  const dirs = ['authz/kernel', 'authz/laws'].map((d) => join(ROOT, d));

  return [join(ROOT, 'authz/Kernel.bend'), ...dirs.flatMap((d) => readdirSync(d).filter((f) => f.endsWith('.bend')).sort().map((f) => join(d, f)))];
}

async function extractFile(file: string, sources: string[]): Promise<ClosedCase[]> {
  const name = relative(join(ROOT, 'authz/laws'), file).replace(/\.bend$/, '');
  const compiled = compileBend(file, sources, name);
  const patched = compiled.replace(/\.mjs$/, '-recording.mjs');
  let defs = 0;

  const text = readFileSync(compiled, 'utf8').replace(KERNEL_DEF, (whole, _fn, bend: string, params: string) => {
    if (!(bend in CONTRACT_NAME)) throw new Error(`${name}: unknown Kernel def ${bend}`);
    defs++;

    return `${whole} globalThis.__authzRecord(${JSON.stringify(bend)}, [${params}]);`;
  });

  if (defs === 0) throw new Error(`${name}: found no Kernel def to record`);
  writeFileSync(patched, text);

  const raw: Array<[string, unknown[]]> = [];
  (globalThis as Record<string, unknown>).__authzRecord = (bend: string, args: unknown[]) => raw.push([bend, args]);
  const lib = (await import(pathToFileURL(patched).href)).default as Record<string, () => unknown>;

  if (lib.main() !== true) throw new Error(`${name}: main() is not true on the oracle`);
  const where = relative(ROOT, file);

  return raw.map(([bend, args]) => ({ file: where, fn: CONTRACT_NAME[bend], args: args.map(fromBend) }));
}

export async function extractClosedCases(): Promise<ClosedCase[]> {
  const sources = lawSources();
  const seen = new Set<string>();
  const cases: ClosedCase[] = [];

  for (const file of caseFiles()) {
    for (const c of await extractFile(file, sources)) {
      const key = canonical([c.fn, c.args]);

      if (seen.has(key)) continue;
      seen.add(key);
      cases.push(c);
    }
  }

  return cases;
}

export function formatClosedCases(cases: ClosedCase[]): string {
  return '[\n' + cases.map((c) => '  ' + canonical(c)).join(',\n') + '\n]\n';
}

export function readClosedCases(): ClosedCase[] {
  return JSON.parse(readFileSync(CLOSED_CASES, 'utf8')) as ClosedCase[];
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const text = formatClosedCases(await extractClosedCases());

  if (process.argv.includes('--check')) {
    if (readFileSync(CLOSED_CASES, 'utf8') !== text) {
      console.error('closed-cases.json is stale: run `npx tsx e2e/authz/closed-cases.ts`');
      process.exit(1);
    }

    console.log('closed-cases.json is current');
  } else {
    writeFileSync(CLOSED_CASES, text);
    console.log(`wrote ${relative(ROOT, CLOSED_CASES)}`);
  }
}
