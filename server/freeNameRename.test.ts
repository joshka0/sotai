import { textPage } from './content/fixture.js';
/**
 * A base / base is named by its file, as in Obsidian (owner, 16.10.2026): the
 * rename takes any valid file name — Cyrillic, spaces — keeps the extension, the
 * page id and the property sidecar, rewrites the links to it (wikilinks,
 * markdown links, base file cards) in native and light-footprint spaces
 * alike, and lands as one commit. Real fs + real PG + real git, no HTTP layer.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { setUpTestSchema, deleteTestSpace } from './db/testSchema.js';
import * as storage from './fixture.js';
import * as collab from './collab.js';
import * as propsSidecar from './propsSidecar.js';
import * as authStore from './fixture.js';
import type { User } from '../shared/contracts.js';

const AUTHOR = { name: 'Rename Tester', email: 'rename@example.test' };

const execFileAsync = promisify(execFile);

async function entryAt(space: string, relPath: string): Promise<storage.PageIndexEntry> {
  const entry = (await storage.listEntries(space)).find((e) => e.relPath === relPath);
  expect(entry, `entry ${relPath}`).toBeDefined();

  return entry!;
}

const BASE_TEXT = 'views:\n  - type: table\n    name: Table\n';

describe('free-name rename of bases', () => {
  let teardownSchema: () => Promise<void>;
  let owner: User;
  let space: string;

  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
    const stamp = Date.now();
    owner = await authStore.createUser({ email: `free-name-n-${stamp}@test.local`, name: 'Owner', isAdmin: false });
    space = (await storage.createSpace(`Free Name Native ${stamp}`, null)).slug;
    await authStore.setMembership(space, owner.id, 'editor');
    await textPage(space,'Notes/Plan.md','# Plan\n\nAlso [[Tasks.base]].\n');
    await textPage(space,'Tasks.base',BASE_TEXT);
    await propsSidecar.putSidecarText(space,'Tasks.base','owner: bob\n');

  });

  afterAll(async () => {
    await deleteTestSpace(space).catch(() => {});
    await teardownSchema();
  });



  it('renames a base the same way: file, sidecar, wikilink, id', async () => {
    const before = await entryAt(space, 'Tasks.base');
    await collab.renamePageSlug(before.id, 'Мої задачі');
    const after = await entryAt(space, 'Мої задачі.base');
    expect(await storage.readCommittedBody(after.id)).toBe(BASE_TEXT);
    expect(after.id).toBe(before.id);
    expect(after.kind).toBe('base');
    expect(await propsSidecar.readSidecarText(space, 'Мої задачі.base')).toContain('owner: bob');
    expect(await propsSidecar.readSidecarText(space,'Tasks.base')).toBeNull();
    expect(await storage.readCommittedBody((await entryAt(space, 'Notes/Plan.md')).id)).toContain('[[Мої задачі.base]]');
  });

  it('refuses invalid names and a name that is taken, touching nothing', async () => {
    const base = await entryAt(space, 'Мої задачі.base');

    for (const bad of ['', '   ', '.hidden', 'a/b', 'a\\b', 'a:b', 'a*b', 'a?b', 'a"b', 'a<b', 'a>b', 'a|b', 'a\u0007b', 'ends.', 'x'.repeat(250), '.base']) {
      await expect(collab.renamePageSlug(base.id, bad), JSON.stringify(bad)).rejects.toMatchObject({ status: 400 });
    }

    await textPage(space, 'Taken.base', BASE_TEXT);
    await expect(collab.renamePageSlug(base.id, 'Taken')).rejects.toMatchObject({ status: 409 });
    expect(await storage.getEntryIdByExactPath(space,'Мої задачі.base')).toBe(base.id);
  });

  it('a change of letter case only is a rename, not a collision; the same name is a no-op', async () => {
    const base = await entryAt(space, 'Мої задачі.base');
    await collab.renamePageSlug(base.id, 'мої задачі');
    expect((await entryAt(space, 'мої задачі.base')).id).toBe(base.id);
    expect(await storage.getEntryIdByExactPath(space, 'Мої задачі.base')).toBeUndefined();
    const result = await storage.renamePageSlug(base.id, 'мої задачі');
    expect(result.moved).toEqual([]);
  });

  it('an ordinary note still takes only a slug', async () => {
    const note = await entryAt(space, 'Notes/Plan.md');
    await expect(collab.renamePageSlug(note.id, 'Мої задачі')).rejects.toMatchObject({ status: 400 });
  });
});
