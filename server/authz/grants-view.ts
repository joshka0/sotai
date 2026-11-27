/** Pure port of authz/kernel/grants-view.bend. */
import type * as T from './types.js';
import * as F from './facts.js';
import * as S from './subjects.js';
import * as Tree from './tree.js';
import * as V from './views.js';
import * as R from './replay.js';
// This view exposes grant tuples, never content, under rule 59.

export function grants(xs: T.Fact[], r: number): T.Fact[] {
  return xs.filter(h => h.object === r && (F.sameRelation(h.relation, { $: 'GrantUser' }) || F.sameRelation(h.relation, { $: 'GrantGroup' }) || F.sameRelation(h.relation, { $: 'GrantAgent' })));
}

export function mayList(xs: T.Fact[], req: T.Request, r: number): boolean {
  if (req.$ === 'Request' && req.subject.$ === 'User') {
    const u = req.subject.id;
    const now = req.now;
    const link = req.link;

    return S.admin(xs, u) || V.can(xs, req, { $: 'Manage' }, r);
  }

  return false;
}

export function listGrants(state: T.State, req: T.Request, r: number): T.GrantAnswer {
  return Tree.alive(R.snapshot(state), r) && V.visible(R.snapshot(state), req, r) && mayList(R.snapshot(state), req, r) ? { $: 'GrantResults', grants: grants(R.snapshot(state), r) } : { $: 'GrantsNotFound' };
}
