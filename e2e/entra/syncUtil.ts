import assert from 'node:assert/strict';
import { Prerequisite } from '../theme/evidence.ts';
import type { GUser } from './fakeEntra.ts';
import { type Run, type World } from './world.ts';

export const dump = (run: Run) => JSON.stringify({ outcome: run.outcome, counts: run.counts, refused: run.refused, held: run.held.length, error: run.error });

/** Runs until a run applies nothing: the wiki matches the fake directory. A held or failed run is a setup problem. */
export async function settle(w: World): Promise<Run> {
  // One user stays in scope for the whole instance: an empty scope is held by design (G9).
  if (!w.anchor) w.anchor = w.graphUser('anchor');

  for (let i = 0; i < 4; i++) {
    const run = await w.runSync();

    if (run.outcome !== 'ok') throw new Prerequisite(`settle: the run ended ${dump(run)}`);

    if (Object.keys(run.counts).length === 0) return run; // a standing refusal (G7) stays in every later run
  }

  throw new Prerequisite('settle: four runs in a row still applied commands');
}

export async function okRun(w: World, what: string): Promise<Run> {
  const run = await w.runSync();
  assert.equal(run.outcome, 'ok', `${what}: ${dump(run)}`);

  return run;
}

export const same = (a: string | undefined | null, b: string | undefined | null) => (a ?? '').toLowerCase() === (b ?? '').toLowerCase();

export const mailOf = (u: GUser) => (u.mail || u.userPrincipalName).toLowerCase();

export const found = <A extends { externalId?: string }>(users: A[], oid: string): A | undefined => users.find((u) => same(u.externalId, oid));
