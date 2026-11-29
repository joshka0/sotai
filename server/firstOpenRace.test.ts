/**
 * F3: the first-open seed and the snapshot are one locked transition. A page
 * with no snapshot that a REST write commits under the opener must not merge
 * the opener's independent seed into the newer snapshot.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { setUpTestSchema, deleteTestSpace } from './db/testSchema.js';
import * as storage from './fixture.js';

const control = vi.hoisted(() => ({
  pauseNext: false,
  entered: undefined as undefined | (() => void),
  release: undefined as undefined | Promise<void>,
}));

vi.mock('./content/roomSnapshot.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./content/roomSnapshot.js')>();

  return {
    ...actual,
    storeSnapshot: async (pageId: string, doc: Y.Doc) => {
      if (control.pauseNext) {
        control.pauseNext = false;
        control.entered?.();
        await control.release;
      }

      return actual.storeSnapshot(pageId, doc);
    },
    initDocSnapshot: async (pageId: string, doc: Y.Doc) => {
      if (control.pauseNext) {
        control.pauseNext = false;
        control.entered?.();
        await control.release;
      }

      return actual.initDocSnapshot(pageId, doc);
    },
  };
});

const collab = await import('./collab.js');

const { loadSnapshot } = await import('./content/roomSnapshot.js');

let teardownSchema: () => Promise<void>;

beforeAll(async () => {
  teardownSchema = await setUpTestSchema();
});

afterAll(async () => {
  await teardownSchema();
});

const delay = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

describe('the first-open seed does not split body and snapshot (F3)', () => {
  it('a REST write that commits first is the snapshot the room adopts', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const space = await storage.createSpace(`First Open ${Date.now()}`, null);

    try {
      const page = await storage.createPage({ space: space.slug, parentPath: '', title: 'First', kind: 'doc' });
      expect(await loadSnapshot(page.id)).toBeUndefined();

      let entered!: () => void;
      const reached = new Promise<void>((resolve) => (entered = resolve));
      let release!: () => void;
      const released = new Promise<void>((resolve) => (release = resolve));
      control.entered = entered;
      control.release = released;
      control.pauseNext = true;

      const room = new Y.Doc();
      // The opening room is already the one y-websocket serves (this is the
      // state a real first open is in while bindState runs).
      const { docs } = (await import('node:module')).createRequire(import.meta.url)('y-websocket/bin/utils') as { docs: Map<string, Y.Doc> };
      docs.set(page.id, room);

      try {
        const binding = collab.bindState(page.id, room);
        const paused = await Promise.race([reached.then(() => true), delay(400).then(() => false)]);
        // The opener has no snapshot yet. A REST write now finds the OPENING
        // room, commits B, and publishes B into that same room.
        await collab.editDocBody(page.id, '# First\n\nB\n');

        if (paused) release();
        await binding;

        const body = await storage.readFreshDocBody(page.id);
        expect(body).toContain('B');
        expect(room.getText('content').toString()).toBe(body);
        const stored = new Y.Doc();
        Y.applyUpdate(stored, (await loadSnapshot(page.id))!);
        expect(stored.getText('content').toString()).toBe(body);
      } finally {
        docs.delete(page.id);
      }

      const body = await storage.readFreshDocBody(page.id);
      expect(body).toContain('B');
      expect(room.getText('content').toString()).toBe(body);
      const stored = new Y.Doc();
      Y.applyUpdate(stored, (await loadSnapshot(page.id))!);
      expect(stored.getText('content').toString()).toBe(body);
    } finally {
      control.pauseNext = false;
      vi.restoreAllMocks();
      await deleteTestSpace(space.slug);
    }
  });
});
