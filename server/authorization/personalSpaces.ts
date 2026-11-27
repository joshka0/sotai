// Personal spaces (ADR 0047 "Personal space", JOS-38): the administrator's batch that hands each active person a
// personal space. Per person, one authorization transaction: create the space (the administrator becomes its
// manager, rule 30), then one AdminBatch that grants the owner manager and revokes the administrator's own grant
// (rule 108). A refused person gets nothing: the transaction rolls back, and the answer names them.
import type { FastifyInstance } from 'fastify';
import type { PersonalSpacesResult } from '../../shared/personalSpaces.js';
import type { User } from '../../shared/contracts.js';
import { requireIdentity } from '../auth/identity.js';
import { listUsers } from '../auth/store.js';
import { assertNotDemoAccount } from '../demo.js';
import { snapshot } from '../authz/replay.js';
import { active, admin } from '../authz/subjects.js';
import type * as T from '../authz/types.js';
import { seedSpaceHome } from '../spaceHome.js';
import * as storage from '../storage.js';
import { actorFrom } from './identity.js';
import { needingPersonalSpace } from './personalSpaces.pure.js';
import * as S from './store.js';

const MANAGER = 4;

/**
 * Creates `owner`'s personal space as `actor`, an instance administrator. Null when the owner already has one: the
 * list of people is read before the queue, so a concurrent batch may have made it meanwhile. Throws
 * `S.AuthorizationError` on a refusal.
 */
async function handOver(actor: Extract<T.Actor, { $: 'Person' }>, adminUser: User, owner: User): Promise<string | null> {
  return S.transaction(async () => {
    // ADR 0014 write fence: the space names its owner, so the owner's enabled row is locked in this transaction, after
    // the queue was entered. A removal of the owner then commits before this check or after this space.
    const fence = await S.transactionDb().query('SELECT 1 FROM users WHERE id = $1 AND disabled = false FOR SHARE', [owner.id]);

    if (fence.rowCount !== 1) throw new S.AuthorizationError(409, 'inactive');

    if ((await storage.personalSpaceOwners()).has(owner.id)) return null;
    const ownerNat = await S.id('user', owner.id);

    if (!active(snapshot((await S.current()).state), ownerNat)) throw new S.AuthorizationError(409, 'inactive');
    const nat = await S.fresh('node');
    await S.apply(actor, { $: 'CreateSpace' });
    const space = await storage.createPersonalSpace(owner, adminUser.id);
    await S.bind('node', space.slug, nat);
    await S.saveNode({ id: space.slug, parent: 'instance', type: 'space', space: space.slug, path: '', name: space.name, deleted: false });
    await seedSpaceHome(actor, space.slug, space.name);

    // The administrator's own personal space keeps them as its manager; anyone else's gets the owner instead.
    if (owner.id !== adminUser.id) {
      await S.apply(actor, { $: 'AdminBatch', changes: [
        { $: 'SpaceGrant', space: nat, grantee: { $: 'User', id: ownerNat }, role: MANAGER },
        { $: 'SpaceRevoke', space: nat, grantee: { $: 'User', id: actor.id } },
      ] });
    }

    return space.slug;
  });
}

export async function registerPersonalSpaces(app: FastifyInstance): Promise<void> {
  app.post('/api/admin/personal-spaces', { onRequest: async (request, reply) => {
    // A browser session only: tokens and assistant runs never create spaces for people.
    if (/^Bearer(?:\s|$)/i.test(request.headers.authorization ?? '')) throw new S.AuthorizationError(403, 'forbidden');
    await requireIdentity(request, reply);

    if (request.identity?.kind !== 'session') throw new S.AuthorizationError(403, 'forbidden');
  } }, async (request): Promise<PersonalSpacesResult> => {
    const actor = await actorFrom(request);

    if (actor.$ !== 'Person' || !admin(snapshot((await S.current()).state), actor.id)) throw new S.AuthorizationError(403, 'forbidden');
    const adminUser = request.authUser!;
    assertNotDemoAccount(adminUser, 'Creating personal spaces');
    const people = needingPersonalSpace((await listUsers()).map(user => ({ ...user, disabled: user.disabled ?? false, isSystem: user.isSystem ?? false })), await storage.personalSpaceOwners());
    const result: PersonalSpacesResult = { created: [], refused: [] };

    for (const person of people) {
      try {
        const slug = await handOver(actor, adminUser, person);

        if (slug !== null) result.created.push({ userId: person.id, slug });
      } catch (error) {
        if (!(error instanceof S.AuthorizationError)) throw error;
        result.refused.push({ userId: person.id, reason: error.reason });
      }
    }

    return result;
  });
}
