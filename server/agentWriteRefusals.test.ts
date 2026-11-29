/**
 * `.agent/**` write contract, the whole class of refusals. A refusal that depends on what a space holds tells the
 * person who gets it that `.agent` exists. So (1) for every route that deletes, moves or renames something, an editor
 * and a viewer get one identical status and body in a space with `.agent` and in a space without it; (2) the refusals
 * on the page that owns the folder (`.agent.md`) do not mention `.agent`; (3) someone who manages only a part of the
 * space, or manages it through a token, is refused for a subtree that holds `.agent`. Only a refusal to put something
 * INTO `.agent` (create, copy, move) may name it. Real PostgreSQL and the real HTTP routes:
 * `DATABASE_URL=… npx vitest run server/agentWriteRefusals.test.ts`.
 */
import { afterAll, describe, expect, it } from 'vitest';
import { sessionHeadersFor } from './auth/testSessions.js';
import { textPage } from './content/fixture.js';
import { deleteTestSpace } from './db/testSchema.js';
import { useAgentWorld, type Who } from './agentHidden.fixture.js';
import * as storage from './fixture.js';

type Route = [name: string, method: 'DELETE' | 'POST', url: (t: Targets, space: string) => string, payload?: (space: string) => Record<string, unknown>];

type Targets = Record<'delPage' | 'delNode' | 'movePage' | 'moveNode' | 'rename' | 'slug' | 'delFolder' | 'moveFolder', string>;

/** Each route acts on its own target, so the routes do not disturb each other. */
const ROUTES: Route[] = [
  ['delete a page (page route)', 'DELETE', (t) => `/api/pages/${t.delPage}`],
  ['delete a page (node route)', 'DELETE', (t) => `/api/nodes/${t.delNode}`],
  ['delete a folder', 'DELETE', (t) => `/api/nodes/${t.delFolder}`],
  ['move a page (page route)', 'POST', (t) => `/api/pages/${t.movePage}/move`, () => ({ toParentPath: 'archive' })],
  ['move a page (node route)', 'POST', (t) => `/api/nodes/${t.moveNode}/move`, (space) => ({ destination: space })],
  ['move a folder', 'POST', (t) => `/api/nodes/${t.moveFolder}/move`, (space) => ({ destination: space })],
  ['rename a page', 'POST', (t) => `/api/pages/${t.rename}/rename`, () => ({ title: 'Renamed' })],
  ['change the slug of a page', 'POST', (t) => `/api/pages/${t.slug}/slug`, () => ({ slug: 'renamed' })],
];

describe('.agent write contract: refusals do not tell whether .agent exists (real PG)', () => {
  const w = useAgentWorld();
  const spaces: string[] = [];
  afterAll(async () => {
    for (const s of spaces) await deleteTestSpace(s).catch(() => undefined);
  });

  const ORDINARY: Array<[keyof Targets, string]> = [
    ['delPage', 'p-del.md'],
    ['delNode', 'p-delnode.md'],
    ['movePage', 'p-move.md'],
    ['moveNode', 'p-movenode.md'],
    ['rename', 'p-rename.md'],
    ['slug', 'p-slug.md'],
  ];

  /** A space of ordinary pages and folders; with `agent`, also `.agent.md` and the pages it owns. */
  async function makeSpace(agent: boolean) {
    const stamp = Date.now() + Math.floor(Math.random() * 100000);
    const space = (await storage.createSpace(`Agent Refusals ${agent ? 'with' : 'without'} ${stamp}`, w.users.spaceAdmin.id)).slug;
    spaces.push(space);
    await storage.setMembership(space, w.users.spaceAdmin.id, 'admin');
    await storage.setMembership(space, w.users.editor.id, 'editor');
    await storage.setMembership(space, w.users.viewer.id, 'viewer');
    const t = {} as Targets;

    for (const [key, file] of ORDINARY) t[key] = await textPage(space, file, `# ${file}\n\nordinary ${stamp}\n`);
    await textPage(space, 'box-del/a.md', '# A\n');
    await textPage(space, 'box-move/a.md', '# A\n');

    const folderId = async (path: string) => {
      const walk = (list: Array<{ id: string; path: string; children: unknown[] }>): typeof list =>
        list.flatMap((n) => [n, ...walk(n.children as typeof list)]);

      return walk((await w.call('spaceAdmin', 'GET', `/api/spaces/${space}/tree`)).json().tree).find((n) => n.path === path)!.id;
    };

    t.delFolder = await folderId('box-del');
    t.moveFolder = await folderId('box-move');

    const agentIds = agent
      ? {
          owner: await textPage(space, '.agent.md', `# Owner ${stamp}\n`),
          rules: await textPage(space, '.agent/rules.md', `# Rules ${stamp}\n\nrulesbody${stamp}\n`),
          child: await textPage(space, '.agent/rules/child.md', `# Child ${stamp}\n`),
        }
      : undefined;

    return { space, t, agentIds };
  }

  /** The answer with everything that differs between two spaces (the slug, the ids, the times) replaced by a name. */
  function normalised(text: string, space: string, ids: Record<string, string>): string {
    let out = text.replaceAll(space, '<space>').replace(/"(?:updatedAt|createdAt|modifiedAt)":"[^"]*"/g, '"<time>":""');

    for (const [name, id] of Object.entries(ids)) out = out.replaceAll(id, `<${name}>`);

    return out;
  }

  describe.each(['editor', 'viewer'] as const)('%s', (who) => {
    it('gets the same status and body from every delete, move, rename and slug route, whether or not the space holds .agent', async () => {
      const [withAgent, without] = [await makeSpace(true), await makeSpace(false)];

      const run = async (s: typeof withAgent) => {
        const out: string[] = [];

        for (const [name, method, url, payload] of ROUTES) {
          const res = await w.call(who, method, url(s.t, s.space), payload?.(s.space));
          out.push(`${name}: ${res.status} ${normalised(res.text, s.space, s.t)}`);
        }

        return out;
      };

      const [a, b] = [await run(withAgent), await run(without)];
      expect(a).toEqual(b);

      for (const line of a)
        expect(line, who === 'viewer' ? 'a viewer is refused everywhere' : 'an editor may change ordinary content').toMatch(
          who === 'viewer' ? /: 403 / : /: 200 /,
        );

      for (const line of a) expect(line, 'an ordinary page or folder is not .agent').not.toContain('.agent');
    });

    it('is refused on the space itself with one answer for a space with .agent and a space without it', async () => {
      const [withAgent, without] = [await makeSpace(true), await makeSpace(false)];
      const a = await w.call(who, 'DELETE', `/api/nodes/${withAgent.space}`);
      const b = await w.call(who, 'DELETE', `/api/nodes/${without.space}`);
      expect(a.status).toBe(403);
      expect(normalised(a.text, withAgent.space, {})).toBe(normalised(b.text, without.space, {}));
      expect((await w.call('spaceAdmin', 'GET', `/api/pages/${withAgent.agentIds!.rules}`)).status, 'nothing was deleted').toBe(200);
    });

    it('is refused on the page that owns the folder (.agent.md) by every route, without a word about .agent, and nothing changes', async () => {
      const s = await makeSpace(true);
      const owner = s.agentIds!.owner;

      const before = JSON.stringify(
        await Promise.all(
          Object.values(s.agentIds!).map(async (id) => (await w.call('spaceAdmin', 'GET', `/api/pages/${id}`)).text.replace(/"updatedAt":"[^"]*"/g, '')),
        ),
      );

      for (const [name, method, url, payload] of [
        ['delete (page route)', 'DELETE', `/api/pages/${owner}`],
        ['delete (node route)', 'DELETE', `/api/nodes/${owner}`],
        ['move (page route)', 'POST', `/api/pages/${owner}/move`, { toParentPath: 'archive' }],
        ['move (node route)', 'POST', `/api/nodes/${owner}/move`, { destination: s.space }],
        ['rename', 'POST', `/api/pages/${owner}/rename`, { title: 'Renamed' }],
        ['change the slug', 'POST', `/api/pages/${owner}/slug`, { slug: 'renamed' }],
      ] as Array<[string, 'DELETE' | 'POST', string, Record<string, unknown>?]>) {
        const res = await w.call(who, method, url, payload);
        expect(res.status, `${who} ${name}: ${res.text}`).toBe(403);
        expect(res.text, `${who} ${name}: a refusal must not name .agent`).not.toContain('.agent');
      }

      const after = JSON.stringify(
        await Promise.all(
          Object.values(s.agentIds!).map(async (id) => (await w.call('spaceAdmin', 'GET', `/api/pages/${id}`)).text.replace(/"updatedAt":"[^"]*"/g, '')),
        ),
      );

      expect(after).toBe(before);
    });
  });

  describe('someone who manages only part of the space, or manages it through a token', () => {
    it('a manager of the page .agent.md alone is refused to delete, move, rename or re-slug it, and the .agent pages stay', async () => {
      const s = await makeSpace(true);
      const stamp = Date.now();

      const manager = await storage.createUser({
        email: `pagemanager-${stamp}@agent-hidden.local`,
        name: 'Pagemanager',
        isAdmin: false,
        username: `pagemanager${stamp}`,
      });

      const grant = await w.call('spaceAdmin', 'PUT', `/api/nodes/${s.agentIds!.owner}/grants/user/${manager.id}`, { role: 'manager' });
      expect(grant.status, grant.text).toBe(200);
      const cookie = await sessionHeadersFor(manager.id);

      const call = async (method: 'GET' | 'DELETE' | 'POST', url: string, payload?: Record<string, unknown>) => {
        const r = await w.app.inject({ method, url, payload, headers: { ...cookie } });

        return { status: r.statusCode, text: r.body };
      };

      const owner = s.agentIds!.owner;
      expect(
        (await call('GET', `/api/pages/${owner}`)).status,
        'the manager reaches the owner page, so a refusal below is the .agent rule and not a missing permission',
      ).toBe(200);

      for (const [name, method, url, payload] of [
        ['delete', 'DELETE', `/api/pages/${owner}`],
        ['delete by node route', 'DELETE', `/api/nodes/${owner}`],
        ['move', 'POST', `/api/pages/${owner}/move`, { toParentPath: 'archive' }],
        ['rename', 'POST', `/api/pages/${owner}/rename`, { title: 'Renamed' }],
        ['change the slug', 'POST', `/api/pages/${owner}/slug`, { slug: 'renamed' }],
      ] as Array<[string, 'DELETE' | 'POST', string, Record<string, unknown>?]>) {
        const res = await call(method, url, payload);
        expect(res.status, `${name}: ${res.text}`).toBe(403);
      }

      for (const id of Object.values(s.agentIds!))
        expect((await w.call('spaceAdmin', 'GET', `/api/pages/${id}`)).status, 'nothing was deleted or moved').toBe(200);
    });

    it('a space admin token is refused to delete, move, rename or re-slug the owner page, and to delete the space', async () => {
      const s = await makeSpace(true);
      const owner = s.agentIds!.owner;

      for (const [name, method, url, payload] of [
        ['delete', 'DELETE', `/api/pages/${owner}`],
        ['delete by node route', 'DELETE', `/api/nodes/${owner}`],
        ['move', 'POST', `/api/pages/${owner}/move`, { toParentPath: 'archive' }],
        ['rename', 'POST', `/api/pages/${owner}/rename`, { title: 'Renamed' }],
        ['change the slug', 'POST', `/api/pages/${owner}/slug`, { slug: 'renamed' }],
        ['delete the space', 'DELETE', `/api/nodes/${s.space}`],
      ] as Array<[string, 'DELETE' | 'POST', string, Record<string, unknown>?]>) {
        const res = await w.call('spaceAdminToken' as Who, method, url, payload);
        expect(res.status, `${name}: ${res.text}`).toBe(403);
      }

      for (const id of Object.values(s.agentIds!))
        expect((await w.call('spaceAdmin', 'GET', `/api/pages/${id}`)).status, 'nothing was deleted or moved').toBe(200);
    });
  });
});
