import { query } from './db/pool.js';
import { afterAll, beforeAll, expect, it } from 'vitest';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as Y from 'yjs';
import { createRequire } from 'node:module';
import { setUpTestSchema, deleteTestSpace } from './db/testSchema.js';
import * as storage from './fixture.js';
import * as collab from './collab.js';

let cleanup: () => Promise<void>;

beforeAll(async () => { cleanup = await setUpTestSchema(); });

afterAll(async () => { await cleanup(); });

it.each(['root', 'live root', 'child'])('FR10: a %s title rename preserves the space metadata', async kind => {
  const space = await storage.createSpace(`Independent title ${Date.now()}`, null);
  const metadata = () => query('SELECT name,content FROM space_settings WHERE space_slug=$1 ORDER BY name',[space.slug]);
  const before = await metadata();
  const root = (await storage.listEntries(space.slug)).find(e => e.isIndex)!;
  const id = kind === 'child' ? (await storage.createPage({ space: space.slug, parentPath: '', title: 'Child', kind: 'doc' })).id : root.id;
  const { docs } = createRequire(import.meta.url)('y-websocket/bin/utils') as { docs: Map<string, Y.Doc> };
  const room = new Y.Doc();

  try {
    if (kind === 'live root') {
      docs.set(id, room); await collab.bindState(id, room);
      expect(await collab.applyH1Rename(id, 'New page title')).toBe(true);
    } else await storage.renameDocDirect(id, 'New page title');
    expect((await storage.requireEntry(id)).title).toBe('New page title');
    expect((await storage.getSpaceInfo(space.slug))!.name).toBe(space.name);
    expect(await metadata()).toEqual(before);
  } finally { docs.delete(id); room.destroy(); await deleteTestSpace(space.slug); }
});
