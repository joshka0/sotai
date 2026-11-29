import { describe, expect, it } from "vitest";
import * as Y from "yjs";
import * as collab from "./collab.js";
import * as client from "../web/src/tables/collab/ydoc.js";
import { isTableParseError, parseTableFile, serializeTableFile } from "../shared/tables/index.js";
import { row, fixtureDoc, seededYDoc, fork, sync, rowById } from './collabTables.fixture.js';

describe('server <-> client Y.Doc structure parity', () => {
  it('a doc seeded by the SERVER reads correctly through the CLIENT module', async () => {
    const original = fixtureDoc();
    const ydoc = seededYDoc(original); // seeded with server/collab.ts's builders

    expect(client.isTableYDocSeeded(ydoc)).toBe(true);
    expect(client.tableDocFromYDoc(ydoc)).toEqual(original);
  });

  it('a doc seeded by the CLIENT reads correctly through the SERVER module', async () => {
    const original = fixtureDoc();
    const ydoc = new Y.Doc();
    ydoc.transact(() => {
      client.seedTableYDoc(ydoc, original);
      client.tableRoots(ydoc).meta.set('seeded', true);
    });

    expect(collab.isTableYDocSeeded(ydoc)).toBe(true);
    expect(collab.tableDocFromYDoc(ydoc)).toEqual(original);
  });

  it('a client patch and a server patch merge into one consistent table', async () => {
    const base = seededYDoc();
    const browser = fork(base);
    const server = fork(base);

    // Browser edits through the grid vocabulary...
    client.applyTablePatches(browser, [
      { kind: 'rows:update', rows: [{ id: 'r0000001', values: { owner: 'from-browser' } }] },
      { kind: 'rows:create', at: 0, rows: [row('r000000c', 'W9', 'client-row', 'Added in the browser', false, 'TODO')] },
    ]);
    // ...while the server applies a REST patch to the same room.
    server.transact(() => {
      const roots = collab.tableRoots(server);
      roots.rows.get(1).set('status', 'DONE');
    }, 'server');

    sync(browser, server);

    const viaClient = client.tableDocFromYDoc(browser);
    const viaServer = collab.tableDocFromYDoc(server);
    expect(viaClient).toEqual(viaServer); // both modules see the identical table
    expect(rowById(viaServer, 'r0000001').values.owner).toBe('from-browser');
    expect(rowById(viaServer, 'r0000002').values.status).toBe('DONE');
    expect(rowById(viaServer, 'r000000c').values.owner).toBe('client-row');

    // ...and it serializes to a valid file.
    const reparsed = parseTableFile(serializeTableFile(viaServer));
    expect(isTableParseError(reparsed)).toBe(false);
  });

  it('both modules agree on the root names and the transaction origins', async () => {
    const ydoc = seededYDoc();
    const s = collab.tableRoots(ydoc);
    const c = client.tableRoots(ydoc);
    // Same underlying Y types, not merely equal-looking ones.
    expect(c.meta).toBe(s.meta);
    expect(c.head).toBe(s.head);
    expect(c.tail).toBe(s.tail);
    expect(c.columns).toBe(s.columns);
    expect(c.rows).toBe(s.rows);
    expect(c.views).toBe(s.views);
    // The client's undo stack must not track the server's reconcile origin.
    expect(client.TABLE_LOCAL_ORIGIN).not.toBe(collab.TABLE_SEED_ORIGIN);
    expect(client.TABLE_LOCAL_ORIGIN).not.toBe(collab.TABLE_EDIT_ORIGIN);
  });
});
