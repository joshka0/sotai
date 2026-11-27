import type { FastifyInstance } from 'fastify';
import { accessBatchBodySchema, type AccessBatchResult, type AccessMatrix } from '../../shared/accessBatch.js';
import { requireIdentity } from '../auth/identity.js';
import { assertNotDemoAccount } from '../demo.js';
import * as K from '../authz/kernel.js';
import type * as T from '../authz/types.js';
import { snapshot } from '../authz/replay.js';
import { admin, groupExists } from '../authz/subjects.js';
import { actorFrom } from './identity.js';
import * as S from './store.js';
import { spaceKinds } from '../storage.js';

const roles = ['none', 'viewer', 'commenter', 'editor', 'manager'];

export async function registerAccessBatch(app: FastifyInstance): Promise<void> {
  app.get('/api/admin/access/matrix', { onRequest: async (request, reply) => {
    if (/^Bearer(?:\s|$)/i.test(request.headers.authorization ?? '')) throw new S.AuthorizationError(403, 'forbidden');
    await requireIdentity(request, reply);

    if (request.identity?.kind !== 'session') throw new S.AuthorizationError(403, 'forbidden');
  } }, async (request): Promise<AccessMatrix> => {
    const actor = await actorFrom(request);
    const data = await S.current();
    const facts = snapshot(data.state);

    if (actor.$ !== 'Person' || !admin(facts, actor.id)) throw new S.AuthorizationError(403, 'forbidden');
    const groups = data.ids.filter(id => id.kind === 'group' && groupExists(facts, id.nat)).map(id => ({ id: id.id, name: typeof id.metadata.displayName === 'string' ? id.metadata.displayName : id.id }));
    const spaces: AccessMatrix['spaces'] = [];
    const kinds = await spaceKinds();

    for (const node of data.nodes.filter(node => node.type === 'space' && !node.deleted)) {
      const nat = data.ids.find(id => id.kind === 'node' && id.id === node.id)?.nat;
      const grants: AccessMatrix['spaces'][number]['grants'] = [];

      for (const fact of facts) {
        if (fact.object !== nat || (fact.relation.$ !== 'GrantUser' && fact.relation.$ !== 'GrantGroup')) continue;
        const type = fact.relation.$ === 'GrantUser' ? 'user' : 'group';
        const id = data.ids.find(item => item.kind === type && item.nat === fact.subject)?.id;
        const role = roles[fact.value];

        if (id && (role === 'viewer' || role === 'commenter' || role === 'editor' || role === 'manager')) grants.push({ type, id, role });
      }

      const kind = kinds.get(node.id);
      const entry: AccessMatrix['spaces'][number] = { id: node.id, name: node.name, kind: kind?.kind ?? 'team', grants };

      if (kind?.ownerId) entry.owner = kind.ownerId;
      spaces.push(entry);
    }

    return { groups, spaces };
  });
  app.post('/api/admin/access/batch', { onRequest: async (request, reply) => {
    if (/^Bearer(?:\s|$)/i.test(request.headers.authorization ?? '')) throw new S.AuthorizationError(403, 'forbidden');
    await requireIdentity(request, reply);

    if (request.identity?.kind !== 'session') throw new S.AuthorizationError(403, 'forbidden');
  } }, async (request): Promise<AccessBatchResult> => S.transaction(async () => {
    const actor = await actorFrom(request);

    if (actor.$ !== 'Person' || !admin(snapshot((await S.current()).state), actor.id)) throw new S.AuthorizationError(403, 'forbidden');
    assertNotDemoAccount(request.authUser!, 'Changing access');
    const parsed = accessBatchBodySchema.safeParse(request.body);

    if (!parsed.success) S.invalid();

    const changes: T.SpaceChange[] = await Promise.all(parsed.data.changes.map(async change => {
      const resource = await S.id('node', change.space);
      const subject = change.subject;
      const grantee: T.Subject = subject.type === 'anonymous' ? { $: 'Anonymous' } : { $: subject.type === 'user' ? 'User' : subject.type === 'group' ? 'Group' : 'Agent', id: await S.id(subject.type, subject.id) };
      const rank = roles.indexOf(change.role);

      return change.role === 'none' ? { $: 'SpaceRevoke', space: resource, grantee } : { $: 'SpaceGrant', space: resource, grantee, role: rank < 0 ? 0 : rank };
    }));

    const command: T.Command = { $: 'AdminBatch', changes };
    const result = K.apply((await S.current()).state, actor, command, Date.now());

    if (result.$ === 'Rejected') {
      if (result.reason.$ === 'BatchRefused') return { ok: false, refusals: result.reason.refusals.map(refusal => ({ index: refusal.index, reason: refusal.reason.$ })) };
      throw new S.AuthorizationError(result.reason.$ === 'Forbidden' ? 403 : 400, result.reason.$.toLowerCase());
    }

    await S.apply(actor, command);

    return { ok: true };
  }));
}
