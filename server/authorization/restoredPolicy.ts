/** Retain source policy while allocating fresh restored resource ids. */
import type * as T from '../authz/types.js';
import { snapshot } from '../authz/replay.js';
import { flag } from '../authz/facts.js';
import { forObject } from '../authz/fact-index.js';
import { conflict } from '../errors.js';
import type { TrashRow } from '../trash/service.js';
import * as S from './store.js';

export interface TrashPolicy {
  path: string;
  type: 'space' | 'folder' | 'page';
  restricted: boolean;
  grants: Array<{ grantee: T.Subject; role: number }>;
}

export function recordPolicy(state: T.State, nodes: S.Node[], ids: S.Id[]): TrashPolicy[] {
  const facts = snapshot(state);
  const numbers = new Map(ids.filter(i => i.kind === 'node').map(i => [i.id, i.nat]));
  const policies: TrashPolicy[] = [];

  for (const node of nodes) {
    if (node.type === 'instance') continue;
    const nat = numbers.get(node.id);

    if (nat === undefined) throw conflict('trash resource has no kernel id');
    const grants: TrashPolicy['grants'] = [];

    for (const fact of forObject(facts, nat)) {
      const rel = fact.relation.$;

      if (rel === 'GrantUser' || rel === 'GrantGroup' || rel === 'GrantAgent') {
        grants.push({ grantee: { $: rel === 'GrantUser' ? 'User' : rel === 'GrantGroup' ? 'Group' : 'Agent', id: fact.subject }, role: fact.value });
      }
    }

    policies.push({ path: node.path, type: node.type, restricted: flag(facts, { $: 'Restricted' }, nat), grants });
  }

  return policies;
}

function validate(policies: TrashPolicy[]): TrashPolicy[] {
  if (!Array.isArray(policies) || policies.length === 0) throw conflict('trash access policy is unavailable');
  const keys = new Set<string>();

  for (const policy of policies) {
    if (!policy || !['space', 'folder', 'page'].includes(policy.type) || typeof policy.path !== 'string' || typeof policy.restricted !== 'boolean' || !Array.isArray(policy.grants)) throw conflict('invalid trash access policy');
    const key = `${policy.type}:${policy.path}`;

    if (keys.has(key)) throw conflict('duplicate trash access policy');
    keys.add(key);

    for (const grant of policy.grants) {
      if (!grant?.grantee || !['User', 'Group', 'Agent'].includes(grant.grantee.$) || !('id' in grant.grantee) || !Number.isSafeInteger(grant.grantee.id) || grant.grantee.id < 0 || !Number.isSafeInteger(grant.role) || grant.role < 1 || grant.role > 4) throw conflict('invalid trash access grant');
    }
  }

  return policies;
}

/** A trash row carries the source policy recorded at delete time. A row without it cannot be restored. */
export function sourcePolicy(row: TrashRow): TrashPolicy[] {
  if (row.payload?.policy === undefined) throw conflict('trash access policy is unavailable');

  return validate(row.payload.policy);
}

export async function applyRestoredPolicy(actor: T.Actor, space: string, policies: TrashPolicy[], before: ReadonlySet<string>, mapPath: (old: string) => string | undefined): Promise<void> {
  const nodes = (await S.current()).nodes.filter(n => !n.deleted && n.space === space && !before.has(n.id));
  const mapped = new Map(policies.map(policy => [`${policy.type}:${mapPath(policy.path)}`, policy]));

  // Missing source files have no fresh node; every restored page needs source policy.
  const targets = nodes.flatMap(node => {
    const policy = mapped.get(`${node.type}:${node.path}`);

    if (!policy && node.type === 'page') throw conflict('restored page has no source policy');

    return policy ? [{ policy, node }] : [];
  });

  for (const { policy, node } of targets) {
    const resource = await S.id('node', node.id);

    if (policy.restricted) await S.apply(actor, { $: 'Restrict', resource });

    for (const grant of policy.grants) {
      if (actor.$ === 'Person' && grant.grantee.$ === 'User' && grant.grantee.id === actor.id) continue;
      await S.apply(actor, { $: 'Grant', resource, ...grant });
    }
  }

  // Retire temporary restriction-manager grants only after all other writes.
  for (const { policy, node } of targets.reverse()) {
    if (actor.$ !== 'Person') continue;
    const resource = await S.id('node', node.id);
    const own = policy.grants.find(g => g.grantee.$ === 'User' && g.grantee.id === actor.id);

    if (own) await S.apply(actor, { $: 'Grant', resource, ...own });
    else if (policy.restricted) await S.apply(actor, { $: 'Revoke', resource, grantee: { $: 'User', id: actor.id } });
  }
}
