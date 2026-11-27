// The template home page of a space (server/spaceHome.ts). The server writes
// it in the transaction that creates the space, so the kernel state of a
// space on the server holds one page the CreateSpace command does not make.
// Here the oracle makes it with the kernel's own CreatePage command.

import type { Value } from '../authz/encoding.ts';
import { Facts, type Obj } from './model.ts';

// The three kernel calls the home needs. The oracle and the stub's kernel
// name them differently, so each side passes its own.
export interface HomeKernel {
  facts(state: Value): Facts;
  check(state: Value, request: Obj, action: Obj, resource: number): boolean;
  apply(state: Value, actor: Obj, command: Obj, now: number): Obj;
}

// The state after the home page of `space` is created, and the kernel id of
// that page. The kernel makes the same facts whoever creates the page, so the
// first active user who may create in the space does. Undefined when nobody
// may (or the space is gone): the caller decides what that means.
export function withHome(kernel: HomeKernel, state: Value, space: number, now: number): { state: Value; home: number } | undefined {
  const before = kernel.facts(state);

  if (!before.alive(space)) return undefined;

  for (const user of before.objects('KnownUser')) {
    if (!before.active(user)) continue;
    const request: Obj = { $: 'Request', subject: { $: 'User', id: user }, now, link: { $: 'None' } };

    if (!kernel.check(state, request, { $: 'Create' }, space)) continue;
    const out = kernel.apply(state, { $: 'Person', id: user }, { $: 'CreatePage', parent: space }, now);

    if (out.$ !== 'Accepted') continue;
    const [page] = Facts.created(before, kernel.facts(out.state), ['Page']);

    if (page) return { state: out.state, home: page[1] };
  }

  return undefined;
}
