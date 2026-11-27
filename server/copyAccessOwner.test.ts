import * as authorization from './authorization/store.js';
import { snapshot as policySnapshot } from './authz/replay.js';
import { flag } from './authz/facts.js';
/**
 * Copying and duplicating a page with its children, seen by the owner of the
 * restrictions and by a person a restricted page is shared with: the copy of a
 * restricted page stays restricted (to the owner alone, or to the person who made
 * the copy), and the originals keep their rules. What an editor, a viewer or a
 * token may copy is in copyAccess.test.ts, which also describes the fixture; the
 * fixture itself is in copyAccess.testApp.ts.
 */
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { User } from '../shared/contracts.js';
import * as session from './auth/session.js';
import { query } from './db/pool.js';
import * as pageAccess from './fixture.js';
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
  let ownerAuth: Auth;
  let granteeAuth: Auth;

  let handbook: storage.PageIndexEntry;
  let salaries: storage.PageIndexEntry;
  let playbook: storage.PageIndexEntry;
  let vault: storage.PageIndexEntry;
  let duplicate: CopyAccessFixture['duplicate'];
  let copyTo: CopyAccessFixture['copyTo'];
  let whatLanded: CopyAccessFixture['whatLanded'];

  beforeAll(async () => {
    ({ teardownSchema, app, owner, editor, viewer, grantee, spaceA, spaceB, ownerAuth, granteeAuth, handbook, salaries, playbook, vault, duplicate, copyTo, whatLanded } = await setUpCopyAccessFixture());
  });

  afterAll(async () => {
    await tearDownCopyAccessFixture({ app, spaceA, spaceB, teardownSchema });
  });

  const leaf: Shape = { ...leafData, rootId: () => handbook.id };
  const index: Shape = { ...indexData, rootId: () => playbook.id };

  describe('the owner, who may read everything', () => {
    async function ownerCopy(shape: Shape, how: 'duplicate' | 'copy-to-b') {
      const before = await snapshot(how === 'duplicate' ? spaceA : spaceB);
      const res = how === 'duplicate' ? await duplicate(shape.rootId(), ownerAuth) : await copyTo(shape.rootId(), spaceB, 'owner-copies', ownerAuth);
      expect(res.statusCode).toBe(201);
      const dest = how === 'duplicate' ? spaceA : spaceB;
      const landed = await whatLanded(before, dest, ownerAuth);

      return { landed, copyRootId: (res.json() as { id: string }).id };
    }

    async function accessRow(pageId: string): Promise<{restricted:boolean;grants:number}> {
      const facts=policySnapshot((await authorization.current()).state),id=await authorization.id('node',pageId);

      return {restricted:flag(facts,{$:'Restricted'},id),grants:facts.filter(f=>f.object===id&&f.relation.$==='GrantUser').length};
    }

    for (const how of ['duplicate', 'copy-to-b'] as const) {
      it(`copies everything of the leaf shape (${how}); fresh copies inherit destination access`, async () => {
        const { landed, copyRootId } = await ownerCopy(leaf, how);

        for (const marker of [...leaf.expected, 'LEAF-SECRET-SALARIES', 'LEAF-SECRET-BONUS', 'LEAF-SECRET-CHART', 'LEAF-SECRET-SALARY-IMG']) expect(landed.disk).toContain(marker);
        expect(landed.disk).not.toContain('DOT-SECRET');
        expect(landed.entries.filter((e) => e.id !== copyRootId).map((e) => e.title).sort()).toEqual(['Bonus', 'First Week', 'Onboarding', 'Salaries']);

        const salariesCopy = landed.entries.find((e) => e.title === 'Salaries')!;
        const bonusCopy = landed.entries.find((e) => e.title === 'Bonus')!;
        expect(await accessRow(salariesCopy.id)).toEqual({ restricted:false, grants:0 });
        expect(await accessRow(bonusCopy.id)).toEqual({ restricted:false, grants:0 }); // the original had no restriction
        expect(await session.effectivePageRole(owner, salariesCopy)).toBe('admin');

        for (const other of [editor, viewer, grantee]) expect(await session.effectivePageRole(other, salariesCopy)).toBeDefined();
        expect(await session.effectivePageRole(editor, bonusCopy)).toBeDefined();
      });

      it(`copies everything of the index shape (${how}); the index file copy does not include its siblings`, async () => {
        const { landed, copyRootId } = await ownerCopy(index, how);

        for(const marker of index.expected)expect(landed.disk).toContain(marker);
        expect(landed.entries.map(e=>e.id)).toEqual([copyRootId]);
        expect(landed.disk).not.toContain('INDEX-SECRET-VAULT');
        expect(landed.disk).not.toContain('INDEX-OPEN-BODY');
      });
    }

    it('the originals keep their restrictions and grants', async () => {
      expect(await accessRow(salaries.id)).toEqual({restricted:true,grants:0});
      expect(await accessRow(vault.id)).toEqual({restricted:true,grants:0});
      expect(await session.effectivePageRole(editor, salaries)).toBeUndefined();
    });
  });

  describe('a person the restricted page is shared with', () => {
    it('copies readable content into fresh nodes that inherit destination access; the original grants stay unchanged', async () => {
      await pageAccess.setAccess(owner, salaries, 'restricted', [{ userId: grantee.id, role: 'viewer' }]);

      try {
        expect(await session.effectivePageRole(grantee, salaries)).toBe('viewer');
        const before = await snapshot(spaceA);
        const res = await duplicate(handbook.id, granteeAuth);
        expect(res.statusCode).toBe(201);
        const landed = await whatLanded(before, spaceA, granteeAuth);

        // The grantee reads Salaries, so its text and its private files come along; Bonus is below it and rides with it.
        for (const marker of ['LEAF-SECRET-SALARIES', 'LEAF-SECRET-BONUS', 'LEAF-SECRET-SALARY-IMG', 'LEAF-SECRET-CHART']) expect(landed.disk).toContain(marker);
        expect(landed.disk).not.toContain('DOT-SECRET');

        const salariesCopy = landed.entries.find((e) => e.title === 'Salaries')!;
        const node=(await authorization.node(salariesCopy.id))!;
        const facts=policySnapshot((await authorization.current()).state);
        expect(flag(facts,{$:'Restricted'},await authorization.id('node',node.id))).toBe(false);
        expect(await session.effectivePageRole(grantee,salariesCopy)).toBe('editor');

        for(const other of [owner,editor,viewer])expect(await session.effectivePageRole(other,salariesCopy)).toBeDefined();
        // The original's rule is untouched.
        expect(await session.effectivePageRole(grantee, salaries)).toBe('viewer');
      } finally {
        await pageAccess.setAccess(owner, salaries, 'restricted', []);
      }
    });
  });
});
