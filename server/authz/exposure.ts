/** Pure port of authz/kernel/exposure.bend. */
import type * as T from './types.js';
import * as Tree from './tree.js';
import * as V from './views.js';
import * as M from './mutations.js';
// Rules 66/78 compare users and anonymous, at the server decision time.

export function gainsNodes(ids: number[], before: T.Fact[], after: T.Fact[], q: T.Request, root: number): boolean {
  return ids.some(r => Tree.alive(before, r) && Tree.beneath(before, root, r) && !V.can(before, q, { $: 'Read' }, r) && V.can(after, q, { $: 'Read' }, r));
}
// Credentials are finite: no link, or a link recorded in this log projection.

export function gainsLinks(scan: T.Fact[], before: T.Fact[], after: T.Fact[], who: T.Subject, now: number, root: number): boolean {
  return scan.some(h => h.relation.$ === 'LinkTarget' && gainsNodes(V.candidates(before), before, after, { $: 'Request', subject: who, now, link: { $: 'Some', value: h.object } }, root));
}

export function gainsSubject(before: T.Fact[], after: T.Fact[], who: T.Subject, now: number, root: number): boolean {
  return gainsNodes(V.candidates(before), before, after, { $: 'Request', subject: who, now: now, link: { $: 'None' } }, root) || gainsLinks(before, before, after, who, now, root);
}

export function gainsSubjects(scan: T.Fact[], before: T.Fact[], after: T.Fact[], now: number, root: number): boolean {
  return scan.some(h => h.relation.$ === 'KnownUser' && gainsSubject(before, after, { $: 'User', id: h.object }, now, root));
}

export function widens(xs: T.Fact[], root: number, destination: number, now: number): boolean {
  const after = M.move(xs, root, destination);

  return gainsSubject(xs, after, { $: 'Anonymous' }, now, root) || gainsSubjects(xs, xs, after, now, root);
}
