// FAILURES.md items 29, 30, 32, 34, 35: pages of every kind, snapshot-only writers, rooms, comment anchors.

import assert from 'node:assert/strict';
import { type World, token, until } from './client.ts';
import { type Case } from './evidence.ts';
import { docBody } from './fixtures.ts';
import { connect } from './collab.ts';
import { KINDS, makeKind, kindConverges, kindMismatches, type Kind } from './kinds.ts';
import * as Y from 'yjs';
import { isDeepStrictEqual } from 'node:util';

const updatedAtOf = async (w: World, id: string) => new Date(String((await w.doc(id)).body.updatedAt)).getTime();

/** order, icon and properties as the public API shows them. */
async function authoritative(w: World, page: { id: string; space: string }) {
  const node = (await w.tree(page.space)).find((n) => n.id === page.id);
  const props = w.ok(await w.http(`/api/pages/${page.id}/properties`, 'GET', undefined, w.auth()), 'read properties');
  const { id: _sotaiId, ...properties } = props.properties as Record<string, unknown>; // a page's own id is not a property to carry over

  return { order: node?.order, icon: node?.icon, properties };
}

/** Polls until the authoritative fields equal `wanted` (a copy or restore indexes after its commit). */
async function authoritativeConverges(w: World, page: { id: string; space: string }, wanted: Awaited<ReturnType<typeof authoritative>>, label: string, fields: Array<'order' | 'icon' | 'properties'> = ['order', 'icon', 'properties']) {
  const pick = (a: Awaited<ReturnType<typeof authoritative>>) => Object.fromEntries(fields.map((f) => [f, a[f]]));
  const deadline = Date.now() + 90_000;
  let last = await authoritative(w, page);

  while (Date.now() < deadline && !isDeepStrictEqual(pick(last), pick(wanted))) { await new Promise((r) => setTimeout(r, 250)); last = await authoritative(w, page); }

  assert.deepEqual(pick(last), pick(wanted), label);
}

export function kindCases(w: World): Case[] {
  return [
    { id: 'P29', name: 'P29_property_save_of_a_pdf_an_office_page_and_a_board_moves_updatedAt', run: async () => {
      const space = await w.space('Kinds');

      for (const kind of ['pdf', 'office', 'board'] as const) {
        const page = await makeKind(w, space, kind, 'Properties');
        await kindConverges(w, page, { found: [page.t] }, 90_000, `${kind} before`);
        const before = await updatedAtOf(w, page.id);
        w.ok(await w.setProps(page.id, { owner: `owner-${token('o')}`, round: 1 }), `${kind}: property save`);
        const after = await updatedAtOf(w, page.id);
        w.note(kind, { before, after });
        assert.ok(after > before, `${kind}: the property save moved updatedAt (${before} -> ${after})`);
        await kindConverges(w, page, { found: [page.t], clean: true }, 90_000, `${kind} after`);
      }
    } },
    { id: 'P30', name: 'P30_opening_a_page_in_the_editor_leaves_updatedAt_unchanged', run: async () => {
      const space = await w.space('Snapshots');
      const page = await w.create(space, 'Legacy page', docBody(token()));
      await w.converges(page.id);
      // A page that predates room snapshots has no stored Yjs state: opening it initializes one.
      await w.sql('UPDATE page_content SET ydoc = NULL WHERE page_id = $1', [page.id]);
      const before = { content: (await w.content(page.id)).updated_at.getTime(), api: await updatedAtOf(w, page.id), rev: (await w.content(page.id)).rev };
      const live = await connect(w, page.id);
      await until(async () => (await w.sql<{ has: boolean }>('SELECT ydoc IS NOT NULL AS has FROM page_content WHERE page_id = $1', [page.id]))[0].has, 20_000, 'opening the room stores its snapshot');
      live.close();
      const second = await connect(w, page.id);
      second.close();
      const after = { content: (await w.content(page.id)).updated_at.getTime(), api: await updatedAtOf(w, page.id), rev: (await w.content(page.id)).rev };
      w.note('timestamps', { before, after });
      assert.equal(after.rev, before.rev, 'no content commit happened');
      assert.equal(after.content, before.content, 'page_content.updated_at is unchanged');
      assert.equal(after.api, before.api, 'updatedAt is unchanged');
    } },
    ...KINDS.map((kind): Case => ({ id: 'P32', name: `P32_copy_and_trash_restore_of_a_${kind}_page_keep_its_index_order_icon_and_properties`, run: async () => {
      const space = await w.space('Copies');
      const page = await makeKind(w, space, kind, 'Original');
      // index-only order and icon, and the properties (front matter or sidecar)
      const put = w.ok(await w.http(`/api/pages/${page.id}`, 'PUT', { order: 7, icon: '🧪' }, w.auth()), 'set order and icon');
      w.ok(await w.setProps(page.id, { owner: 'gate-owner' }), 'set properties');
      w.note('setter answer', { order: put.order, icon: put.icon });
      await kindConverges(w, page, { found: [page.t] }, 90_000, 'original');
      // What the original shows after its setters is what a copy (icon, properties) and a restore (all) must keep.
      // Base, PDF and Office pages keep order and icon in the index only: their setters' values must be there.
      const indexOnly = kind === 'base' || kind === 'pdf' || kind === 'office';

      if (indexOnly) await authoritativeConverges(w, page, { order: 7, icon: '🧪', properties: { owner: 'gate-owner' } }, 'the setters\' order, icon and properties are in the index');
      const wanted = await authoritative(w, page);
      assert.equal(wanted.properties.owner, 'gate-owner', 'the property is set');
      // copy: a copy takes its place in the tree (its order is its own), but icon and properties come with it
      const copied = w.ok(await w.setup(`/api/pages/${page.id}/copy`, 'POST', { toSpace: space.slug, toParentPath: 'Copies', includeChildren: false }), 'copy');
      const copy = { id: String(copied.id), kind: kind as Kind, space: space.slug };
      await kindConverges(w, copy, { found: [page.t] }, 90_000, 'copy');
      await authoritativeConverges(w, copy, wanted, 'the copy keeps icon and properties', ['icon', 'properties']);
      // trash and restore: the same page comes back with all of them
      await w.trash(page.id);
      const back = { ...page, id: await w.restoreFromTrash(page.id) }; // a restore takes a fresh page id
      await kindConverges(w, back, { found: [page.t] }, 90_000, 'restored');
      await authoritativeConverges(w, back, wanted, 'the restored page keeps order, icon and properties');
    } })),
    { id: 'P34', name: 'P34_edits_of_a_table_and_a_board_through_their_rooms_reach_the_index', run: async () => {
      const space = await w.space('Rooms');
      // table: the H1 and the prose in the room's head text
      const table = await makeKind(w, space, 'table', 'Room table');
      await kindConverges(w, table, { found: [table.t] }, 90_000, 'table before');
      const live = await connect(w, table.id);
      const head = live.doc.getText('head');
      const newTitle = `Renamed table ${token('r')}`;
      const intro = `zq${token('i')}`;
      const h1 = /^# .*/m.exec(head.toString());
      assert.ok(h1, 'the room head holds the H1');
      live.doc.transact(() => { head.delete(h1.index + 2, h1[0].length - 2); head.insert(h1.index + 2, newTitle); head.insert(head.length, `\nIntro ${intro}\n`); });
      await until(async () => (await w.content(table.id)).body.includes(intro), 30_000, 'the room edit is persisted');
      await until(async () => (await kindMismatches(w, table, { found: [intro] })).length === 0, 90_000, 'table title and search text follow the room edit').catch(async (e) => assert.fail(`${e.message}: ${(await kindMismatches(w, table, { found: [intro] })).join('; ')}`));
      live.close();
      // board: an element added in the room
      const board = await makeKind(w, space, 'board', 'Room board');
      const boardLive = await connect(w, board.id);
      const element = { id: 'gate1', type: 'text', x: 10, y: 10, width: 140, height: 25, angle: 0, strokeColor: '#000', backgroundColor: 'transparent', fillStyle: 'solid', strokeWidth: 1, strokeStyle: 'solid', roughness: 0, opacity: 100, groupIds: [], frameId: null, roundness: null, seed: 1, version: 1, versionNonce: 1, isDeleted: false, boundElements: null, updated: 1, link: null, locked: false, text: 'Roadmap sketch', fontSize: 20, fontFamily: 1, textAlign: 'left', verticalAlign: 'top', baseline: 18, containerId: null, originalText: 'Roadmap sketch', lineHeight: 1.25, index: 'a0' };
      const rev = (await w.content(board.id)).rev;
      (boardLive.doc.getMap('elements') as Y.Map<unknown>).set('gate1', element);
      await until(async () => (await w.content(board.id)).rev > rev, 30_000, 'the board room edit is persisted');
      boardLive.close();
      await until(async () => (await kindMismatches(w, board, { found: [board.t], clean: true })).length === 0, 90_000, 'board title and stamp follow the room edit').catch(async (e) => assert.fail(`${e.message}: ${(await kindMismatches(w, board, { found: [board.t], clean: true })).join('; ')}`));
    } },
    { id: 'P35', name: 'P35_comment_anchors_stay_attached_after_the_automatic_slug_rename_of_an_h1_edit', run: async () => {
      const space = await w.space('Anchors');
      const phrase = 'Finance needs the revised travel numbers';
      const page = await w.create(space, 'Budget review', `# Budget review\n\nQ3 summary.\n\n${phrase} before Friday.\n`);
      const live = await connect(w, page.id);
      const at = live.text.indexOf(phrase);
      assert.ok(at >= 0, 'the room holds the phrase');

      const anchor = {
        start: Y.relativePositionToJSON(Y.createRelativePositionFromTypeIndex(live.ytext, at)),
        end: Y.relativePositionToJSON(Y.createRelativePositionFromTypeIndex(live.ytext, at + phrase.length)),
      };

      const thread = w.ok(await w.http(`/api/pages/${page.id}/comment-threads`, 'POST', { anchor, quote: phrase, body: 'Is Thursday realistic?' }, w.auth()), 'create thread').thread;
      // Edit the H1 in the room: the server follows with an automatic slug rename of the page.
      const pathBefore = String((await w.doc(page.id)).body.path);
      const h1 = /^# .*/m.exec(live.text)!;
      live.doc.transact(() => { live.ytext.delete(h1.index + 2, h1[0].length - 2); live.ytext.insert(h1.index + 2, `Budget review ${token('n')}`); });
      await until(async () => String((await w.doc(page.id)).body.path) !== pathBefore, 60_000, 'the automatic slug rename moves the page');
      live.close();
      const fresh = await connect(w, page.id);
      const listed = w.ok(await w.http(`/api/pages/${page.id}/comment-threads`, 'GET', undefined, w.auth()), 'list threads').threads.find((t: any) => t.id === thread.id);
      assert.ok(listed, 'the thread is still listed');
      const start = Y.createAbsolutePositionFromRelativePosition(Y.createRelativePositionFromJSON(listed.anchor.start), fresh.doc);
      const end = Y.createAbsolutePositionFromRelativePosition(Y.createRelativePositionFromJSON(listed.anchor.end), fresh.doc);
      assert.ok(start && end, 'the stored anchor resolves in a fresh room');
      assert.equal(fresh.text.slice(start.index, end.index), phrase, 'the anchor still points at the quoted text');
      fresh.close();
    } },
  ];
}
