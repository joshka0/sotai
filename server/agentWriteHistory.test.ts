/**
 * `.agent/**` write contract, history and trash. A person who administered the space, changed `.agent` and was
 * then demoted cannot use their personal history to undo that change, and cannot restore from the trash what they
 * deleted there: refused, and the `.agent` pages stay as the administrator left them. While they are an
 * administrator, undo and restore work. In `notes/.agent/` an editor undoes and restores freely. Real
 * PostgreSQL and the real HTTP routes: `DATABASE_URL=… npx vitest run server/agentWriteHistory.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import type { User } from '../shared/contracts.js';
import { sessionHeadersFor } from './auth/testSessions.js';
import { useAgentWorld } from './agentHidden.fixture.js';
import * as storage from './fixture.js';

describe('.agent write contract: undo and trash restore after losing the admin role (real PG)', () => {
  const w = useAgentWorld();

  async function asUser(user: User, method: 'GET' | 'POST' | 'DELETE' | 'PUT', url: string, payload?: Record<string, unknown>) {
    const res = await w.app.inject({ method, url, payload, headers: await sessionHeadersFor(user.id) });

    return { status: res.statusCode, text: res.body, json: () => res.json() };
  }

  async function formerAdmin(): Promise<User> {
    const user = await storage.createUser({ email: `former-${Date.now()}-${Math.random()}@agent-hidden.local`, name: 'Former admin', isAdmin: false });
    await storage.setMembership(w.space, user.id, 'admin');

    return user;
  }

  const demote = (user: User) => storage.setMembership(w.space, user.id, 'editor');

  const lastChange = async (user: User, action: string) => {
    const changes = (await asUser(user, 'GET', `/api/spaces/${w.space}/changes?limit=20`)).json().changes as Array<{ id: string; action: string }>;

    return changes.find((c) => c.action === action)!.id;
  };

  it('control: while they administer the space, undoing a move into .agent works (and moves it back out)', async () => {
    const admin = await formerAdmin();
    const page = await w.put('history-control.md', '# History control\n');
    expect((await asUser(admin, 'POST', `/api/pages/${page}/move`, { toParentPath: '.agent' })).status).toBe(200);
    const undo = await asUser(admin, 'POST', `/api/spaces/${w.space}/changes/${await lastChange(admin, 'page.move')}/undo`);
    expect(undo.status, undo.text.slice(0, 160)).toBe(200);
    expect((await w.call('editor', 'GET', `/api/pages/${page}`)).status, 'back out of .agent, the editor reads it').toBe(200);
  });

  it('after the demotion, undoing their own move into .agent is refused and the page stays hidden', async () => {
    const admin = await formerAdmin();
    const page = await w.put('history-moved.md', '# History moved\n');
    expect((await asUser(admin, 'POST', `/api/pages/${page}/move`, { toParentPath: '.agent' })).status).toBe(200);
    const change = await lastChange(admin, 'page.move');
    await demote(admin);

    const undo = await asUser(admin, 'POST', `/api/spaces/${w.space}/changes/${change}/undo`);
    expect(undo.status, undo.text.slice(0, 160)).toBeGreaterThanOrEqual(400);
    expect(undo.status).toBeLessThan(500);
    expect((await w.call('spaceAdmin', 'GET', `/api/pages/${page}`)).json().path).toBe('.agent/history-moved.md');
    expect((await w.call('editor', 'GET', `/api/pages/${page}`)).status).toBe(404);
  });

  it('after the demotion, undoing their own deletion of a .agent page is refused and the page stays gone', async () => {
    const admin = await formerAdmin();
    const page = await w.put('.agent/history-deleted.md', '# History deleted\n\nrules\n');
    expect((await asUser(admin, 'DELETE', `/api/pages/${page}`)).status).toBe(200);
    const change = await lastChange(admin, 'page.delete');
    await demote(admin);

    const undo = await asUser(admin, 'POST', `/api/spaces/${w.space}/changes/${change}/undo`);
    expect(undo.status, undo.text.slice(0, 160)).toBeGreaterThanOrEqual(400);
    expect(undo.status).toBeLessThan(500);
    expect(await w.snapshot()).not.toContain('history-deleted');
  });

  it('after the demotion, restoring their own deleted .agent page from the trash is refused and the page stays gone', async () => {
    const admin = await formerAdmin();
    const page = await w.put('.agent/trash-deleted.md', '# Trash deleted\n\nrules\n');
    expect((await asUser(admin, 'DELETE', `/api/pages/${page}`)).status).toBe(200);
    const items = (await asUser(admin, 'GET', `/api/trash?space=${w.space}`)).json().items as Array<{ id: string; path?: string; title?: string }>;
    const item = items.find((i) => JSON.stringify(i).includes('Trash deleted'))!;
    expect(item, 'the control: the deletion is in the trash while they administer the space').toBeDefined();
    await demote(admin);

    const restore = await asUser(admin, 'POST', `/api/trash/${item.id}/restore`);
    expect(restore.status, restore.text.slice(0, 160)).toBeGreaterThanOrEqual(400);
    expect(restore.status).toBeLessThan(500);
    expect(await w.snapshot()).not.toContain('trash-deleted');
  });

  it('the space admin restores a .agent page from the trash (the positive control)', async () => {
    const page = await w.put('.agent/trash-admin.md', '# Trash admin\n\nrules\n');
    expect((await w.call('spaceAdmin', 'DELETE', `/api/pages/${page}`)).status).toBe(200);
    const items = (await w.call('spaceAdmin', 'GET', `/api/trash?space=${w.space}`)).json().items as Array<{ id: string }>;
    const item = items.find((i) => JSON.stringify(i).includes('Trash admin'))!;
    const restore = await w.call('spaceAdmin', 'POST', `/api/trash/${item.id}/restore`);
    expect(restore.status, restore.text.slice(0, 160)).toBe(200);
    expect(await w.snapshot()).toContain('trash-admin');
  });

  it('ordinary paths are unchanged: an editor moves a page into notes/.agent and undoes it', async () => {
    const page = (await w.call('editor', 'POST', '/api/pages', { space: w.space, parentPath: 'notes', title: 'Editor travels', kind: 'doc' })).json().id as string;
    expect((await w.call('editor', 'POST', `/api/pages/${page}/move`, { toParentPath: 'notes/.agent' })).status).toBe(200);
    const changes = (await w.call('editor', 'GET', `/api/spaces/${w.space}/changes?limit=20`)).json().changes as Array<{ id: string; action: string }>;
    const undo = await w.call('editor', 'POST', `/api/spaces/${w.space}/changes/${changes.find((c) => c.action === 'page.move')!.id}/undo`);
    expect(undo.status, undo.text.slice(0, 160)).toBe(200);
    expect((await w.call('editor', 'GET', `/api/pages/${page}`)).json().path).toMatch(/^notes\/[^/]+\.md$/);
  });
});
