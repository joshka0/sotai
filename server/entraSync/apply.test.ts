/**
 * Applying group members when one of them is a Microsoft-linked local account (ADR 0028, linked accounts): the
 * account is left out and returned as linked, so the kernel writes the rest of the group instead of refusing it.
 * Real PostgreSQL: `DATABASE_URL=… npx vitest run server/entraSync/apply.test.ts`.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setUpTestSchema } from '../db/testSchema.js';
import { query } from '../db/pool.js';
import * as S from '../authorization/store.js';
import { snapshot } from '../authz/replay.js';
import { flag } from '../authz/facts.js';
import { members as groupMembers } from '../authz/group-views.js';
import { provisionUser } from '../authorization/syncUsers.js';
import { createGroup } from '../authorization/syncGroups.js';
import { createUser } from '../fixture.js';
import type { SyncEmailProofs } from '../auth/graphEmailProofs.js';
import { applyItem } from './apply.js';
import { startGeneration } from './runStore.js';
import { loadKnown } from './known.js';

const SYNCED = 'oid-synced', LINKED = 'oid-linked';

const proofs = {} as SyncEmailProofs;

describe('applyItem with a linked account (real PG)', () => {
  let teardown: () => Promise<void>;
  let linkedId: string, syncedNat: number, group: number, generation: number;
  beforeAll(async () => {
    teardown = await setUpTestSchema();
    const syncedId = await S.transaction(() => provisionUser({ oid: SYNCED, email: 'synced@acme.example', name: 'Synced', active: true }));
    syncedNat = await S.id('user', syncedId);
    linkedId = (await createUser({ email: 'linked@acme.example', name: 'Linked', isAdmin: false })).id;
    await query(`INSERT INTO accounts (account_id, provider_id, user_id, created_at, updated_at) VALUES ($1, 'entra', $2, now(), now())`, [LINKED, linkedId]);
    group = await S.transaction(() => createGroup('group-1', 'Writers'));
    generation = await startGeneration();
  });
  afterAll(async () => teardown?.());

  it('the planner reads the linked oid as linked, not as a synced user', async () => {
    const known = await loadKnown({ users: new Map(), groups: new Map(), assignments: 0 });
    expect([...known.linked]).toEqual([LINKED]);
    expect(known.users.map(u => u.oid)).toEqual([SYNCED]);
  });

  it('writes the group without the linked account, then settles; a join for it changes nothing', async () => {
    const item = { kind: 'setMembers' as const, target: 'group-1', members: [LINKED, SYNCED] };
    expect(await applyItem(item, generation, proofs)).toMatchObject({ changed: true, unresolved: [], linked: [LINKED] });
    const facts = snapshot((await S.current()).state);
    expect(groupMembers(facts, facts, group).map(m => m.subject)).toEqual([syncedNat]);
    expect(await applyItem(item, generation, proofs)).toMatchObject({ changed: false, linked: [LINKED] });

    const join = { kind: 'convert' as const, target: LINKED, oid: LINKED, email: 'linked@acme.example', name: 'Linked' };
    expect(await applyItem(join, generation, proofs)).toMatchObject({ changed: false, linked: [LINKED] });
    const after = snapshot((await S.current()).state);
    expect(flag(after, { $: 'SyncedUser' }, await S.id('user', linkedId))).toBe(false);
  });
});
