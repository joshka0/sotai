/**
 * A restricted folder made by its creator ("My notes", ADR 0047, INTENT rules 137 and 140): `POST /api/folders`
 * with `restricted` creates and restricts in one authorization transaction. Real PostgreSQL and the real HTTP
 * routes: `DATABASE_URL=… npx vitest run server/authorization/myNotesFolder.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import { useAgentWorld } from '../agentHidden.fixture.js';

describe('a restricted folder made by its creator (real PG)', () => {
  const w = useAgentWorld();

  it('an editor makes a restricted folder, manages it, and the space manager reads the restrict in the space audit', async () => {
    const made = await w.call('editor', 'POST', '/api/folders', { parent: w.space, name: `Notes ${Date.now()}`, restricted: true });
    expect(made.status).toBe(201);
    const id = made.json().id as string;

    const mine = (await w.call('editor', 'GET', `/api/nodes/${id}`)).json();
    expect(mine.role).toBe('manager');
    expect(mine.restricted).toBe(true);
    // Another member of the space no longer finds the folder; a manager of the space does (rule 21).
    expect((await w.call('viewer', 'GET', `/api/nodes/${id}`)).status).toBe(404);
    expect((await w.call('spaceAdmin', 'GET', `/api/nodes/${id}`)).json().role).toBe('manager');

    const audit = (await w.call('spaceAdmin', 'GET', `/api/nodes/${w.space}/audit`)).json().entries as { $: string; command?: { $: string; resource?: string } }[];
    expect(audit.filter(e => e.$ === 'AuditEntry' && e.command?.$ === 'Restrict' && e.command.resource === id)).toHaveLength(1);
    // The creator manages the folder, not the space: no space audit for them.
    expect((await w.call('editor', 'GET', `/api/nodes/${w.space}/audit`)).json().entries).toEqual([]);
  });

  it('a token cannot make a restricted folder, and nothing is created', async () => {
    const name = `Token notes ${Date.now()}`;
    const res = await w.call('editorToken', 'POST', '/api/folders', { parent: w.space, name, restricted: true });
    expect(res.status).toBe(403);
    const tree = (await w.call('spaceAdmin', 'GET', `/api/spaces/${w.space}/tree`)).text;
    expect(tree).not.toContain(name);
  });

  it('a viewer cannot make a restricted folder', async () => {
    expect((await w.call('viewer', 'POST', '/api/folders', { parent: w.space, name: 'No', restricted: true })).status).toBe(403);
  });
});
