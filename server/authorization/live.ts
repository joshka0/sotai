import type * as T from '../authz/types.js';
import { tick } from '../authz/kernel.js';
import { snapshot } from '../authz/replay.js';
import { field } from '../authz/facts.js';
import { active } from '../authz/subjects.js';
import { current, subscribe } from './store.js';

interface Watch {
  request: T.Request;
  resource: number | null;
  rank: number;
  change: (rank: number) => void;
}

const watches = new Set<Watch>();

let timer: ReturnType<typeof setTimeout> | undefined;

function refresh(state: T.State): void {
  if (timer) clearTimeout(timer);

  const now = Date.now(),
    facts = snapshot(state);

  let next = Infinity;

  for (const watch of watches) {
    const rank =
      watch.resource === null
        ? watch.request.subject.$ === 'User' && active(facts, watch.request.subject.id)
          ? 1
          : 0
        : tick(state, now, [{ $: 'LiveSession', request: watch.request, resource: watch.resource, rank: watch.rank }])[0].rank;

    if (rank !== watch.rank) {
      watch.rank = rank;
      watch.change(rank);
    }

    if (watch.request.link.$ === 'Some') {
      const expiry = field(facts, { $: 'LinkExpiry' }, watch.request.link.value);

      if (expiry.$ === 'Some' && expiry.value > now) next = Math.min(next, expiry.value);
    }
  }

  if (next < Infinity) {
    timer = setTimeout(
      () => {
        void current().then((d) => refresh(d.state));
      },
      Math.min(next - now, 2_147_483_647),
    );
    timer.unref();
  }
}

subscribe(refresh);

export async function watchAccess(request: T.Request, resource: number | null, rank: number, change: (rank: number) => void): Promise<() => void> {
  const watch = { request, resource, rank, change };
  watches.add(watch);
  refresh((await current()).state);

  return () => {
    watches.delete(watch);

    if (watches.size === 0 && timer) {
      clearTimeout(timer);
      timer = undefined;
    }
  };
}
