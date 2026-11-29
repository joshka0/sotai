/** Index the current immutable fact array; do not retain indexes for its history. */
import type { Fact } from './types.js';

let current: Fact[] | undefined;

let objects = new Map<number, Fact[]>();

const empty: readonly Fact[] = [];

export function forObject(facts: Fact[], object: number): readonly Fact[] {
  if (current !== facts) {
    const next = new Map<number, Fact[]>();

    for (const fact of facts) {
      const bucket = next.get(fact.object);

      if (bucket) bucket.push(fact);
      else next.set(fact.object, [fact]);
    }

    current = facts;
    objects = next;
  }

  return objects.get(object) ?? empty;
}
