/** The planner and a Microsoft link: a linked account stays local (ADR 0028, linked accounts). Pure, no database. */
import { describe, expect, it } from 'vitest';
import type { Directory } from './directory.js';
import { planSync, type Known } from './plan.js';

const SYNCED = 'oid-synced', JOINER = 'oid-joiner', LINKED = 'oid-linked';

const person = (oid: string) => ({ oid, name: oid, email: `${oid}@acme.example`, accountEnabled: true });

describe('planSync with a linked account', () => {
  it('plans no join for the linked oid, leaves it out of the group, and reports it once', async () => {
    const directory: Directory = {
      users: new Map([SYNCED, JOINER, LINKED].map(oid => [oid, person(oid)])),
      groups: new Map([['group-1', { id: 'group-1', name: 'Writers', members: new Set([SYNCED, JOINER, LINKED]) }]]),
      assignments: 1,
    };

    const known: Known = {
      users: [{ id: 'u-synced', oid: SYNCED, email: `${SYNCED}@acme.example`, name: SYNCED, syncDisabled: false }],
      groups: [{ key: 'group-1', name: 'Writers', members: new Set([SYNCED]) }],
      emailOwners: new Map([[`${LINKED}@acme.example`, 'u-linked']]),
      linked: new Set([LINKED]),
    };

    const plan = await planSync(directory, known, async () => false);
    expect(plan.items).toEqual([
      { kind: 'provision', target: JOINER, oid: JOINER, name: JOINER, email: `${JOINER}@acme.example` },
      { kind: 'setMembers', target: 'group-1', members: [JOINER, SYNCED] },
    ]);
    expect(plan.refused).toEqual([{ kind: 'convert', target: LINKED, reason: 'linked_local_account' }]);

    // Once the joiner is synced, the group already matches without the linked account: nothing to do.
    const settled = await planSync(directory, {
      ...known,
      users: [...known.users, { id: 'u-joiner', oid: JOINER, email: `${JOINER}@acme.example`, name: JOINER, syncDisabled: false }],
      groups: [{ key: 'group-1', name: 'Writers', members: new Set([SYNCED, JOINER]) }],
    }, async () => false);

    expect(settled.items).toEqual([]);
    expect(settled.refused).toEqual([{ kind: 'convert', target: LINKED, reason: 'linked_local_account' }]);
  });
});
