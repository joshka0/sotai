// Builds the state of the SCIM gate through real HTTP routes only:
// the bootstrap admin signs up, a local password account accepts an
// invitation, Microsoft users sign in through the OIDC mock of e2e/auth
// (each with its own oid claim, their Entra object id),
// and synced groups come from POST /scim/v2/Groups.

import { randomUUID } from 'node:crypto';
import * as auth from '../auth/client.ts';
import { GROUP_SCHEMA, patchOp, V2, type Res, type ScimClient } from './scim.ts';
import { signInWithMicrosoft } from './world.ts';

export interface Person {
  email: string;
  id: string;
  oid?: string; // Entra object id that the user's ID token carried
}

export const MS_GROUP_SCHEMA = 'http://schemas.microsoft.com/2006/11/ResourceManagement/ADSCIM/2.0/Group';

export const BULK_GROUPS = 104; // with the named groups: more than 100, so the page cap shows

// Display names that stress the filter parser (items 21, 24, 26).
export const NAMES = {
  platform: 'Platform Engineering',
  ops: 'Ops and Reliability',
  quote: 'Engineering "Platform" Leads',
  data: 'Data Guild',
  unicode: 'Équipe Plateforme',
  council: 'Security Council',
  temporary: 'Temporary Reviewers',
} as const;

export type NamedGroup = keyof typeof NAMES;

export class Fixture {
  problems: string[] = [];
  admin?: Person & { cookie: string };
  local?: Person & { cookie: string };
  // alice stays active, bob is disabled by SCIM, carol is removed by SCIM, dave and erin stay active.
  ms: Partial<Record<'alice' | 'bob' | 'carol' | 'dave' | 'erin', Person>> = {};
  seedCalls: { disableBob?: Res; removeCarol?: Res } = {};
  localGroup?: { key: string; name: string };
  // The synced groups that the server must list now: key -> display name.
  groups = new Map<string, string>();
  key = {} as Record<NamedGroup, string>;

  constructor(readonly scim: ScimClient) {}

  problem(text: string) {
    this.problems.push(text);
  }

  async createGroup(displayName: string, externalId = randomUUID()): Promise<Res> {
    const r = await this.scim.post(`${V2}/Groups`, { schemas: [GROUP_SCHEMA, MS_GROUP_SCHEMA], externalId, displayName, meta: { resourceType: 'Group' } });

    if (r.status === 201) this.groups.set(externalId, displayName);

    return r;
  }

  async build() {
    const { r, browser } = await auth.signup(auth.bootstrapEmail);
    const cookie = browser.cookie;

    if (r.status < 200 || r.status >= 300 || !cookie) return this.problem(`bootstrap admin sign-up answered ${r.status}`);
    const admin = (await auth.listUsers(cookie)).find((u) => u.email === auth.bootstrapEmail);

    if (!admin?.id) return this.problem('bootstrap admin is not listed by /api/users');
    this.admin = { email: auth.bootstrapEmail, id: admin.id, cookie };

    try {
      const local = await auth.member({ id: admin.id, email: auth.bootstrapEmail, cookie }, 'local.ana@example.com');
      this.local = { email: local.email, id: local.id, cookie: local.cookie };
    } catch (e) {
      this.problem(`local password account: ${(e as Error).message}`);
    }

    for (const name of ['alice', 'bob', 'carol', 'dave', 'erin'] as const) {
      const email = `ms.${name}@example.com`;

      try {
        const oid = randomUUID();
        const { user } = await signInWithMicrosoft(email, oid);

        if (user?.email !== email) throw new Error(`no session for ${email}`);
        this.ms[name] = { email, id: user.id, oid };
      } catch (e) {
        this.problem(`Microsoft sign-in of ${name}: ${(e as Error).message}`);
      }
    }

    // Microsoft sends PascalCase operations and a boolean active.
    const { bob, carol } = this.ms;

    if (bob) this.seedCalls.disableBob = await this.scim.patch(`${V2}/Users/${encodeURIComponent(bob.id)}`, patchOp('Replace', 'active', false));

    if (carol) this.seedCalls.removeCarol = await this.scim.delete(`${V2}/Users/${encodeURIComponent(carol.id)}`);

    const key = `local-staff-${randomUUID().slice(0, 8)}`;
    const made = await auth.http('/api/groups', 'POST', { key, name: 'Local Staff' }, { cookie });

    if (made.status === 201) this.localGroup = { key, name: 'Local Staff' };
    else this.problem(`local group create answered ${made.status}`);

    for (const name of Object.keys(NAMES) as NamedGroup[]) {
      const externalId = randomUUID();
      const g = await this.createGroup(NAMES[name], externalId);

      if (g.status === 201) this.key[name] = externalId;
      else this.problem(`POST /Groups of "${NAMES[name]}" answered ${g.status}`);
    }

    for (let from = 0; from < BULK_GROUPS; from += 8) {
      const batch = Array.from({ length: Math.min(8, BULK_GROUPS - from) }, (_, i) => this.createGroup(`Bulk group ${String(from + i + 1).padStart(3, '0')}`));

      for (const g of await Promise.all(batch)) if (g.status !== 201) this.problem(`bulk POST /Groups answered ${g.status}`);
    }
  }
}
