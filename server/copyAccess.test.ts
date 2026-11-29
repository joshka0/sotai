/**
 * Copying and duplicating a page together with its children must not hand the
 * caller anything that page access (or the admin-only `.agent` folder) hides
 * from them. A copy gets fresh page ids, so it carries no `page_access` row:
 * whatever lands in the copy is open to the whole destination space.
 *
 * Fixture (space A; `owner` is its admin and the owner of every restriction):
 *
 *   leaf shape      handbook.md               open        LEAF-ROOT-BODY
 *                   handbook/onboarding.md    open        LEAF-OPEN-BODY
 *                   handbook/onboarding/first-week.md     LEAF-DEEP-OPEN-BODY
 *                   handbook/salaries.md      RESTRICTED  LEAF-SECRET-SALARIES
 *                   handbook/salaries/bonus.md  (open by itself, but below a hidden page)
 *                   handbook/salaries/chart.png            inside the hidden page's folder
 *                   handbook/img/{open,both,salary,orphan}.png
 *                                            shared folder: `salary.png` is used only by the
 *                                            hidden page, `both.png` also by an open one
 *   index shape     playbook/index.md         open        INDEX-ROOT-BODY
 *                   playbook/open.md          open        INDEX-OPEN-BODY
 *                   playbook/vault/index.md   RESTRICTED  INDEX-SECRET-VAULT
 *                   playbook/vault/inner.md   (open by itself, below a hidden page)
 *   .agent          .agent/rules.md + .agent/notes.txt    AGENT-SECRET-*
 *
 * `editor` (editor in A and in B) and `viewer` (viewer in A, editor in B) are
 * both members of A that the restricted pages are hidden from. Everything goes
 * through the real routes with real sessions (and one personal access token);
 * what the copy holds is read three ways — the files it wrote, the page index,
 * and what the page API serves the caller for each new page.
 *
 * This file holds the copies by an editor, a viewer and a personal access token, the
 * hidden pages and the space root; the owner's copies and the person the restricted
 * page is shared with are in copyAccessOwner.test.ts. The fixture is in
 * copyAccess.testApp.ts.
 */
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { User } from '../shared/contracts.js';
import * as session from './auth/session.js';
import * as storage from './fixture.js';
import {
  indexData,
  leafData,
  setUpCopyAccessFixture,
  snapshot,
  tearDownCopyAccessFixture,
  type Auth,
  type CopyAccessFixture,
  type Shape,
} from './copyAccess.testApp.js';

describe('copy and duplicate leave out what page access and .agent hide from the caller', () => {
  let teardownSchema: () => Promise<void>;
  let app: FastifyInstance;
  let owner: User;
  let editor: User;
  let viewer: User;
  let grantee: User;
  let spaceA: string;
  let spaceB: string;
  let editorAuth: Auth;
  let viewerAuth: Auth;
  let editorPatAuth: Auth;
  let ownerAuth: Auth;

  let spaceRootId: string;
  let handbook: storage.PageIndexEntry;
  let salaries: storage.PageIndexEntry;
  let playbook: storage.PageIndexEntry;
  let vault: storage.PageIndexEntry;
  let agentRules: storage.PageIndexEntry;
  let duplicate: CopyAccessFixture['duplicate'];
  let copyTo: CopyAccessFixture['copyTo'];
  let whatLanded: CopyAccessFixture['whatLanded'];
  let expectNoLeak: CopyAccessFixture['expectNoLeak'];

  beforeAll(async () => {
    ({ teardownSchema, app, owner, editor, viewer, grantee, spaceA, spaceB, ownerAuth, editorAuth, viewerAuth, editorPatAuth, spaceRootId, handbook, salaries, playbook, vault, agentRules, duplicate, copyTo, whatLanded, expectNoLeak } = await setUpCopyAccessFixture());
  });

  afterAll(async () => {
    await tearDownCopyAccessFixture({ app, spaceA, spaceB, teardownSchema });
  });

  const leaf: Shape = { ...leafData, rootId: () => handbook.id };
  const index: Shape = { ...indexData, rootId: () => playbook.id };

  it('precondition: page access hides the restricted pages from the editor and the viewer, not from the owner', async () => {
    for (const hiddenFrom of [editor, viewer, grantee]) {
      expect(await session.effectivePageRole(hiddenFrom, salaries)).toBeUndefined();
      expect(await session.effectivePageRole(hiddenFrom, vault)).toBeUndefined();
      expect(await session.effectivePageRole(hiddenFrom, handbook)).toBeDefined();
      expect(await session.effectivePageRole(hiddenFrom, playbook)).toBeDefined();
    }

    expect(await session.effectivePageRole(owner, salaries)).toBe('admin');
    expect(await session.effectivePageRole(editor, agentRules)).toBeUndefined();
  });

  describe.each([leaf, index])('$label', (shape) => {
    it('Duplicate by an editor copies the open children and nothing below a page hidden from them', async () => {
      const before = await snapshot(spaceA);
      const res = await duplicate(shape.rootId(), editorAuth);
      expect(res.statusCode).toBe(201);
      await expectNoLeak(shape, before, spaceA, editorAuth, (res.json() as { id: string }).id);
    });

    it('Copy to another folder of the same space, by an editor', async () => {
      const before = await snapshot(spaceA);
      const res = await copyTo(shape.rootId(), spaceA, 'archive', editorAuth);
      expect(res.statusCode).toBe(201);
      await expectNoLeak(shape, before, spaceA, editorAuth, (res.json() as { id: string }).id);
    });

    it('Copy to another space where the editor is an editor', async () => {
      const before = await snapshot(spaceB);
      const res = await copyTo(shape.rootId(), spaceB, '', editorAuth);
      expect(res.statusCode).toBe(201);
      await expectNoLeak(shape, before, spaceB, editorAuth, (res.json() as { id: string }).id);
    });

    it('Copy by a viewer of the source space who is an editor of the destination', async () => {
      const before = await snapshot(spaceB);
      const res = await copyTo(shape.rootId(), spaceB, 'from-viewer', viewerAuth);
      expect(res.statusCode).toBe(201);
      await expectNoLeak(shape, before, spaceB, viewerAuth, (res.json() as { id: string }).id);
    });
  });

  it('Duplicate with a personal access token goes through the same check', async () => {
    const before = await snapshot(spaceA);
    const res = await duplicate(handbook.id, editorPatAuth);
    expect(res.statusCode).toBe(201);
    await expectNoLeak(leaf, before, spaceA, editorPatAuth, (res.json() as { id: string }).id);
  });

  it('a hidden page itself cannot be copied or duplicated by id — and nothing is written', async () => {
    for (const hidden of [salaries, vault]) {
      for (const [who, auth] of [
        ['editor', editorAuth],
        ['viewer', viewerAuth],
      ] as const) {
        const read = await app.inject({ method: 'GET', url: `/api/pages/${hidden.id}`, headers: auth });
        expect(read.statusCode, `${who} reads ${hidden.relPath}`).toBeGreaterThanOrEqual(400);
        const before = await snapshot(spaceB);
        const copy = await copyTo(hidden.id, spaceB, '', auth);
        const dup = await duplicate(hidden.id, auth);
        expect([copy.statusCode, dup.statusCode], `${who} copies ${hidden.relPath}`).toEqual([read.statusCode, read.statusCode]);
        const after = await snapshot(spaceB);
        expect([...after.files.keys()].filter((rel) => !before.files.has(rel)), `${who} / ${hidden.relPath}`).toEqual([]);
        expect(after.ids.size).toBe(before.ids.size);
      }
    }
  });

  it('an .agent page cannot be copied or duplicated by a non-admin — it answers like a page that does not exist', async () => {
    const before = await snapshot(spaceA);
    expect((await duplicate(agentRules.id, editorAuth)).statusCode).toBe(404);
    expect((await copyTo(agentRules.id, spaceB, '', editorAuth)).statusCode).toBe(404);
    expect([...(await snapshot(spaceA)).files.keys()].filter((rel) => !before.files.has(rel))).toEqual([]);
  });

  describe('the space root, which holds .agent and every other page of the space', () => {
    const everything: Shape = {
      label: 'space root',
      rootId: () => spaceRootId,
      forbidden: [...leaf.forbidden, ...index.forbidden, 'AGENT-SECRET', '.agent', 'notes.txt', 'DOT-SECRET'],
      expected: [],
      descendantTitles: [],
    };

    it('duplicates only the root index file', async () => {
      const before = await snapshot(spaceA);
      const res = await duplicate(spaceRootId, editorAuth);
      expect(res.statusCode).toBe(201);
      const landed = await whatLanded(before, spaceA, editorAuth);
      expect(landed.entries).toHaveLength(1);
      expect(landed.entries[0].id).not.toBe(spaceRootId);
    });

    for (const [who, authOf] of [
      ['an editor', () => editorAuth],
      ['a viewer of the source space', () => viewerAuth],
    ] as const) {
      it(`copied into another space by ${who}: no .agent folder, no hidden page, no dot folder`, async () => {
        const auth = authOf();
        const before = await snapshot(spaceB);
        const res = await copyTo(spaceRootId, spaceB, `root-of-a-${who.split(' ')[1]}`, auth);
        expect(res.statusCode).toBe(201);
        const landed = await whatLanded(before, spaceB, auth);

        const leaks = {
          disk: everything.forbidden.filter((f) => landed.disk.includes(f)),
          index: everything.forbidden.filter((f) => landed.index.includes(f)),
          served: everything.forbidden.filter((f) => landed.served.includes(f)),
        };

        expect(leaks).toEqual({ disk: [], index: [], served: [] });
        expect(everything.expected.filter((e) => !landed.disk.includes(e))).toEqual([]);
        expect(landed.entries).toHaveLength(1);
        expect(landed.entries[0].id).not.toBe(spaceRootId);
      });
    }
  });

  // The space-root copy above carries only the root file, so its leak check
  // has nothing to catch. This subtree holds the three kinds of unreadable
  // page (Salaries, Vault, Rules) as children of one open page, so a copy
  // into another space would carry them if the check failed. The owner's
  // copy is the positive control: it must carry all three.
  describe('a subtree that holds pages the copier cannot read, copied into another space', () => {
    const secrets = ['BUNDLE-SECRET-SALARIES', 'BUNDLE-SECRET-VAULT', 'BUNDLE-SECRET-RULES'];
    const hiddenTitles = ['Salaries', 'Vault', 'Rules'];
    let bundle: storage.PageIndexEntry;

    beforeAll(async () => {
      const doc = async (parentPath: string, title: string, body: string) => {
        const meta = await storage.createPage({ space: spaceA, parentPath, title, kind: 'doc' });
        await storage.writeDocBody(meta.id, `# ${title}\n\n${body}\n`);

        return storage.requireEntry(meta.id);
      };

      bundle = await doc('', 'Bundle', 'BUNDLE-ROOT-BODY');
      await doc('bundle', 'Bundle Open', 'BUNDLE-OPEN-BODY');

      for (const [i, title] of hiddenTitles.entries()) {
        const hidden = await doc('bundle', title, secrets[i]);
        await storage.setAccess(owner, hidden, 'restricted', []);
      }
    });

    it('control: the owner, who reads every page, copies all of them', async () => {
      const before = await snapshot(spaceB);
      const res = await copyTo(bundle.id, spaceB, 'bundle-owner', ownerAuth);
      expect(res.statusCode).toBe(201);
      const landed = await whatLanded(before, spaceB, ownerAuth);
      expect(landed.entries.map((e) => e.title)).toEqual(expect.arrayContaining(['Bundle', 'Bundle Open', ...hiddenTitles]));
      expect(secrets.filter((x) => !landed.disk.includes(x))).toEqual([]);
    });

    for (const [who, authOf] of [
      ['an editor', () => editorAuth],
      ['a viewer of the source space', () => viewerAuth],
    ] as const) {
      it(`${who} copies the open pages and none of Salaries, Vault or Rules`, async () => {
        const auth = authOf();
        const before = await snapshot(spaceB);
        const res = await copyTo(bundle.id, spaceB, `bundle-${who.split(' ')[1]}`, auth);
        expect(res.statusCode).toBe(201);
        const landed = await whatLanded(before, spaceB, auth);
        const titles = landed.entries.map((e) => e.title);
        expect(titles).toEqual(expect.arrayContaining(['Bundle', 'Bundle Open']));

        for (const hidden of hiddenTitles) expect(titles).not.toContain(hidden);

        const leaks = {
          disk: secrets.filter((x) => landed.disk.includes(x)),
          index: secrets.filter((x) => landed.index.includes(x)),
          served: secrets.filter((x) => landed.served.includes(x)),
        };

        expect(leaks).toEqual({ disk: [], index: [], served: [] });
      });
    }
  });
});
