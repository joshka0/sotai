/**
 * `.agent/**` write contract, creating. Only someone who administers the space (an instance admin, or a person
 * with Manage on the space) may create anything under `.agent`: a page of any kind, an upload, a copy, a folder, a
 * move into it, an import. A token never counts as an administrator. Anyone else gets 403 and nothing is
 * created. The deeper `notes/.agent/` and ordinary paths are unchanged. Real PostgreSQL and the real HTTP routes:
 * `DATABASE_URL=… npx vitest run server/agentWriteCreate.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import { useAgentWorld, type Who } from './agentHidden.fixture.js';

/** Everyone who is not an administrator acting as themselves and has a role in the space. */
const REFUSED: Who[] = ['editor', 'viewer', 'spaceAdminToken', 'editorToken'];

const BOUNDARY = '----agent-write-create';

describe('.agent write contract: creating (real PG)', () => {
  const w = useAgentWorld();

  const upload = async (who: Who, parentPath: string) => {
    const body = `--${BOUNDARY}\r\nContent-Disposition: form-data; name="parentPath"\r\n\r\n${parentPath}\r\n--${BOUNDARY}\r\nContent-Disposition: form-data; name="file"; filename="rules.pdf"\r\nContent-Type: application/pdf\r\n\r\n%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n\r\n--${BOUNDARY}--\r\n`;
    const res = await w.app.inject({ method: 'POST', url: `/api/spaces/${w.space}/file`, payload: body, headers: { ...(await w.headers(who)), 'content-type': `multipart/form-data; boundary=${BOUNDARY}` } });

    return { status: res.statusCode, text: res.body };
  };

  const attempts = async (who: Who) => {
    const f = await w.folderIds();
    const mine = (await w.call('editor', 'POST', '/api/pages', { space: w.space, parentPath: 'notes', title: `Mine ${who} ${Math.random()}`, kind: 'doc' })).json().id as string;
    const post = (url: string, payload: Record<string, unknown>) => w.call(who, 'POST', url, payload);

    return {
      'page': await post('/api/pages', { space: w.space, parentPath: '.agent', title: 'Sneaky', kind: 'doc' }),
      'nested page': await post('/api/pages', { space: w.space, parentPath: '.agent/sub', title: 'Sneaky deep', kind: 'doc' }),
      'page under the folder id': await post('/api/pages', { parent: f.agent, title: 'Sneaky by id', kind: 'doc' }),
      'table': await post('/api/pages', { space: w.space, parentPath: '.agent', title: 'Sneaky table', kind: 'table' }),
      'board': await post('/api/pages', { space: w.space, parentPath: '.agent', title: 'Sneaky board', kind: 'board' }),
      'base': await post('/api/pages', { space: w.space, parentPath: '.agent', title: 'Sneaky base', kind: 'base' }),
      'file upload': await upload(who, '.agent'),
      'file upload into the subfolder': await upload(who, '.agent/sub'),
      'folder in the folder': await post('/api/folders', { parent: f.agent, name: 'sneaky' }),
      'folder in the subfolder': await post('/api/folders', { parent: f.sub, name: 'sneaky' }),
      'copy': await post(`/api/pages/${w.ids.guide}/copy`, { toSpace: w.space, toParentPath: '.agent', includeChildren: false }),
      'copy into the subfolder': await post(`/api/pages/${w.ids.guide}/copy`, { toSpace: w.space, toParentPath: '.agent/sub', includeChildren: true }),
      'move by page route': await post(`/api/pages/${mine}/move`, { toParentPath: '.agent' }),
      'move by node route': await post(`/api/nodes/${mine}/move`, { destination: f.agent }),
      'move into the subfolder by node route': await post(`/api/nodes/${mine}/move`, { destination: f.sub }),
    };
  };

  it.each(REFUSED)('%s: every way of creating under .agent is refused with 403, and nothing is created or moved', async (who) => {
    const before = await w.snapshot();

    for (const [name, res] of Object.entries(await attempts(who))) expect(res.status, `${who} ${name}: ${res.text.slice(0, 120)}`).toBe(403);
    expect(await w.snapshot()).toBe(before);
  });

  it('the instance admin without a role in the space cannot create under .agent either, no better than anywhere else in it', async () => {
    const before = await w.snapshot();

    for (const [name, res] of Object.entries(await attempts('instanceAdmin'))) expect([403, 404], `instanceAdmin ${name}`).toContain(res.status);
    const ordinary = await w.call('instanceAdmin', 'POST', '/api/pages', { space: w.space, parentPath: 'notes', title: 'Ordinary', kind: 'doc' });
    expect(ordinary.status, 'the control: nothing is open to this person outside .agent either').toBe(403);
    expect(await w.snapshot()).toBe(before);
  });

  it('the space admin does all of it: page, kinds, upload, folders, copy, move (the positive control)', async () => {
    const admin = (await attempts('spaceAdmin')) as Record<string, { status: number; text: string }>;

    for (const [name, res] of Object.entries(admin)) {
      const ok = name.startsWith('move') ? 200 : 201;
      expect(res.status, `spaceAdmin ${name}: ${res.text.slice(0, 160)}`).toBe(ok);
    }
  });

  it('ordinary paths are unchanged: an editor creates in notes/ and in notes/.agent/, a token too', async () => {
    for (const who of ['editor', 'editorToken', 'spaceAdminToken'] as const) {
      for (const parentPath of ['notes', 'notes/.agent']) {
        const res = await w.call(who, 'POST', '/api/pages', { space: w.space, parentPath, title: `Ordinary ${who}`, kind: 'doc' });
        expect(res.status, `${who} ${parentPath}`).toBe(201);
      }
    }

    expect((await upload('editor', 'notes/.agent')).status).toBe(201);
  });

  describe('imports', () => {
    const markdown = async (who: Who, targetPath: string) => {
      const manifest = { kind: 'folder', name: 'Notes', targetSpace: w.space, targetPath, retryKey: `k${Math.random()}`.padEnd(30, 'x'), files: [{ path: 'a.md', size: 4, field: 'file0' }] };
      const part = (head: string) => `--${BOUNDARY}\r\n${head}\r\n\r\n`;
      const payload = `${part('Content-Disposition: form-data; name="manifest"')}${JSON.stringify(manifest)}\r\n${part('Content-Disposition: form-data; name="file0"; filename="a.md"')}`;
      const res = await w.app.inject({ method: 'POST', url: '/api/import/markdown', payload, headers: { ...(await w.headers(who)), 'content-type': `multipart/form-data; boundary=${BOUNDARY}` } });

      return { status: res.statusCode, text: res.body };
    };

    const confluence = (who: Who, targetPath: string) => w.call(who, 'POST', '/api/import/confluence', {
      pageUrl: 'https://wiki.agent-write.invalid/wiki/spaces/ENG/pages/42/Title', auth: { kind: 'pat', token: 'unused' }, targetSpace: w.space, targetPath, includeChildren: false,
    });

    it.each(['editor', 'spaceAdminToken', 'editorToken', 'spaceAdmin'] as const)('%s: a Markdown import cannot target .agent or a folder in it', async (who) => {
      for (const target of ['.agent', '.agent/sub']) {
        const res = await markdown(who, target);
        expect(res.status, `${who} ${target}: ${res.text.slice(0, 120)}`).toBeGreaterThanOrEqual(400);
        expect(res.status, `${who} ${target}`).toBeLessThan(500);
      }
    });

    it.each(REFUSED)('%s: a Confluence import cannot target .agent or a folder in it (403, before a job starts)', async (who) => {
      for (const target of ['.agent', '.agent/sub', './.agent']) expect((await confluence(who, target)).status, `${who} ${target}`).toBe(403);
    });

    it('the space admin may target .agent with a Confluence import (the job starts); every editor may target notes/.agent', async () => {
      expect([200, 201, 202], 'space admin').toContain((await confluence('spaceAdmin', '.agent')).status);
      expect([200, 201, 202], 'editor on notes/.agent').toContain((await confluence('editor', 'notes/.agent')).status);
    });
  });
});
