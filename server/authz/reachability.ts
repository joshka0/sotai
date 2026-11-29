/** Pure port of authz/kernel/reachability.bend. */
import type * as T from './types.js';
import * as Replay from './replay.js';
import * as Commands from './commands.js';
import * as Seed from './seed.js';

export function permitted(d: T.Decision): boolean {
  if (d.$ === 'Permit') {
    return true;
  }

  if (d.$ === 'Reject') {
    return false;
  }

  throw new Error('Unreachable Bend pattern');
}

// Genesis must be valid, then every event must be permitted on the facts before it.
export function reachable(state: T.State): boolean {
  let genesis = state;

  while (genesis.$ === 'Event') genesis = genesis.before;

  if (genesis.$ !== 'Genesis') throw new Error('Unreachable Bend pattern');

  if (!Seed.seedValid(genesis.seed, genesis.seed, genesis.admin, genesis.directory)) return false;

  for (const { event, before } of Replay.history(state)) {
    if (!permitted(Commands.decision(before, event.actor, event.command, event.now))) return false;
  }

  return true;
}
