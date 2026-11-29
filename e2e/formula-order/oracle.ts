// The oracle: formula-order/Kernel.bend compiled to an ES module by the Bend CLI.
// It reuses the contract encoding of e2e/authz/encoding.ts: constructors of
// Kernel.bend carry no module prefix, so the prefix is empty.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { fromBend, toBend, type Value } from '../authz/encoding.ts';
import type { Case, Outcome } from './generate.ts';

export const ROOT = resolve(import.meta.dirname, '../..');

export const ARTIFACTS = join(ROOT, 'e2e/formula-order/artifacts');

const KERNEL = join(ROOT, 'formula-order/Kernel.bend');

export function bendVersion(): string {
  return execFileSync('bend', ['version'], { encoding: 'utf8' }).trim().split('\n')[0];
}

const ERROR_TAG: Record<string, string> = { '#ERROR': 'Error', '#REF': 'Ref', '#UNSUPPORTED': 'Unsupported', '#BUDGET': 'Budget', '#CYCLE': 'Cycle' };

const TAG_ERROR = Object.fromEntries(Object.entries(ERROR_TAG).map(([code, tag]) => [tag, code]));

export const name = (id: number): string => `c${id}`;

type Lib = Record<string, (...args: unknown[]) => unknown>;

export interface Oracle {
  source: string;
  plan(c: Case): KernelPlan;
  row(c: Case, plan: KernelPlan): KernelRow;
  /** valid_input and valid_evaluations of Kernel.bend: the case lies inside the intent's input domain. */
  valid(c: Case): boolean;
}

export interface KernelPlanColumn { id: string; deps: string[]; fixedError: string | null }

export type KernelPlan = KernelPlanColumn[];

export interface KernelRow {
  cells: [string, number | string][];
  calls: [string, [string, number | string][]][];
}

// Compiles the kernel to an ES module under the ignored artifacts path, reusing
// the last build while the kernel source and the Bend version are unchanged.
function compileKernel(): string {
  const hash = createHash('sha256').update(bendVersion()).update(readFileSync(KERNEL));
  const build = join(ARTIFACTS, 'build');
  const out = join(build, `kernel-${hash.digest('hex').slice(0, 16)}.mjs`);

  if (!existsSync(out)) {
    mkdirSync(build, { recursive: true });
    execFileSync('bend', [KERNEL, '-o', out], { stdio: ['ignore', 'ignore', 'pipe'] });
  }

  return out;
}

const some = (error: string | null): Value => (error === null ? { $: 'None' } : { $: 'Some', value: { $: ERROR_TAG[error] } });

const columns = (c: Case): Value[] => c.columns.map((col) => ({ $: 'Column', id: col.id, deps: col.deps, own: some(col.own) }));

const outcome = (value: Outcome): Value => (typeof value === 'number' ? { $: 'Value', value } : { $: 'Failed', error: { $: ERROR_TAG[value] } });

const evaluations = (c: Case): Value[] => c.columns.map((col) => ({ $: 'Cell', id: col.id, outcome: outcome(col.outcome) }));

type Tagged = { $: string; [field: string]: Value };

const errorOf = (v: Value): string | null => (v as Tagged).$ === 'None' ? null : TAG_ERROR[((v as Tagged).value as Tagged).$];

const cellOf = (v: Value): [string, number | string] => {
  const cell = v as Tagged;
  const out = cell.outcome as Tagged;

  return [name(cell.id as number), out.$ === 'Value' ? (out.value as number) : TAG_ERROR[(out.error as Tagged).$]];
};

export async function loadOracle(): Promise<Oracle> {
  const file = compileKernel();
  const lib = (await import(pathToFileURL(file).href)).default as Lib;
  const call = (fn: string, ...args: Value[]): Value => fromBend(lib[fn](...args.map((a) => toBend(a, ''))), '');

  return {
    source: file,
    valid: (c) => call('valid_input', columns(c)) === true && call('valid_evaluations', columns(c), evaluations(c)) === true,
    plan: (c) =>
      (call('planColumns', columns(c)) as Tagged[]).map((p) => ({
        id: name(p.id as number),
        deps: (p.deps as number[]).map(name),
        fixedError: errorOf(p.fixed),
      })),
    row: (c, plan) => {
      const planArg = plan.map((p) => ({
        $: 'PlanColumn',
        id: Number(p.id.slice(1)),
        deps: p.deps.map((d) => Number(d.slice(1))),
        fixed: some(p.fixedError),
      }));

      const row = call('cellOutcomes', planArg, evaluations(c)) as Tagged;

      return {
        cells: (row.cells as Value[]).map(cellOf),
        calls: (row.calls as Tagged[]).map((k) => [name(k.id as number), (k.computed as Value[]).map(cellOf)]),
      };
    },
  };
}
