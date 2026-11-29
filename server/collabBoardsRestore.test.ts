/**
 * Finding 20: a board version restored into an OPEN room. The row, its explicit
 * version, the live room and a later flush all hold the restored version.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import { createRequire } from 'node:module';
import { setUpTestSchema, deleteTestSpace } from './db/testSchema.js';
import * as storage from './fixture.js';
import * as collab from './collab.js';
import { restoreVersion } from './content/restoreVersion.js';
import { listPageVersions, readPageVersion } from './content/history.js';
import { readPageContentRow } from './content/pageContent.js';
import { decodeScenePayload, extractScenePayload, renderSceneSvg } from './confluenceWhiteboard.js';
import type { ExcalidrawScene } from './confluenceWhiteboard.js';
import { fixtureScene, makeElement } from './collabBoardsFixture.js';

let teardownSchema: () => Promise<void>;

beforeAll(async () => {
  teardownSchema = await setUpTestSchema();
});

afterAll(async () => {
  await teardownSchema();
});




const nodeRequire = createRequire(import.meta.url);

const liveDocs = (nodeRequire('y-websocket/bin/utils') as { docs: Map<string, Y.Doc> }).docs;

async function makeLiveBoard(label: string, scene: ExcalidrawScene): Promise<{ space: string; id: string }> {
  const space = await storage.createSpace(`${label} ${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, null);
  const page = await storage.createPage({ space: space.slug, parentPath: '', title: 'Board', kind: 'board' });
  await storage.writeBoardSvg(page.id, renderSceneSvg(scene), true);
  const ydoc = new Y.Doc();
  await collab.bindState(page.id, ydoc);
  liveDocs.set(page.id, ydoc);

  return { space: space.slug, id: page.id };
}

describe('a board restore into an open room', () => {
  it('RESTORE: restoring an earlier version replaces the open room and the row', async () => {
    const scene = fixtureScene();
    const { space, id } = await makeLiveBoard('Board Restore Open', scene);

    try {
      const v1 = (await listPageVersions(id))[0]!.rev;
      const extra = makeElement('el-d', { index: 'a3', x: 300 });
      await collab.editBoardScene(id, { ...scene, elements: [...scene.elements, extra] });
      // Finding 5: a live board API write commits before it answers.
      const edited = (await readPageContentRow(id))!;
      expect((await listPageVersions(id))[0]!.rev).toBe(edited.rev);

      await restoreVersion(id, v1);
      // Finding 20: the restore commits before it returns; the row and its
      // explicit version agree at once, with no test-supplied flush.
      const committed = (await readPageContentRow(id))!;
      expect((await listPageVersions(id))[0]!.rev).toBe(committed.rev);
      expect(await readPageVersion(id, committed.rev)).toBe(committed.body);
      // F20: the COMMITTED row must hold the restored scene, not only the room.
      const committedScene = decodeScenePayload(extractScenePayload(committed.body)!);
      expect(committedScene.elements.filter((e) => !e.isDeleted).map((e) => e.id).sort()).toEqual(scene.elements.map((e) => e.id).sort());
      const liveIds = () => collab.getLiveBoardScene(id)!.elements.filter((e) => !e.isDeleted).map((e) => e.id).sort();
      expect(liveIds()).toEqual(scene.elements.map((e) => e.id).sort());

      // And a later flush must not bring the extra element back, in the row or
      // the room.
      await collab.persistDoc(id, liveDocs.get(id)!);
      expect(liveIds()).toEqual(scene.elements.map((e) => e.id).sort());
      const afterFlush = (await readPageContentRow(id))!;
      const afterScene = decodeScenePayload(extractScenePayload(afterFlush.body)!);
      expect(afterScene.elements.filter((e) => !e.isDeleted).map((e) => e.id).sort()).toEqual(scene.elements.map((e) => e.id).sort());
    } finally {
      liveDocs.delete(id);
      await deleteTestSpace(space);
    }
  });

});
