// The oracle: authz/Kernel.bend compiled to an ES module by the Bend CLI.
// Every call takes and returns values in the contract encoding.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { fromBend, toBend, type Value } from './encoding.ts';

export const ROOT = resolve(import.meta.dirname, '../..');

export const ARTIFACTS = join(ROOT, 'e2e/authz/artifacts');

const BUILD = join(ARTIFACTS, 'build');

// Each def of authz/Kernel.bend, with its contract name and parameter count.
export const FUNCTIONS = [
  ['check', 'check', 4],
  ['lookup', 'lookup', 5],
  ['apply', 'apply', 4],
  ['reachable', 'reachable', 1],
  ['read_answer', 'readAnswer', 3],
  ['recheck', 'recheck', 3],
  ['audit', 'audit', 3],
  ['apply_live', 'applyLive', 5],
  ['tick', 'tick', 3],
  ['list_grants', 'listGrants', 3],
  ['space_directory', 'spaceDirectory', 2],
  ['agent_audit', 'agentAudit', 3],
  ['group_names', 'groupNames', 2],
  ['group_info', 'groupInfo', 3],
  ['admin_membership_audit', 'adminMembershipAudit', 2],
] as const;

export type FunctionName = (typeof FUNCTIONS)[number][1];

export const BEND_NAME = Object.fromEntries(FUNCTIONS.map(([bend, name]) => [name, bend])) as Record<FunctionName, string>;

export const ARITY = Object.fromEntries(FUNCTIONS.map(([, name, arity]) => [name, arity])) as Record<FunctionName, number>;

export function bendVersion(): string {
  return execFileSync('bend', ['version'], { encoding: 'utf8' }).trim().split('\n')[0];
}

function kernelSources(): string[] {
  const dir = join(ROOT, 'authz/kernel');

  return [join(ROOT, 'authz/Kernel.bend'), ...readdirSync(dir).filter((f) => f.endsWith('.bend')).sort().map((f) => join(dir, f))];
}

// Compiles a .bend file to an ES module, reusing the last build while its
// inputs and the Bend version are unchanged.
export function compileBend(entry: string, sources: string[], name: string): string {
  const hash = createHash('sha256').update(bendVersion());

  for (const file of sources) hash.update(file).update(readFileSync(file));
  const out = join(BUILD, `${name}-${hash.digest('hex').slice(0, 16)}.mjs`);

  if (!existsSync(out)) {
    mkdirSync(BUILD, { recursive: true });
    execFileSync('bend', [entry, '-o', out], { stdio: ['ignore', 'ignore', 'pipe'] });
  }

  return out;
}

export interface Oracle {
  call(name: FunctionName, args: Value[]): Value;
  // Kernel internals for the case generator only; the gate never compares them.
  snapshot(state: Value): Value;
  seedValid(state: Value): boolean;
  source: string;
}

export async function loadOracle(): Promise<Oracle> {
  const sources = kernelSources();
  const file = compileBend(join(ROOT, 'authz/Kernel.bend'), sources, 'kernel');
  const lib = (await import(pathToFileURL(file).href)).default as Record<string, (...args: unknown[]) => unknown>;
  const run = (bendName: string, args: Value[]): Value => fromBend(lib[bendName](...args.map(toBend)));

  return {
    call: (name, args) => run(BEND_NAME[name], args),
    snapshot: (state) => run('kernel/replay:snapshot', [state]),
    seedValid: (state) => {
      const genesis = state as { $: string; admin: number; directory: number[]; seed: Value[] };

      return run('kernel/seed:seed_valid', [genesis.seed, genesis.seed, genesis.admin, genesis.directory]) === true;
    },
    source: file,
  };
}
