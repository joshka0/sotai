// The checks of the sotai_list_my_tasks gate. Each id is a row of the failure list
// (docs: e2e/my-tasks/README.md). Expected values come from the fixture
// specimens and the rules as the failure list states them, never from the
// answer under test.

import { accessCases } from './cases-access.ts';
import { ruleCases, shippedCases } from './cases-rules.ts';
import { context, type Case, type Phase } from './context.ts';
import type { Fixture } from './fixtures.ts';
import type { Kit } from './world.ts';

export type { Case, Phase };

/** The checks of one server phase, in run order. */
export function cases(kit: Kit, f: Fixture, phase: Phase): Case[] {
  const x = context(kit, f, phase);

  if (phase === 'shipped') return shippedCases(x);
  const all = [...accessCases(x), ...ruleCases(x)];

  // The second zone runs the checks whose answer depends on the zone.
  if (phase === 'kiritimati') return ['R15', 'R15.local', 'R16', 'R17'].map((id) => all.find((entry) => entry.id === id)!).map((entry) => ({ ...entry, id: `${entry.id}.kiritimati` }));

  return all;
}
