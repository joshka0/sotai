import type * as T from '../authz/types.js';
import * as D from '../authz/delegation.js';
import * as Auth from '../authz/authority.js';
import * as F from '../authz/facts.js';

export function tokenGrantDecision(xs: T.Fact[], agent: number, resource: number, grantee: T.Subject, rank: number, revoke: boolean): T.Decision {
  if (!Auth.can(xs, { $: 'Token', id: agent }, { $: 'Share' }, resource)) return { $: 'Reject', reason: { $: 'Forbidden' } };
  const owner = F.numberValue(F.field(xs, { $: 'AgentOwner' }, agent));
  const decision = D.grantDecision(xs, owner, resource, grantee, rank, revoke);

  if (decision.$ === 'Reject' || revoke || grantee.$ === 'User' || grantee.$ === 'Group') return decision;

  return { $: 'Reject', reason: { $: 'Invalid' } };
}
