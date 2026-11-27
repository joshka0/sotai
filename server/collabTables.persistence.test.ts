import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as Y from "yjs";
import { setUpTestSchema, deleteTestSpace } from "./db/testSchema.js";
import * as storage from "./fixture.js";
import { waitForCommittedContent } from "./testWait.js";
import * as collab from "./collab.js";
import { loadSnapshot } from "./content/roomSnapshot.js";
import { listPageVersions, readPageVersion } from "./content/history.js";
import { readPageContentRow } from "./content/pageContent.js";
import { isTableParseError, parseTableFile } from "../shared/tables/index.js";
import type { TableDoc } from "../shared/contracts.js";
import { COLUMNS, row, fixtureDoc, seededYDoc, fork, sync } from './collabTables.fixture.js';

describe('table bindState / persistDoc (real PG + real files)', () => {
  let teardownSchema: () => Promise<void>;
  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
  });
  afterAll(async () => {
    await teardownSchema();
  });

  /** Creates a real table page whose file holds the fixture's rows. */
  async function makeTablePage(label: string): Promise<{ space: string; id: string; contentId: string }> {
    const space = await storage.createSpace(`${label} ${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, null);
    const page = await storage.createPage({ space: space.slug, parentPath: '', title: 'Weekly Plan', kind: 'table', columns: COLUMNS });
    const base = fixtureDoc(page.id);
    await storage.writeTableDoc(page.id, base);
    const entry = await storage.requireEntry(page.id);
    expect(entry.kind).toBe('table');

    return { space: space.slug, id: page.id, contentId: entry.id };
  }

  async function readFile(contentId: string): Promise<TableDoc> {
    const parsed = parseTableFile(await storage.readCommittedBody(contentId));

    if (isTableParseError(parsed)) throw new Error(parsed.message);

    return parsed;
  }

  /** A table with a live room, and the rev of its committed fixture state. */
  async function makeRestoreTable(label: string): Promise<{ space: string; id: string; ydoc: Y.Doc; contentId: string; rev: number }> {
    const { space, id, contentId } = await makeTablePage(label);
    const rev = (await listPageVersions(id))[0]!.rev;
    const ydoc = new Y.Doc();
    await collab.bindState(id, ydoc);
    const { createRequire } = await import('node:module');
    const docs = (createRequire(import.meta.url)('y-websocket/bin/utils') as { docs: Map<string, Y.Doc> }).docs;
    docs.set(id, ydoc);

    return { space, id, ydoc, contentId, rev };
  }

  it('SEED: a blank Y.Doc is populated into the six structural roots, and marked seeded', async () => {
    const { space, id } = await makeTablePage('Table Seed');

    try {
      const ydoc = new Y.Doc();
      await collab.bindState(id, ydoc);

      const roots = collab.tableRoots(ydoc);
      expect(roots.columns.length).toBe(5);
      expect(roots.rows.length).toBe(3);
      expect(roots.views.length).toBe(1);
      expect(roots.head.toString()).toContain('# Weekly Plan');
      expect(roots.tail.toString()).toContain('Trailing prose');
      expect(roots.meta.get('id')).toBe(id);
      expect(collab.isTableYDocSeeded(ydoc)).toBe(true);

      // longtext cells are Y.Text (character-mergeable), scalars are plain values.
      expect(roots.rows.get(0).get('goal')).toBeInstanceOf(Y.Text);
      expect(roots.rows.get(0).get('done')).toBe(false);

      // ...and the whole thing materializes back to exactly the file's doc.
      expect(collab.tableDocFromYDoc(ydoc)).toEqual(fixtureDoc(id));

      // The first-ever bind stores a snapshot immediately (the restart window closes here).
      expect(await loadSnapshot(id)).toBeDefined();
    } finally {
      await deleteTestSpace(space);
    }
  });

  it('RESTART: a client holding the table across a restart does not get its rows doubled', async () => {
    const { space, id } = await makeTablePage('Table Doubling');

    try {
      const beforeRestart = new Y.Doc();
      await collab.bindState(id, beforeRestart);
      const client = fork(beforeRestart);

      // Server restarts: brand new empty Y.Doc for the same room.
      const afterRestart = new Y.Doc();
      await collab.bindState(id, afterRestart);

      sync(afterRestart, client);

      expect(collab.tableDocFromYDoc(afterRestart).rows).toHaveLength(3);
      expect(collab.tableDocFromYDoc(client).rows).toHaveLength(3);
      expect(collab.tableDocFromYDoc(afterRestart).columns).toHaveLength(5);
      expect(collab.tableDocFromYDoc(afterRestart).head).toBe(fixtureDoc(id).head); // not head+head
    } finally {
      await deleteTestSpace(space);
    }
  });

  it('SEATBELT (a): a Y.Doc that was never seeded cannot overwrite the file', async () => {
    const { space, id, contentId } = await makeTablePage('Table Seatbelt Unseeded');

    try {
      await new Promise((r) => setTimeout(r, 300)); // let the create's mirror settle
      const before = await storage.readCommittedBody(contentId);
      // Deliberately shaped so that ONLY guard (a) can refuse it: it has MORE
      // rows than the file (so the shrink guard (d) can't fire) and a full
      // schema (so the blank guard (e) can't either) — it is simply a Y.Doc
      // that never went through a completed seed.
      const rogue = new Y.Doc();
      const extra = fixtureDoc(id);
      extra.rows.push(row('r0000009', 'W9', 'rogue', 'Never seeded', false, 'TODO'));
      rogue.transact(() => collab.seedTableYDoc(rogue, extra));
      expect(collab.isTableYDocSeeded(rogue)).toBe(false);

      await collab.persistDoc(id, rogue);
      expect(await storage.readCommittedBody(contentId)).toBe(before);
    } finally {
      await deleteTestSpace(space);
    }
  });

  it("SEATBELT (b): a doc whose table id doesn't match the file's cannot overwrite it", async () => {
    const { space, id, contentId } = await makeTablePage('Table Seatbelt Id');

    try {
      await new Promise((r) => setTimeout(r, 300)); // let the create's mirror settle
      const before = await storage.readCommittedBody(contentId);
      const wrong = seededYDoc(fixtureDoc('01someothertableid'));
      await collab.persistDoc(id, wrong);
      expect(await storage.readCommittedBody(contentId)).toBe(before);
    } finally {
      await deleteTestSpace(space);
    }
  });

  it('SEATBELT (d): an unconfirmed-seeded doc with fewer rows than the file is refused', async () => {
    const { space, id, contentId } = await makeTablePage('Table Seatbelt Shrink');

    try {
      const before = await storage.readCommittedBody(id);
      const partial = seededYDoc({ ...fixtureDoc(id), rows: [row('r0000001', 'W8', 'sk', 'Ship the thing', false, 'TODO')] });
      expect(collab.isDocSeeded(id)).toBe(false); // never went through ensureDocSeeded
      await collab.persistDoc(id, partial);
      expect(await storage.readCommittedBody(id)).toBe(before);
      expect(await readPageVersion(id, (await listPageVersions(id))[0]!.rev)).toBe(before);
    } finally {
      await deleteTestSpace(space);
    }
  });

  it('SEATBELT (e): a doc with neither rows nor columns is refused even though it IS marked seeded', async () => {
    const { space, id, contentId } = await makeTablePage('Table Seatbelt Blank');

    try {
      // The setup write's mirror runs after its commit: wait for the file.
      await waitForCommittedContent(async () => (await storage.readCommittedBody(contentId)) === (await storage.readCommittedBody(id)));
      const before = await storage.readCommittedBody(contentId);
      const blank = seededYDoc({ ...fixtureDoc(id), rows: [], columns: [] });
      expect(collab.isTableYDocSeeded(blank)).toBe(true);
      await collab.persistDoc(id, blank);
      expect(await storage.readCommittedBody(contentId)).toBe(before);
    } finally {
      await deleteTestSpace(space);
    }
  });



  it('WRITE-BACK: a seeded doc\'s edits reach the file through serializeTableFile, and a no-op change does not rewrite it', async () => {
    const { space, id, contentId } = await makeTablePage('Table Write Back');

    try {
      const ydoc = new Y.Doc();
      await collab.bindState(id, ydoc);

      ydoc.transact(() => collab.tableRoots(ydoc).rows.get(0).set('owner', 'persisted'));
      await collab.persistDoc(id, ydoc);
      await waitForCommittedContent(async () => (await readFile(contentId)).rows[0].values.owner === 'persisted');

      // A write that changes the CRDT but not the serialization must not touch the file.
      const beforeRow = await readPageContentRow(contentId);
      ydoc.transact(() => collab.tableRoots(ydoc).rows.get(0).set('a-column-that-does-not-exist', 'orphan'));
      await collab.persistDoc(id, ydoc);
      expect((await readPageContentRow(contentId))?.body).toBe(beforeRow?.body);
      expect(await storage.readCommittedBody(contentId)).not.toContain('orphan');
    } finally {
      await deleteTestSpace(space);
    }
  });

  it("WRITE-BACK: a head with its trailing newline deleted is normalized, so the file still parses", async () => {
    const { space, id, contentId } = await makeTablePage('Table Head Newline');

    try {
      const ydoc = new Y.Doc();
      await collab.bindState(id, ydoc);

      const head = collab.tableRoots(ydoc).head;
      ydoc.transact(() => head.delete(head.length - 2, 2)); // strip the blank line before the marker
      expect(head.toString().endsWith('\n')).toBe(false);

      await collab.persistDoc(id, ydoc);
      const reparsed = parseTableFile(await storage.readCommittedBody(contentId));
      expect(isTableParseError(reparsed)).toBe(false); // would be "expected exactly one begin marker" without the fix
    } finally {
      await deleteTestSpace(space);
    }
  });

  it('doc-kind pages are completely unaffected by the table branches', async () => {
    const space = await storage.createSpace(`Doc Kind Untouched ${Date.now()}`, null);

    try {
      const page = await storage.createPage({ space: space.slug, parentPath: '', title: 'Plain Doc', kind: 'doc' });
      await storage.writeDocBody(page.id, '# Plain Doc\n\nOriginal body.\n');

      const ydoc = new Y.Doc();
      await collab.bindState(page.id, ydoc);
      expect(ydoc.getText('content').toString()).toBe('# Plain Doc\n\nOriginal body.\n');
      expect(collab.tableRoots(ydoc).rows.length).toBe(0); // no table roots ever populated

      ydoc.transact(() => ydoc.getText('content').insert(ydoc.getText('content').length, '\nAppended.\n'));
      await collab.persistDoc(page.id, ydoc);
      expect(await storage.readFreshDocBody(page.id)).toContain('Appended.');
    } finally {
      await deleteTestSpace(space.slug);
    }
  });
});
