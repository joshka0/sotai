/**
 * Contract: docs/design/sotai-rename-FAILURE-LIST.md, D11. A browser that opened a page before the rename holds its Yjs
 * state. When the server migrates the snapshot, that state must still merge into it: the text must not appear twice.
 * The pages and the database are in sotaiLegacyPages.ts and sotaiLegacyWorld.ts.
 */
import * as Y from 'yjs';
import { describe, expect, it, vi } from 'vitest';
import { migrateStoredMarkers } from './sotaiDataMigration.js';
import { page } from './sotaiLegacyPages.js';
import { contentOf, resetToLegacy, useLegacyWorld } from './sotaiLegacyWorld.js';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 240_000 });

useLegacyWorld();

describe('D11: an old client that still holds the pre-migration state of a page', () => {
  const ADDED = 'Added offline by Ines.\n';

  async function migratedSnapshot(): Promise<Uint8Array> {
    await resetToLegacy();
    await migrateStoredMarkers();

    return new Uint8Array(Buffer.from((await contentOf('q3plan01')).ydoc_hex as string, 'hex'));
  }

  const count = (text: string, needle: string): number => text.split(needle).length - 1;

  it('merges the whole state of the old client into the migrated snapshot without duplicating the text', async () => {
    const migrated = await migratedSnapshot();
    const server = new Y.Doc();
    Y.applyUpdate(server, migrated);
    Y.applyUpdate(server, page('q3').oldYdoc as Uint8Array);
    const text = server.getText('content').toString();
    expect(count(text, '# Q3 plan'), 'the heading appears more than once').toBe(1);
    expect(text).toBe(page('q3').expected);
  });

  it('merges an edit the old client made at the end of the page, once', async () => {
    const migrated = await migratedSnapshot();
    const client = new Y.Doc();
    Y.applyUpdate(client, page('q3').oldYdoc as Uint8Array);
    const known = Y.encodeStateVector(client);
    client.getText('content').insert(client.getText('content').length, ADDED);
    const edit = Y.encodeStateAsUpdate(client, known);

    const server = new Y.Doc();
    Y.applyUpdate(server, migrated);
    Y.applyUpdate(server, edit);
    const text = server.getText('content').toString();
    expect(count(text, '# Q3 plan')).toBe(1);
    expect(count(text, ADDED)).toBe(1);
    expect(text).toBe(page('q3').expected + ADDED);

    // The whole state of that client, merged after the edit, adds nothing either.
    Y.applyUpdate(server, Y.encodeStateAsUpdate(client));
    expect(server.getText('content').toString()).toBe(page('q3').expected + ADDED);
  });
});
