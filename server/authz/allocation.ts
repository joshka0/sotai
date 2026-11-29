/** Pure port of authz/kernel/allocation.bend. */
import type * as T from './types.js';
import * as F from './facts.js';
// Resource and link ids share a monotone ledger. Commands cannot choose ids.

export function nextId(xs: T.Fact[]): number {
  let next = 1;

  for (const h of xs) next = Math.max(next, F.sameRelation(h.relation, { $: 'UsedId' }) ? 1 + h.object : 1);

  return next;
}

export function reserve(xs: T.Fact[]): T.Fact[] {
  return F.put(xs, { $: 'Fact', relation: { $: 'UsedId' }, object: nextId(xs), subject: 0, value: 0 });
}
// Agents have a separate server namespace; deletion retains revocation markers.

export function nextAgent(xs: T.Fact[]): number {
  let next = 1;

  for (const h of xs) next = Math.max(next, F.sameRelation(h.relation, { $: 'AgentOwner' }) || F.sameRelation(h.relation, { $: 'AgentRevoked' }) ? 1 + h.object : 1);

  return next;
}
