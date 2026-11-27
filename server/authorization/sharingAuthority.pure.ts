import type * as T from '../authz/types.js';
import * as K from '../authz/kernel.js';
import { snapshot } from '../authz/replay.js';
import { actorOwner } from '../authz/subjects.js';

export function maySharePeople(state: T.State, actor: T.Actor, resource: number): boolean {
  const owner = actorOwner(snapshot(state), actor);

  return owner.$ === 'Some' && K.apply(state, actor, { $: 'Grant', resource, grantee: { $: 'User', id: owner.value }, role: 1 }, 0).$ === 'Accepted';
}
