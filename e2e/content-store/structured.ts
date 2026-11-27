import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { deflateSync, inflateSync } from 'node:zlib';
import { setTimeout as delay } from 'node:timers/promises';
import { z } from 'zod';
import * as h from './harness.ts';
import { DATA } from './stack.ts';
import { test, replaceRace } from './cases.ts';

function boardSource(token: string) {
  const element = { id: token, type: 'text', x: 0, y: 0, width: 200, height: 25, angle: 0,
    strokeColor: '#1e1e1e', backgroundColor: 'transparent', fillStyle: 'solid', strokeWidth: 1,
    strokeStyle: 'solid', roughness: 0, opacity: 100, groupIds: [], frameId: null, index: 'a0',
    roundness: null, seed: 1, version: 1, versionNonce: 1, isDeleted: false, boundElements: null,
    updated: Date.now(), link: null, locked: false, fontSize: 20, fontFamily: 1,
    text: token, originalText: token, textAlign: 'left', verticalAlign: 'top', containerId: null,
    autoResize: true, lineHeight: 1.25 };

  const scene = { type: 'excalidraw', version: 2, source: 'gate', elements: [element], appState: { viewBackgroundColor: '#ffffff' }, files: {} };
  const encoded = deflateSync(Buffer.from(JSON.stringify(scene))).toString('latin1');
  const payload = Buffer.from(JSON.stringify({ version: '1', encoding: 'bstring', compressed: true, encoded }), 'latin1').toString('base64');

  return `<svg xmlns="http://www.w3.org/2000/svg"><metadata><!-- payload-start -->${payload}<!-- payload-end --></metadata></svg>`;
}

function itemText(source: string, kind: h.Kind) {
  if (kind !== 'board') return h.bodyPart(source);
  const match = /<!-- payload-start -->([\s\S]+?)<!-- payload-end -->/.exec(source); assert.ok(match, 'public board has a scene payload');
  const wrapper = z.object({ encoded: z.string(), compressed: z.literal(true), encoding: z.literal('bstring') }).parse(JSON.parse(Buffer.from(match[1], 'base64').toString('latin1')));
  const scene = z.object({ elements: z.array(z.object({ text: z.string().optional(), isDeleted: z.boolean().optional() })) }).parse(JSON.parse(inflateSync(Buffer.from(wrapper.encoded, 'latin1')).toString('utf8')));

  return scene.elements.filter(e => !e.isDeleted).map(e => e.text ?? '').join('\n');
}

async function boardWrite(id: string, token: string) {
  h.c.ok(await h.c.http(`/api/pages/${id}`, 'PUT', { svg: boardSource(token) }, { cookie: h.editor.cookie }), 'structured board write');
  h.note('Structured board PUT accepted');
}

for (const kind of ['doc', 'table', 'board'] as const) {
  test('W1', `${kind}: two collab writers with structured or MCP and property writes for 20 s`, async () => {
    const f = await h.fixture(kind);
    let rowId = '';

    if (kind === 'table') {
      const inserted = await h.tool('sotai_table_insert', { id: f.id, rows: [{ gate_text: 'initial' }] });
      rowId = z.array(z.object({ id: z.string() })).min(1).parse(inserted.rows)[0].id;
    }

    const clients = [await h.live(f.id, kind), await h.live(f.id, kind)];
    const retained = new Set<string>(); const end = Date.now() + 20_000;
    let nextWrite = Date.now(); let i = 0;

    while (Date.now() < end) {
      if (Date.now() >= nextWrite) {
        const token = h.stamp('replace');

        if (kind === 'doc') await h.mcpReplace(f.id, `# Content\n\n${token}\n`);
        else if (kind === 'table') await h.tool('sotai_table_update', { id: f.id, rowId, values: { gate_text: token } });
        else await boardWrite(f.id, token);

        if (kind !== 'table') {
          for (const client of clients) await h.c.until(async () => client.text().includes(token), 2000, 'client saw structured replacement');
          retained.clear();
        }

        h.c.ok(await h.properties(f.id), 'concurrent property edit');
        nextWrite = Date.now() + 2000;
      }

      for (const client of clients) { const token = `writer-${i++}-${h.stamp('live')}`; retained.add(token); client.write(token); }

      await delay(180);
    }

    await delay(1800);
    h.note(`Completed the 20-second ${kind} writer schedule; ${retained.size} retained tokens await canonical checks`);
    const r = await h.row(f.id);
    const stored = h.snapshotText((await h.snapshot(f.id)).snapshot, kind);
    const serialized = itemText(r.body, kind); const publicText = itemText(await h.read(f.id, kind), kind);

    for (const token of retained) for (const text of [stored, serialized, publicText]) assert.equal(text.split(token).length - 1, 1, 'live item after last observed replacement occurs once');
    h.note(`${retained.size} retained writer tokens checked in snapshot, source and public read; table cell writes do not replace tail prose`);
  });
  test('W5', `${kind}: replace, close, unload and reopen`, async () => {
    if (kind === 'doc') {
      for (const route of ['PUT', 'MCP', 'restore'] as const) await replaceRace(route, kind, true);

      return;
    }

    const f = await h.fixture(kind); const earlier = h.stamp('earlier'); const later = h.stamp('later');
    const seed = await h.live(f.id, kind); seed.write(earlier); await h.committed(f.id, earlier, kind);
    h.c.ok(await h.c.http(`/api/pages/${f.id}`, 'PUT', { icon: 'star' }, { cookie: h.editor.cookie }), 'explicit version of earlier structured content');
    const versions = await h.versions(f.id);

    if (!versions.length) throw new h.Prerequisite('no earlier version exists for structured restore');
    const version = versions.find(v => itemText(v.body, kind).includes(earlier));
    assert.ok(version, 'restore precondition: version contains the earlier structured item');
    seed.write(later); await h.committed(f.id, later, kind);
    seed.socket.socket.close(); await seed.socket.closed;
    const client = await h.live(f.id, kind); const observer = await h.live(f.id, kind);
    const removed = h.stamp('before-restore'); const kept = h.stamp('after-restore'); const sent = Date.now();
    client.write(removed);
    await h.c.until(async () => observer.text().includes(removed), 500, 'pending structured edit reached the server');
    assert.ok(Date.now() - sent < 800, 'restore races the pending flush');
    h.c.ok(await h.c.http(h.routes.restore(f.id, version.rev), 'POST', {}, { cookie: h.manager.cookie }), 'restore structured version');
    await h.c.until(async () => client.text().includes(earlier) && !client.text().includes(later) && !client.text().includes(removed), 3000, 'restore reached the structured client');
    client.write(kept); await h.committed(f.id, kept, kind);
    client.socket.socket.close(); observer.socket.socket.close(); await Promise.all([client.socket.closed, observer.socket.closed]);
    await h.stack.stop(); await h.stack.start();
    const reopened = await h.live(f.id, kind);

    for (const text of [reopened.text(), h.snapshotText((await h.snapshot(f.id)).snapshot, kind), itemText((await h.row(f.id)).body, kind), itemText(await h.read(f.id, kind), kind)]) {
      assert.ok(!text.includes(removed) && !text.includes(later), 'reopen revived a removed structured item');
      assert.equal(text.split(earlier).length - 1, 1); assert.equal(text.split(kept).length - 1, 1);
    }

    h.note('Structured restore, pending edit, close, process restart and reopen retain each live item once');
  });
}

test('B2', 'canvas: poisoned mirror before relink', async () => {
  assert.ok(h.legacy, 'legacy import must seed a read-only canvas fixture');
  const f = h.legacy.relink;
  const found = await h.sql(`SELECT id FROM ${h.schema.nodes} WHERE space=$1 AND path=$2 AND NOT deleted`, [f.space, f.canvasPath]);
  assert.equal(found.rows.length, 1, 'imported relink canvas has a node');
  const id = z.object({ id: z.string() }).parse(found.rows[0]).id;
  const before = await h.row(id); const file = path.join(DATA, 'repos', f.space, f.canvasPath);
  const poison = h.stamp('CANVAS-POISON');
  const document = z.object({ nodes: z.array(z.record(z.string(), z.unknown())), edges: z.array(z.unknown()) }).passthrough().parse(JSON.parse(before.body));
  document.nodes.push({ id: 'poison', type: 'text', text: poison, x: 0, y: 0, width: 200, height: 100 });
  fs.writeFileSync(file, JSON.stringify(document));
  const initial = h.c.ok(await h.c.http(`/api/pages/${id}/canvas`, 'GET', undefined, { cookie: h.manager.cookie }), 'canvas GET after poison');
  assert.deepEqual(initial.document, JSON.parse(before.body), 'canvas GET reads the canonical document');
  h.c.ok(await h.c.http(`/api/pages/${f.targetId}/slug`, 'POST', { slug: h.stamp('renamed-canvas-target') }, { cookie: h.manager.cookie }), 'rename canvas target');
  const after = await h.row(id); const target = await h.node(f.targetId);
  assert.ok(!after.body.includes(poison), 'canvas relink read the poisoned file');
  const original = z.object({ nodes: z.array(z.record(z.string(), z.unknown())), edges: z.array(z.unknown()) }).passthrough().parse(JSON.parse(before.body));
  const expected = { ...original, nodes: original.nodes.map((node, index) => index === 0 ? { ...node, file: target.path } : node) };
  assert.deepEqual(JSON.parse(after.body), expected, 'canvas relink changes only the referenced path');
  assert.notEqual(target.path, f.targetPath); assert.equal(after.rev, before.rev + 1);
  const actual = h.c.ok(await h.c.http(`/api/pages/${id}/canvas`, 'GET', undefined, { cookie: h.manager.cookie }), 'canvas public read after relink');
  assert.deepEqual(actual.document, expected);
  await h.quietMirror(id);
});
