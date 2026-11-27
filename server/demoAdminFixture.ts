import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll } from 'vitest';
import * as authStore from './fixture.js';
import { deleteTestSpace } from './db/testSchema.js';
import * as invites from './invites.js';
import * as storage from './fixture.js';
import { __resetDemoLimitsForTests } from './demoLimits.js';
import { __resetDemoConfigForTests } from './demo.js';
import { sessionHeadersFor } from './auth/testSessions.js';
import { app } from './demoFixture.js';

    // The shared demo login is a space admin (so it can edit `.agent`); a destructive space-admin action under it must be refused.
    export const DEMO_MSG = /is disabled in the public demo/;

    export let demoSpaceAdminHeaders: Record<string, string>;

    export let realSpaceAdminHeaders: Record<string, string>;

    export let demoSpaceAdminId: string;

    export let realSpaceAdminId: string;

    export const spaces: string[] = [];


    /** A fresh space where both the demo account and the ordinary user are admins, with one other member, one invite and one `.agent` page. */
    export async function freshSpace() {
      const stamp = `${Date.now()}-${randomBytes(3).toString('hex')}`;
      const space = await storage.createSpace(`Guards ${stamp}`, realSpaceAdminId);
      spaces.push(space.slug);
      await authStore.setMembership(space.slug, demoSpaceAdminId, 'admin');
      await authStore.setMembership(space.slug, realSpaceAdminId, 'admin');
      const other = await authStore.createUser({ email: `member-${stamp}@real.test`, name: 'Member', isAdmin: false });
      await authStore.setMembership(space.slug, other.id, 'viewer');
      const invite = await invites.createInvite({ grants: [{ node: space.slug, role: 'viewer' }], isAdmin: false, email: `invitee-${stamp}@real.test`, expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) }, realSpaceAdminId, 'http://localhost');
      const page = await storage.createPage({ space: space.slug, parentPath: '', title: `Page ${stamp}`, kind: 'doc' });
      const agent = await storage.createPage({ space: space.slug, parentPath: '.agent', title: `Rules ${stamp}`, kind: 'doc' });
      await authStore.setAccess((await authStore.findUserById(realSpaceAdminId))!, await storage.requireEntry(agent.id), 'restricted', []);

      return { slug: space.slug, otherId: other.id, inviteId: invite.id, pageId: page.id, agentId: agent.id };
    }

    export type Fixture = Awaited<ReturnType<typeof freshSpace>>;


    export interface Case {
      name: string;
      method: 'PUT' | 'POST' | 'PATCH' | 'DELETE';
      url: (f: Fixture) => string;
      payload?: (f: Fixture) => unknown;
      /** Space admins are gated on the space; some routes (rename/delete a space, trash settings) are instance-admin only, so the allowed side needs the real instance admin. */
      instanceAdmin?: boolean;
      /** Already refused for EVERY user in demo mode (assertNotDemo), so the ordinary-admin check does not apply. */
      blockedForAll?: boolean;
    }

    export const CASES: Case[] = [
      { name: 'delete a space', method: 'DELETE', url: (f) => `/api/admin/spaces/${f.slug}`, instanceAdmin: true },
      { name: 'rename a space', method: 'PATCH', url: (f) => `/api/admin/spaces/${f.slug}`, payload: () => ({ name: 'Renamed' }), instanceAdmin: true },
      { name: 'set a member role', method: 'PUT', url: (f) => `/api/nodes/${f.slug}/grants/user/${f.otherId}`, payload: () => ({ role: 'editor' }) },
      { name: 'set its own role', method: 'PUT', url: (f) => `/api/nodes/${f.slug}/grants/user/${f.otherId}`, payload: () => ({ role: 'viewer' }) },
      { name: 'remove a member', method: 'DELETE', url: (f) => `/api/nodes/${f.slug}/grants/user/${f.otherId}` },
      { name: 'revoke an invite', method: 'DELETE', url: (f) => `/api/invites/${f.inviteId}`, instanceAdmin: true },
      { name: 'page permissions', method: 'PUT', url: (f) => `/api/nodes/${f.pageId}/restriction` },
      { name: 'purge one trash item', method: 'DELETE', url: () => '/api/trash/00000000-0000-4000-8000-000000000000' },
      { name: 'empty the trash', method: 'DELETE', url: (f) => `/api/trash?space=${f.slug}` },
      { name: 'trash retention', method: 'PUT', url: () => '/api/trash/settings', payload: () => ({ retentionDays: 30 }), instanceAdmin: true },
    ];


    export async function call(c: Case, f: Fixture, cookie: Record<string, string>) {
      return app.inject({ method: c.method, url: c.url(f), headers: { ...cookie }, payload: c.payload ? (c.payload(f) as object) : undefined });
    }

export function adminFixture():void {


    beforeAll(async () => {
      const demoEditor = await authStore.findUserByEmail('editor@demo.test');
      const real = await authStore.findUserByEmail('person@real.test');
      demoSpaceAdminId = demoEditor!.id;
      realSpaceAdminId = real!.id;
      const cookie = async (id: string) => await sessionHeadersFor(id);
      demoSpaceAdminHeaders = await cookie(demoSpaceAdminId);
      realSpaceAdminHeaders = await cookie(realSpaceAdminId);
    });


    afterAll(async () => {
      for (const slug of spaces) await deleteTestSpace(slug);
    });
}
