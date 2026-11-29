/**
 * F8: a move rebase derives its text from the MERGED locked state, not from a
 * read of the live room made before the row lock. A PUT commits its paragraph,
 * and the move's locked callback runs before that commit's room publication:
 * the live room still holds the old paragraph, the row already holds the new
 * one.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { setUpTestSchema, deleteTestSpace } from './db/testSchema.js';
import * as storage from './fixture.js';
import * as collab from './collab.js';

const control = vi.hoisted(() => ({
  pauseNext: false,
  entered: undefined as undefined | (() => void),
  release: undefined as undefined | Promise<void>,
}));

vi.mock('./content/pageContent.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./content/pageContent.js')>();

  return {
    ...actual,
    writePageContent: async (...args: Parameters<typeof actual.writePageContent>) => {
      const result = await actual.writePageContent(...args);

      if (control.pauseNext) {
        control.pauseNext = false;
        control.entered?.();
        await control.release;
      }

      return result;
    },
  };
});

const { loadSnapshot } = await import('./content/roomSnapshot.js');

const { yEngineFor } = await import('./content/yjsEngine.js');

const { docs } = (await import('node:module')).createRequire(import.meta.url)('y-websocket/bin/utils') as { docs: Map<string, Y.Doc> };

let teardownSchema: () => Promise<void>;

beforeAll(async () => {
  teardownSchema = await setUpTestSchema();
});

afterAll(async () => {
  await teardownSchema();
});

const AUTHOR = { name: 'Sotai', email: 'sotai@localhost' };

describe('a move rebase derives from the merged locked state (F8)', () => {
  it('a paragraph a PUT commits first survives the rebase', async () => {
    const space = await storage.createSpace(`Move Rebase ${Date.now()}`, null);

    try {
      const a = await storage.createPage({ space: space.slug, parentPath: '', title: 'A', kind: 'doc' });
      await storage.writeDocBody(a.id, '# A\n\nbody\n');
      const b = await storage.createPage({ space: space.slug, parentPath: '', title: 'B', kind: 'doc' });
      await storage.writeDocBody(b.id, '# B\n\n[to a](./a.md)\n');
      const oldBody = await storage.readFreshDocBody(b.id);

      const room = new Y.Doc();
      await collab.bindState(b.id, room);
      docs.set(b.id, room);

      try {
        let entered!: () => void;
        const reached = new Promise<void>((resolve) => (entered = resolve));
        let release!: () => void;
        const released = new Promise<void>((resolve) => (release = resolve));
        control.entered = entered;
        control.release = released;
        control.pauseNext = true;

        // The PUT commits the new paragraph and then pauses BEFORE publishing
        // it into the live room: exactly the commit/publication gap.
        const put = collab.editDocBody(b.id, `${oldBody}\n\nNEW PARAGRAPH\n`);
        await reached;

        const moving = collab.movePage(a.id, 'moved', AUTHOR);
        await moving;

        release();
        await put;

        const committed = await storage.readFreshDocBody(b.id);
        expect(committed).toContain('NEW PARAGRAPH');
        expect(committed).toContain('moved/a.md');
        expect(room.getText('content').toString()).toContain('NEW PARAGRAPH');
        expect(room.getText('content').toString()).toContain('moved/a.md');

        const stored = new Y.Doc();
        Y.applyUpdate(stored, (await loadSnapshot(b.id))!);
        expect(stored.getText('content').toString()).toContain('NEW PARAGRAPH');
        expect(stored.getText('content').toString()).toContain('moved/a.md');
      } finally {
        docs.delete(b.id);
      }
    } finally {
      control.pauseNext = false;
      control.entered = undefined;
      control.release = undefined;
      await deleteTestSpace(space.slug);
    }
  });

  it('clearing all prose is not replaced by the committed body during a move', async () => {
    const space = await storage.createSpace(`Move Rebase Empty ${Date.now()}`, null);

    try {
      const a = await storage.createPage({ space: space.slug, parentPath: '', title: 'A', kind: 'doc' });
      await storage.writeDocBody(a.id, '# A\n\nbody\n');
      const b = await storage.createPage({ space: space.slug, parentPath: '', title: 'B', kind: 'doc' });
      await storage.writeDocBody(b.id, '# B\n\n[to a](./a.md)\n');

      // A live room holding the committed snapshot, with every character
      // deleted. It is seeded directly (no writer/timer): the deletion must
      // reach the move as the room's valid empty state.
      const room = new Y.Doc();
      yEngineFor(room).applyUpdate(room, (await loadSnapshot(b.id))!);
      docs.set(b.id, room);

      try {
        const text = room.getText('content');
        text.delete(0, text.length);
        expect(text.toString()).toBe('');

        await collab.movePage(a.id, 'moved', AUTHOR);
        const committed = await storage.readFreshDocBody(b.id);
        expect(committed).not.toContain('# B');
        expect(committed).not.toContain('to a');
        expect(room.getText('content').toString()).not.toContain('# B');
        expect(room.getText('content').toString()).not.toContain('to a');
      } finally {
        docs.delete(b.id);
      }
    } finally {
      control.pauseNext = false;
      await deleteTestSpace(space.slug);
    }
  });
});
