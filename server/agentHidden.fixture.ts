/**
 * The world of the `.agent/**` read-contract tests. Operator decision: a page under the space-root `.agent`
 * folder is readable only by someone who administers the space (an instance admin, or Manage on the space) acting
 * as themselves; an API token of an administrator does not count as an administrator, and `.agent` deeper in a
 * path (notes/.agent/x.md) is not special. Call `useAgentWorld()` inside a `describe`; it sets the schema up
 * before the tests and drops it after them. The values on the returned object exist once `beforeAll` has run.
 */
import Fastify, { type FastifyInstance } from 'fastify';
import * as fastifyCookieModule from '@fastify/cookie';
import * as fastifyMultipartModule from '@fastify/multipart';
import { afterAll, beforeAll } from 'vitest';
import type { User } from '../shared/contracts.js';
import { registerAuthorizationRoutes } from './authorization/routes.js';
import { sessionHeadersFor } from './auth/testSessions.js';
import { requireIdentity } from './auth/identity.js';
import { createPersonalToken } from './auth/tokens.js';
import { registerBaseRoutes } from './bases/routes.js';
import { registerCommentRoutes } from './comments/routes.js';
import { textPage } from './content/fixture.js';
import { deleteTestSpace, setUpTestSchema } from './db/testSchema.js';
import { HttpError } from './errors.js';
import { registerExportRoutes, registerPublicExportRoutes } from './export/routes.js';
import { registerMarkdownImportRoutes } from './markdownImport/routes.js';
import { registerPageChangeRoutes } from './pageChangesRoutes.js';
import { registerTrashRoutes } from './trash/routes.js';
import { registerNotificationRoutes } from './notifications/routes.js';
import { registerPropertiesRoutes } from './propertiesRoutes.js';
import { registerRoutes } from './routes.js';
import { registerPublicShareRoutes } from './shareRoutes.js';
import { registerTagRoutes } from './tagsRoutes.js';
import * as storage from './fixture.js';

/** Everyone who reads, or tries to read, the `.agent` pages. */
export type Who = 'spaceAdmin' | 'instanceAdmin' | 'editor' | 'viewer' | 'grantee' | 'spaceAdminToken' | 'instanceAdminToken' | 'editorToken';

export const ADMINS: Who[] = ['spaceAdmin', 'instanceAdmin'];

export const NOT_ADMINS: Who[] = ['editor', 'viewer', 'grantee', 'spaceAdminToken', 'instanceAdminToken', 'editorToken'];

export interface AgentWorld {
  users: Record<'spaceAdmin' | 'instanceAdmin' | 'editor' | 'viewer' | 'grantee' | 'outsider', User>;
  tokens: Record<'spaceAdminToken' | 'instanceAdminToken' | 'editorToken', string>;
  /** The slug of the space. */
  space: string;
  /** A word in the title of every `.agent` page and a word in the body of `.agent/rules.md`. */
  title: string;
  body: string;
  tag: string;
  prop: string;
  /** Page ids: rules (.agent/rules.md), deep (.agent/sub/deep.md), guide (guide.md, links to the rules), home, deeper (notes/.agent/x.md), base (all.base). */
  ids: Record<'rules' | 'deep' | 'guide' | 'home' | 'deeper' | 'base' | 'folder', string>;
  app: FastifyInstance;
  /** Headers that carry `who`'s credential. */
  headers: (who: Who) => Promise<Record<string, string>>;
  /** A request as `who`. */
  call: (who: Who, method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, payload?: Record<string, unknown>) => Promise<{ status: number; text: string; json: () => any }>;
  /** Writes a page, as the fixture does for its own pages. */
  put: (rel: string, text: string) => Promise<string>;
  /** Everything an administrator can see of the `.agent` nodes: paths, titles, bodies, facts and grants. Equal before and after means nothing changed. */
  snapshot: () => Promise<string>;
  /** The node ids of the `.agent` folder and of `.agent/sub`. */
  folderIds: () => Promise<{ agent: string; sub: string }>;
  /** The id of the `.agent` node (page or folder) at `path`, as the administrator's tree has it. */
  idOf: (path: string) => Promise<string>;
}

export function useAgentWorld(): AgentWorld {
  const w = {} as AgentWorld;
  let teardownSchema: () => Promise<void>;

  w.headers = async (who): Promise<Record<string, string>> => {
    if (who === 'spaceAdminToken' || who === 'instanceAdminToken' || who === 'editorToken') return { authorization: `Bearer ${w.tokens[who]}` };

    return await sessionHeadersFor(w.users[who].id);
  };

  w.call = async (who, method, url, payload) => {
    const res = await w.app.inject({ method, url, payload, headers: await w.headers(who) });

    return { status: res.statusCode, text: res.body, json: () => res.json() };
  };

  w.put = (rel, text) => textPage(w.space, rel, text);

  const nodes = async (): Promise<Array<{ id: string; path: string; kind: string; title: string; children: unknown[] }>> => {
    const walk = (list: Array<{ id: string; path: string; kind: string; title: string; children: unknown[] }>): typeof list => list.flatMap((n) => [n, ...walk(n.children as typeof list)]);

    return walk((await w.call('spaceAdmin', 'GET', `/api/spaces/${w.space}/tree`)).json().tree).filter((n) => n.path === '.agent' || n.path.startsWith('.agent/') || n.path.startsWith('.agent.'));
  };

  w.folderIds = async () => {
    const all = await nodes();

    return { agent: all.find((n) => n.path === '.agent')!.id, sub: all.find((n) => n.path === '.agent/sub')!.id };
  };

  w.idOf = async (path) => (await nodes()).find((n) => n.path === path)!.id;
  w.snapshot = async () => {
    const out = [];

    for (const n of (await nodes()).sort((a, b) => a.path.localeCompare(b.path))) {
      const info = (await w.call('spaceAdmin', 'GET', `/api/nodes/${n.id}`)).text;
      const grants = (await w.call('spaceAdmin', 'GET', `/api/nodes/${n.id}/grants`)).text;
      const page = n.kind === 'folder' ? '' : (await w.call('spaceAdmin', 'GET', `/api/pages/${n.id}`)).text;
      const shares = n.kind === 'folder' ? '' : (await w.call('spaceAdmin', 'GET', `/api/pages/${n.id}/shares`)).text.replace(/"createdAt":"[^"]*"/g, '');
      out.push({ id: n.id, path: n.path, kind: n.kind, title: n.title, info, grants, page: page.replace(/"updatedAt":"[^"]*"/g, ''), shares });
    }

    return JSON.stringify(out);
  };

  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
    const stamp = Date.now();
    const user = (name: string, isAdmin = false) => storage.createUser({ email: `${name}-${stamp}@agent-hidden.local`, name, isAdmin, username: `${name.toLowerCase()}${stamp}` });
    w.users = {
      spaceAdmin: await user('Spaceadmin'),
      instanceAdmin: await user('Instanceadmin', true),
      editor: await user('Editor'),
      viewer: await user('Viewer'),
      grantee: await user('Grantee'),
      outsider: await user('Outsider'),
    };
    const { spaceAdmin, editor, viewer, instanceAdmin, grantee } = w.users;
    w.tokens = {
      spaceAdminToken: (await createPersonalToken(spaceAdmin.id, 'admin token', ['read', 'write'])).token,
      instanceAdminToken: (await createPersonalToken(instanceAdmin.id, 'instance admin token', ['read', 'write'])).token,
      editorToken: (await createPersonalToken(editor.id, 'editor token', ['read', 'write'])).token,
    };
    w.space = (await storage.createSpace(`Agent Hidden ${stamp}`, spaceAdmin.id)).slug;
    await storage.setMembership(w.space, spaceAdmin.id, 'admin');
    await storage.setMembership(w.space, editor.id, 'editor');
    await storage.setMembership(w.space, viewer.id, 'viewer');

    w.title = `Zebrafinch${stamp}`;
    w.body = `zebrabody${stamp}`;
    w.tag = `agentonlytag${stamp}`;
    w.prop = `agentsecretprop${stamp}`;
    const ids = {} as AgentWorld['ids'];
    ids.rules = await w.put('.agent/rules.md', `---\n${w.prop}: hidden\ntags: [${w.tag}]\n---\n# ${w.title} rules\n\nAlways answer in haiku. ${w.body}\n\nSee [the guide](../guide.md) and [[Missing Agent Target ${stamp}]].\n`);
    ids.deep = await w.put('.agent/sub/deep.md', `# ${w.title} deep notes\n\nDeeper rules ${w.body}deep.\n`);
    ids.guide = await w.put('guide.md', `# Guide ${stamp}\n\nRead the [rules](.agent/rules.md) and [[${w.title} rules]].\n`);
    ids.deeper = await w.put('notes/.agent/x.md', `# Deeper agent note ${stamp}\n\nNot special: deeperword${stamp}.\n`);
    ids.base = await w.put('all.base', 'views:\n  - type: table\n    name: All\n    order: [file.name]\n');
    ids.home = (await storage.resolve(w.space, '')).id;
    ids.folder = '';
    w.ids = ids;
    // The grantee holds no role in the space: only a grant on the rules page itself.
    await storage.setAccess(spaceAdmin, (await storage.getEntry(ids.rules))!, 'restricted', [{ userId: grantee.id, role: 'viewer' }]);

    w.app = Fastify();
    w.app.decorateRequest('authUser', null);
    w.app.setErrorHandler((err, _request, reply) => {
      if (err instanceof HttpError) return reply.status(err.status).send({ error: err.message });

      return reply.status(500).send({ error: err instanceof Error ? err.message : 'internal error' });
    });
    await w.app.register(fastifyCookieModule.default);
    await w.app.register(fastifyMultipartModule.default);
    await registerAuthorizationRoutes(w.app);
    registerPublicExportRoutes(w.app);
    registerPublicShareRoutes(w.app);
    await w.app.register(async (scope) => {
      scope.addHook('onRequest', requireIdentity);
      registerRoutes(scope);
      registerExportRoutes(scope);
      registerPropertiesRoutes(scope);
      registerBaseRoutes(scope);
      registerCommentRoutes(scope);
      registerNotificationRoutes(scope);
      registerTagRoutes(scope);
      registerTrashRoutes(scope);
      registerPageChangeRoutes(scope);
      registerMarkdownImportRoutes(scope);
    });
    await w.app.ready();
  }, 180_000);

  afterAll(async () => {
    await w.app?.close();

    if (w.space) await deleteTestSpace(w.space).catch(() => undefined);
    await teardownSchema();
  });

  return w;
}
