// Kernel builds for the self-check stub: the proven kernel, or a copy with
// one changed rule (a mutant) that the gate must catch.

import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { fromBend, toBend, type Value } from '../authz/encoding.ts';
import { compileBend, ROOT } from '../authz/oracle.ts';
import { ARTIFACTS } from './harness.ts';

const PREFIX = 'kernel/types.';

export interface Kernel {
  call(name: string, args: Value[]): Value;
  file: string;
}

export async function loadKernel(file: string): Promise<Kernel> {
  const lib = (await import(pathToFileURL(file).href)).default as Record<string, (...args: unknown[]) => unknown>;

  return {
    file,
    call: (name, args) => {
      if (typeof lib[name] !== 'function') throw new Error(`kernel function ${name} missing in ${file}`);

      return fromBend(lib[name](...args.map((a) => toBend(a, PREFIX))), PREFIX);
    },
  };
}

// One changed rule each. The gate must find each one.
export const MUTANTS: Record<string, { rule: string; file: string; from: string; to: string }> = {
  'viewer-comments': {
    rule: 'rule 15: a viewer may comment',
    file: 'kernel/views.bend',
    from: '    case Types.Comment{}: Types.commenter()',
    to: '    case Types.Comment{}: Types.viewer()',
  },
  'convert-admin': {
    rule: 'rule 103: the sync may convert an instance admin',
    file: 'kernel/lifecycle.bend',
    from: 'D.require(Bool.not(F.flag(xs, T.Admin{}, u)))',
    to: 'T.Permit{}',
  },
  'provision-inactive-enabled': {
    rule: 'rule 102: a user provisioned inactive is not disabled by the sync',
    file: 'kernel/users.bend',
    from: 'Bool.pick(List<&2, T.Fact>, active, known, F.put(known, T.Fact{T.SyncDisabled{}, u, 0n, 0n}))',
    to: 'known',
  },
  'convert-keeps-local': {
    rule: 'rule 96: a conversion makes the account a synced user',
    file: 'kernel/replay.bend',
    from: 'case T.ConvertUser{u}: F.put(xs, T.Fact{T.SyncedUser{}, u, 0n, 0n})',
    to: 'case T.ConvertUser{u}: xs',
  },
  'expiry-inclusive': {
    rule: 'rule 50: a share link still works at its expiry instant',
    file: 'kernel/anonymous.bend',
    from: '    case Some{d}: Nat.is_lt(now, d)',
    to: '    case Some{d}: Nat.is_le(now, d)',
  },
  'batch-first-refusal': {
    rule: 'rule 110: the answer names each refused change',
    file: 'kernel/commands.bend',
    from: 'case h <> t: T.Reject{T.BatchRefused{h <> t}}',
    to: 'case h <> t: T.Reject{T.BatchRefused{h <> Nil{}}}',
  },
  'batch-empty-accepted': {
    rule: 'rule 117: an empty batch is invalid',
    file: 'kernel/commands.bend',
    from: '    case Nil{}: False{}',
    to: '    case Nil{}: True{}',
  },
  'person-change-unaudited': {
    rule: 'rule 140: a Restrict, Unrestrict, Grant or Revoke by a person on a folder or page enters the space audit',
    file: 'kernel/audits.bend',
    from: '    case T.Person{u}: True{}',
    to: '    case T.Person{u}: False{}',
  },
  'audit-every-reader': {
    rule: 'rule 140: the readers of the space audit are unchanged, its managers only',
    file: 'kernel/audits.bend',
    from: 'V.check(state, req, T.Audit{}, space) ||',
    to: 'V.check(state, req, T.Read{}, space) ||',
  },
};

// Faults of the HTTP layer that no kernel change stands for. The stub applies
// them on top of the proven kernel (StubTarget).
export const BEHAVIOUR_MUTANTS: Record<string, { rule: string; fault: string }> = {
  'batch-partial': {
    rule: 'rule 110: a batch applies whole or not at all',
    fault: 'the stub answers the refusals of a batch but applies its allowed changes',
  },
  'audit-person-duplicate': {
    rule: 'rule 140: a command gets one entry',
    fault: 'the stub lists each Person entry of a change on a folder or page twice',
  },
};

// Copies the kernel sources, applies one mutation, and compiles the copy.
export function buildMutant(name: string): string {
  const mutant = MUTANTS[name];

  if (!mutant) throw new Error(`unknown mutant ${name}; known: ${Object.keys(MUTANTS).join(', ')}`);
  const dir = join(ARTIFACTS, 'mutants', name);
  mkdirSync(join(dir, 'kernel'), { recursive: true });
  copyFileSync(join(ROOT, 'authz/Kernel.bend'), join(dir, 'Kernel.bend'));
  const files = readdirSync(join(ROOT, 'authz/kernel')).filter((f) => f.endsWith('.bend')).sort();

  for (const f of files) copyFileSync(join(ROOT, 'authz/kernel', f), join(dir, 'kernel', f));
  const target = join(dir, mutant.file);
  const text = readFileSync(target, 'utf8');

  if (text.split(mutant.from).length !== 2) throw new Error(`mutant ${name}: the source line is not found exactly once`);
  writeFileSync(target, text.replace(mutant.from, mutant.to));

  return compileBend(join(dir, 'Kernel.bend'), [join(dir, 'Kernel.bend'), ...files.map((f) => join(dir, 'kernel', f))], `mutant-${name}`);
}
