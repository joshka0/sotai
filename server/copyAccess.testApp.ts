import { query } from './db/pool.js';
import { treeFile, textPage } from './content/fixture.js';
import { readStoredFile } from './content/storedFiles.js';
/**
 * Shared fixture of the copy / duplicate access tests (copyAccess*.test.ts): the
 * Fastify app, the seeded spaces A and B with their restricted and `.agent` pages,
 * and the helpers that read what a copy wrote. The fixture itself is described at
 * the top of copyAccess.test.ts. None of these tests uses `vi.mock`.
 */
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import Fastify, { type FastifyInstance, type LightMyRequestResponse } from 'fastify';
import * as fastifyCookieModule from '@fastify/cookie';
import { expect } from 'vitest';
import type { ApiTokenScope, User } from '../shared/contracts.js';
import * as authStore from './fixture.js';
import { setUpTestSchema, deleteTestSpace } from './db/testSchema.js';
import { HttpError } from './errors.js';
import * as pageAccess from './fixture.js';
import { registerRoutes } from './routes.js';
import * as storage from './fixture.js';
import { sessionHeadersFor } from './auth/testSessions.js';
import { requireIdentity } from './auth/identity.js';
import { createPersonalToken } from './auth/tokens.js';

export type Auth = Record<string, string>;

export interface Snapshot {
  /** Every file of the space's working tree (never `.git`): space-relative path -> bytes as latin1 text. */
  files: Map<string, string>;
  ids: Set<string>;
}

export interface Shape {
  label: string;
  rootId: () => string;
  /** Nothing the caller may not see: matched against new file names + contents, new index rows and the page API's answers. */
  forbidden: string[];
  /** What an ordinary copy must carry. */
  expected: string[];
  /** Titles of the root's descendants in the copy. */
  descendantTitles: string[];
}

/** The parts of the two Shapes that do not depend on the seeded pages; each test file adds its own `rootId`. */
export const leafData: Omit<Shape, 'rootId'> = {
  label: 'leaf page with a children folder',
  forbidden: ['LEAF-SECRET', 'DOT-SECRET', 'salar', 'bonus'],
  expected: ['LEAF-ROOT-BODY', 'LEAF-OPEN-BODY', 'LEAF-DEEP-OPEN-BODY', 'LEAF-OPEN-IMG', 'LEAF-BOTH-IMG', 'LEAF-ORPHAN-IMG'],
  descendantTitles: ['First Week', 'Onboarding'],
};

export const indexData: Omit<Shape, 'rootId'> = {
  label: 'directory-index page',
  forbidden: ['INDEX-SECRET', 'vault'],
  expected: ['INDEX-ROOT-BODY'],
  descendantTitles: [],
};

async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify();
  app.decorateRequest('authUser', null);
  app.setErrorHandler((err, _request, reply) => {
    if (err instanceof HttpError) return reply.status(err.status).send({ error: err.message });

    return reply.status(500).send({ error: err instanceof Error ? err.message : 'internal error' });
  });
  await app.register(fastifyCookieModule.default);
  await app.register(async (protectedScope) => {
    protectedScope.addHook('onRequest', requireIdentity);
    registerRoutes(protectedScope);
  });
  await app.ready();

  return app;
}

export async function snapshot(space: string): Promise<Snapshot> {
  const files = new Map<string, string>();

  const paths=await query<{path:string}>(`SELECT path FROM pages_index WHERE space_slug=$1
    UNION SELECT path FROM space_files WHERE space_slug=$1`,[space]);

  for(const {path} of paths) files.set(path,(await readStoredFile(space,path)).toString('latin1'));

  return { files, ids: new Set((await storage.listEntries(space)).map((e) => e.id)) };
}

type Injected = Promise<LightMyRequestResponse>;

export interface CopyAccessFixture {
  teardownSchema: () => Promise<void>;
  app: FastifyInstance;
  owner: User;
  editor: User;
  viewer: User;
  grantee: User;
  spaceA: string;
  spaceB: string;
  ownerAuth: Auth;
  editorAuth: Auth;
  viewerAuth: Auth;
  granteeAuth: Auth;
  editorPatAuth: Auth;
  spaceRootId: string;
  handbook: storage.PageIndexEntry;
  salaries: storage.PageIndexEntry;
  playbook: storage.PageIndexEntry;
  vault: storage.PageIndexEntry;
  agentRules: storage.PageIndexEntry;
  duplicate: (id: string, headers: Auth) => Injected;
  copyTo: (id: string, toSpace: string, toParentPath: string, headers: Auth) => Injected;
  whatLanded: (before: Snapshot, dest: string, caller: Auth) => Promise<{ disk: string; index: string; served: string; entries: storage.PageIndexEntry[] }>;
  expectNoLeak: (shape: Shape, before: Snapshot, dest: string, caller: Auth, copyRootId: string) => Promise<void>;
}

/** The per-file schema, the app, the users, the spaces A and B with their pages and restrictions, and the helpers bound to that app. */
export async function setUpCopyAccessFixture(): Promise<CopyAccessFixture> {
  const teardownSchema = await setUpTestSchema();
  let spaceA = '';

  async function doc(parentPath: string, title: string, body: string): Promise<storage.PageIndexEntry> {
    const meta = await storage.createPage({ space: spaceA, parentPath, title, kind: 'doc' });
    await storage.writeDocBody(meta.id, `# ${title}\n\n${body}\n`);

    return storage.requireEntry(meta.id);
  }

  const putFile=(relPath:string,content:string)=>treeFile(spaceA,relPath,content);
  const putPage=(relPath:string,content:string)=>textPage(spaceA,relPath,content);

  const stamp = Date.now();
  const mk = (name: string) => authStore.createUser({ email: `copy-acl-${name}-${stamp}@example.com`, name, isAdmin: false });
  const owner = await mk('Owner');
  const editor = await mk('Editor');
  const viewer = await mk('Viewer');
  const grantee = await mk('Grantee');
  spaceA = (await storage.createSpace(`Copy ACL A ${stamp}`, owner.id)).slug;
  const spaceB = (await storage.createSpace(`Copy ACL B ${stamp}`, owner.id)).slug;
  await authStore.setMembership(spaceA, owner.id, 'admin');
  await authStore.setMembership(spaceA, editor.id, 'editor');
  await authStore.setMembership(spaceA, viewer.id, 'viewer');
  await authStore.setMembership(spaceA, grantee.id, 'editor');
  await authStore.setMembership(spaceB, owner.id, 'admin');
  await authStore.setMembership(spaceB, editor.id, 'editor');
  await authStore.setMembership(spaceB, viewer.id, 'editor');
  await authStore.setMembership(spaceB, grantee.id, 'editor');

  const cookie = async (user: User): Promise<Auth> => (await sessionHeadersFor(user.id));
  const ownerAuth = await cookie(owner);
  const editorAuth = await cookie(editor);
  const viewerAuth = await cookie(viewer);
  const granteeAuth = await cookie(grantee);
  const editorPatAuth = { authorization: `Bearer ${(await createPersonalToken(editor.id, 'copy test', ['read', 'write'] as ApiTokenScope[])).token}` };

  const spaceRootId = (await storage.getEntryIdByExactPath(spaceA, 'index.md'))!;

  // Leaf shape: handbook.md + the folder handbook/ holding its children.
  const handbook = await doc('', 'Handbook', 'LEAF-ROOT-BODY');
  await doc('handbook', 'Onboarding', 'LEAF-OPEN-BODY\n\n![a](img/open.png) ![b](img/both.png)');
  await doc('handbook/onboarding', 'First Week', 'LEAF-DEEP-OPEN-BODY');
  const salaries = await doc('handbook', 'Salaries', 'LEAF-SECRET-SALARIES\n\n![s](img/salary.png) ![b](img/both.png)');
  await doc('handbook/salaries', 'Bonus', 'LEAF-SECRET-BONUS');
  await putFile('handbook/img/open.png', 'LEAF-OPEN-IMG');
  await putFile('handbook/img/both.png', 'LEAF-BOTH-IMG');
  await putFile('handbook/img/salary.png', 'LEAF-SECRET-SALARY-IMG');
  await putFile('handbook/img/orphan.png', 'LEAF-ORPHAN-IMG');
  await putFile('handbook/salaries/chart.png', 'LEAF-SECRET-CHART');
  await putFile('handbook/.private/dot.txt', 'DOT-SECRET-HANDBOOK');

  // Index shape: playbook/index.md is the page of the folder itself.
  await putPage('playbook/index.md', '# Playbook\n\nINDEX-ROOT-BODY\n');
  await putPage('playbook/open.md', '# Open\n\nINDEX-OPEN-BODY\n\n![o](img/open.png) ![b](img/both.png)\n');
  await putPage('playbook/vault/index.md', '# Vault\n\nINDEX-SECRET-VAULT\n\n![v](../img/vault.png) ![b](../img/both.png)\n');
  await putPage('playbook/vault/inner.md', '# Inner\n\nINDEX-SECRET-INNER\n');
  await putFile('playbook/vault/key.png', 'INDEX-SECRET-KEY');
  await putFile('playbook/img/open.png', 'INDEX-OPEN-IMG');
  await putFile('playbook/img/both.png', 'INDEX-BOTH-IMG');
  await putFile('playbook/img/vault.png', 'INDEX-SECRET-VAULT-IMG');

  // Admin-only assistant rules, and a dot folder at the space root.
  const agentRules = await doc('.agent', 'Rules', 'AGENT-SECRET-RULES');
  await putFile('.agent/notes.txt', 'AGENT-SECRET-NOTES');
  await putFile('.github/workflows/ci.yml', 'DOT-SECRET-CI');

  const entries = await storage.listEntries(spaceA);
  const playbook = entries.find((e) => e.relPath === 'playbook/index.md')!;
  const vault = entries.find((e) => e.relPath === 'playbook/vault/index.md')!;

  // "Only me" for the owner: hidden from the editor, the viewer and the grantee.
  await pageAccess.setAccess(owner, salaries, 'restricted', []);
  await pageAccess.setAccess(owner, vault, 'restricted', []);
  await pageAccess.setAccess(owner, agentRules, 'restricted', []);

  const app = await buildApp();

  function post(url: string, payload: Record<string, unknown> | undefined, headers: Auth) {
    return app.inject({ method: 'POST', url, payload, headers });
  }

  const duplicate = (id: string, headers: Auth) => post(`/api/pages/${id}/duplicate`, { title: 'Copied' }, headers);

  const copyTo = (id: string, toSpace: string, toParentPath: string, headers: Auth) =>
    post(`/api/pages/${id}/copy`, { toSpace, toParentPath, includeChildren: true }, headers);

  /** Everything a copy wrote into `dest`, seen through its files, the page index and the caller's own page reads. */
  async function whatLanded(before: Snapshot, dest: string, caller: Auth) {
    const after = await snapshot(dest);
    const newFiles = [...after.files].filter(([rel]) => !before.files.has(rel));
    const newEntries = (await storage.listEntries(dest)).filter((e) => !before.ids.has(e.id));
    let served = '';

    for (const entry of newEntries) {
      const res = await app.inject({ method: 'GET', url: `/api/pages/${entry.id}`, headers: caller });
      served += `${entry.id} ${res.statusCode}\n${res.body}\n`;
    }

    return {
      disk: newFiles.map(([rel, text]) => `${rel}\n${text}`).join('\n--\n'),
      index: newEntries.map((e) => `${e.relPath}\n${e.title}\n${e.body ?? ''}`).join('\n--\n'),
      served,
      entries: newEntries,
    };
  }

  /** The copy has what the caller may have, and not one byte of what they may not. */
  async function expectNoLeak(shape: Shape, before: Snapshot, dest: string, caller: Auth, copyRootId: string) {
    const landed = await whatLanded(before, dest, caller);

    const leaks = {
      disk: shape.forbidden.filter((f) => landed.disk.includes(f)),
      index: shape.forbidden.filter((f) => landed.index.includes(f)),
      served: shape.forbidden.filter((f) => landed.served.includes(f)),
    };

    expect(leaks).toEqual({ disk: [], index: [], served: [] });
    expect(shape.expected.filter((e) => !landed.disk.includes(e))).toEqual([]);
    const descendants = landed.entries.filter((e) => e.id !== copyRootId).map((e) => e.title);
    expect(descendants.sort()).toEqual([...shape.descendantTitles].sort());
  }

  return {
    teardownSchema, app, owner, editor, viewer, grantee, spaceA, spaceB, ownerAuth, editorAuth, viewerAuth, granteeAuth, editorPatAuth,
    spaceRootId, handbook, salaries, playbook, vault, agentRules, duplicate, copyTo, whatLanded, expectNoLeak,
  };
}

/** Closes the app, deletes both spaces and drops the schema. */
export async function tearDownCopyAccessFixture(fixture: Pick<CopyAccessFixture, 'app' | 'spaceA' | 'spaceB' | 'teardownSchema'>): Promise<void> {
  await fixture.app?.close();
  await deleteTestSpace(fixture.spaceA).catch(() => {});
  await deleteTestSpace(fixture.spaceB).catch(() => {});
  await fixture.teardownSchema();
}
