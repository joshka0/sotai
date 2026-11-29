import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { z } from 'zod';
import matter from 'gray-matter';
import * as h from './harness.ts';
import { DATA } from './stack.ts';

export const cases: { id: string; name: string; run: () => Promise<void> }[] = [];

export const test = (id: string, name: string, run: () => Promise<void>) => cases.push({ id, name, run });

for (const kind of h.kinds) {
  test('B1', `${kind}: own route, GET, row and mirror bytes`, async () => {
    const f = await h.fixture(kind);
    h.c.ok(await h.ownWrite(f.id, kind, h.stamp('own-write')), 'own-kind write');
    const returned = await h.read(f.id, kind);
    const r = await h.row(f.id);

    if (kind === 'doc') {
      assert.equal(returned, h.bodyPart(r.body), 'public document body equals the source body without frontmatter');
      const metadata = z.record(z.string(), z.unknown()).parse(matter(r.body).data);
      const page = await h.get(f.id);

      for (const field of ['id', 'order', 'status', 'icon', 'cover']) {
        if (metadata[field] !== undefined) assert.deepEqual(page[field], metadata[field], `public ${field} equals source metadata`);
      }

      const properties = h.c.ok(await h.c.http(`/api/pages/${f.id}/properties`, 'GET', undefined, { cookie: h.manager.cookie }), 'public document properties');
      const values = z.record(z.string(), z.unknown()).parse(properties.properties);

      for (const [key, value] of Object.entries(values)) assert.deepEqual(metadata[key], value, `public property ${key} equals source metadata`);
    } else assert.equal(returned, r.body, 'public source and content row must be byte-identical');
    await h.quietMirror(f.id);
  });
  const routes = kind === 'doc' ? ['GET', 'collab', 'PUT', 'MCP', 'property', 'relink'] : ['GET', 'own', 'property'];

  for (const route of routes) test('B2', `${kind}: poisoned mirror before ${route}`, async () => {
    const f = await h.fixture(kind);
    let target: Awaited<ReturnType<typeof h.fixture>> | undefined;

    if (route === 'relink') {
      target = await h.fixture('doc', f.spaceId);
      await h.replace(f.id, `${await h.read(f.id)}\n[target](${(await h.node(target.id)).path})\n`);
    }

    const before = await h.read(f.id, kind);
    const canonical = await h.maybeRow(f.id);
    const file = await h.mirror(f.id);
    const original = fs.readFileSync(file, 'utf8');
    const poison = h.stamp('MIRROR-POISON');
    fs.writeFileSync(file, kind === 'base' ? `${original}\n# ${poison}\n` : kind === 'board' ? original.replace('</svg>', `<!-- ${poison} --></svg>`) : `${original}\n${poison}\n`);

    if (route === 'GET') {
      const actual = await h.read(f.id, kind);
      h.note(`GET after out-of-band write contains poison=${actual.includes(poison)}; original sha256=${h.digest(before)}`);
      assert.equal(actual, before, 'GET must ignore the changed mirror');
      h.c.ok(await h.ownWrite(f.id, kind, h.stamp('post-read-commit')), 'commit that queues mirror repair');
    } else if (route === 'collab') {
      const live = await h.live(f.id); live.write(h.stamp('new-edit')); await delay(1800);
    } else if (route === 'PUT') await h.replace(f.id, `# Content\n\n${h.stamp('replace')}\n`);
    else if (route === 'MCP') await h.mcpReplace(f.id, `# Content\n\n${h.stamp('mcp')}\n`);
    else if (route === 'property') h.c.ok(await h.properties(f.id), 'property edit');
    else if (route === 'own') h.c.ok(await h.ownWrite(f.id, kind, h.stamp('own')), 'own write');
    else {
      assert.ok(target);
      h.c.ok(await h.c.http(`/api/pages/${target.id}/slug`, 'POST', { slug: h.stamp('renamed') }, { cookie: h.manager.cookie }), 'rename target');
    }

    const actual = await h.read(f.id, kind);
    assert.ok(!actual.includes(poison), `${route} derived content from the poisoned mirror`);

    if (canonical) assert.ok(!(await h.row(f.id)).body.includes(poison), 'committed row contains mirror poison');
    await h.quietMirror(f.id);
  });
  test('B4', `${kind}: body, snapshot and rev share a transaction`, async () => {
    const f = await h.fixture(kind);
    const before = await h.row(f.id);

    if (kind === 'doc' || kind === 'board' || kind === 'table') {
      const client = await h.live(f.id, kind); const token = h.stamp('atomic'); client.write(token);
      await h.committed(f.id, token, kind);
      const observed = await h.atomic(f.id, before.rev, true);
      assert.equal(h.snapshotText(h.snapshotOf(observed).snapshot, kind).split(token).length - 1, 1, 'the same content row observation includes the committed item once');
    } else {
      h.c.ok(await h.ownWrite(f.id, kind, h.stamp('atomic')), 'write');
      await h.atomic(f.id, before.rev, false);
    }
  });
}

test('B3', 'doc: property, status, icon and cover update only frontmatter', async () => {
  const f = await h.fixture();

  for (const field of ['property', 'status', 'icon', 'cover']) {
    const before = await h.row(f.id);
    const value = field === 'property' ? h.stamp('property') : field === 'status' ? 'published' : field === 'icon' ? 'star' : 'https://example.com/cover.png';

    if (field === 'property') h.c.ok(await h.properties(f.id, value), 'property');
    else if (field === 'status') h.c.ok(await h.c.http(`/api/pages/${f.id}/properties`, 'PUT', { properties: { status: value } }, { cookie: h.editor.cookie }), 'status');
    else h.c.ok(await h.c.http(`/api/pages/${f.id}`, 'PUT', { [field]: value }, { cookie: h.editor.cookie }), field);
    const after = await h.row(f.id);
    const metadata = z.record(z.string(), z.unknown()).parse(matter(after.body).data);
    assert.equal(metadata[field === 'property' ? 'gate' : field], value, `${field} must store the requested value`);
    assert.notEqual(after.body, before.body, `${field} must change frontmatter`);
    assert.equal(h.bodyPart(after.body), h.bodyPart(before.body), `${field} must preserve body`);
    assert.equal(after.rev, before.rev + 1, `${field} increments rev`);
  }
});

export async function replaceRace(route: 'PUT' | 'MCP' | 'restore', kind: h.Kind = 'doc', reopen = false) {
  const f = await h.fixture(kind);
  const replacement = `# Content\n\n${h.stamp('replacement')}\n`;
  let rev: number | undefined;

  if (route === 'restore') {
    await h.replace(f.id, replacement);
    rev = (await h.versions(f.id))[0]?.rev;
    assert.ok(rev !== undefined, 'restore precondition: an earlier version');
    await h.replace(f.id, '# Content\n\nLater body\n');
  }

  const client = await h.live(f.id, kind);
  const observer = await h.live(f.id, kind);
  const removed = h.stamp('before-replace');
  const kept = h.stamp('after-replace');
  client.write(removed);
  const sent = Date.now();
  await h.c.until(async () => observer.text().includes(removed), 500, 'server delivered the pre-replace edit');
  assert.ok(Date.now() - sent < 800, 'race must occur before the 800 ms flush');

  if (route === 'PUT') await h.replace(f.id, replacement);
  else if (route === 'MCP') await h.mcpReplace(f.id, replacement);
  else h.c.ok(await h.c.http(h.routes.restore(f.id, rev!), 'POST', {}, { cookie: h.manager.cookie }), 'restore version');
  await h.c.until(async () => client.text().includes('replacement') && !client.text().includes(removed), 3000, 'replacement reached the client');
  client.write(kept);
  await delay(1800);
  const publicBody = await h.read(f.id, kind);
  h.note(`After ${route}: removed token count=${publicBody.split(removed).length - 1}; post-commit token count=${publicBody.split(kept).length - 1}`);
  assert.ok(!publicBody.includes(removed), 'pre-replace text resurrected');
  assert.equal(publicBody.split(kept).length - 1, 1, 'post-replace text survives exactly once');

  if (kind === 'doc') assert.equal(h.bodyPart(publicBody).trim(), `${replacement}\n\n${kept}\n`.trim(), 'public body equals the replacement plus the post-commit edit');

  if (reopen) {
    client.socket.socket.close(); observer.socket.socket.close();
    await Promise.all([client.socket.closed, observer.socket.closed]);
    // y-websocket unloads a room after its last socket closes. A server restart
    // also ensures that no process-local room can satisfy this check.
    await h.stack.stop(); await h.stack.start();
    const again = await h.live(f.id, kind);
    assert.ok(!again.text().includes(removed), 'reopened snapshot resurrected removed text');
    assert.equal(again.text().split(kept).length - 1, 1, 'reopened snapshot duplicates text');
  }

  const r = await h.row(f.id);
  assert.ok(!r.body.includes(removed)); assert.equal(r.body.split(kept).length - 1, 1);

  if (kind === 'doc') assert.equal(h.bodyPart(r.body).trim(), `${replacement}\n\n${kept}\n`.trim(), 'PUT body plus only the post-commit edit');
}

test('W2', 'doc: PUT replaces a pending room edit', () => replaceRace('PUT'));

test('W3', 'doc: MCP replaces a pending room edit', () => replaceRace('MCP'));

test('W4', 'doc: version restore replaces a pending room edit', () => replaceRace('restore'));

for (const kind of ['form', 'base'] as const) test('W6', `${kind}: concurrent REST commits are whole and increment rev twice`, async () => {
  const f = await h.fixture(kind); const before = await h.maybeRow(f.id); const body = await h.read(f.id, kind);
  const bodies = [h.stamp('left'), h.stamp('right')].map(token => `${body}\n${kind === 'base' ? `# ${token}` : `<!-- ${token} -->`}\n`);
  const source = kind === 'base' ? h.c.ok(await h.c.http(`/api/pages/${f.id}/base/source`, 'GET', undefined, { cookie: h.editor.cookie }), 'base source') : undefined;

  const results = await Promise.all(bodies.map(markdown => kind === 'base'
    ? h.c.http(`/api/pages/${f.id}/base`, 'PUT', { etag: source?.etag, source: markdown }, { cookie: h.editor.cookie })
    : h.put(f.id, markdown)));

  h.note(`Concurrent ${kind} statuses=${results.map(r => r.status).join(',')}`);

  if (kind === 'base') {
    assert.ok(results.filter(r => r.status === 409).length <= 1, 'at most the second concurrent base writer conflicts');

    for (let index = 0; index < results.length; index++) if (results[index].status === 409) {
      const fresh = h.c.ok(await h.c.http(`/api/pages/${f.id}/base/source`, 'GET', undefined, { cookie: h.editor.cookie }), 'new etag after conflict');
      results[index] = await h.c.http(`/api/pages/${f.id}/base`, 'PUT', { etag: fresh.etag, source: bodies[index] }, { cookie: h.editor.cookie });
      h.note(`Base writer ${index} retried once: HTTP ${results[index].status}`);
    }
  }

  for (const result of results) h.c.ok(result, 'concurrent write');
  const after = await h.row(f.id); assert.ok(before);
  assert.equal(after.rev, before.rev + 2);
  const committed = (await h.versions(f.id)).filter(v => v.rev > before.rev);
  assert.equal(committed.length, 2);
  assert.ok(bodies.includes(after.body), 'final body must equal one submitted whole body, byte for byte');
});

test('D1', 'doc: typing after delete cannot resurrect a page', async () => {
  const f = await h.fixture(); const client = await h.live(f.id); const file = await h.mirror(f.id);
  await h.deleted(f.id); const before = await h.maybeRow(f.id);

  for (let i = 0; i < 25; i++) { client.write(h.stamp('after-delete')); await delay(200); }

  assert.equal((await h.c.http(`/api/pages/${f.id}`, 'GET', undefined, { cookie: h.manager.cookie })).status, 404);
  const tree = h.c.ok(await h.c.http(`/api/spaces/${f.spaceId}/tree`, 'GET', undefined, { cookie: h.manager.cookie }), 'tree');
  assert.ok(!JSON.stringify(tree).includes(f.id), 'deleted page appears in tree');

  if (h.protocol.mirror) assert.ok(!fs.existsSync(file), 'live path remains after delete');
  const after = await h.row(f.id); assert.ok(before); assert.equal(after.body, before.body, 'post-delete body changed');
  assert.equal(after[h.schema.trash], true, 'delete must set the locked content trash flag');
});

for (const kind of h.kinds) test('D2', `${kind}: deleted page rejects PUT, MCP and property writes`, async () => {
  const f = await h.fixture(kind); await h.deleted(f.id); const before = await h.maybeRow(f.id);
  assert.equal((await h.put(f.id, '# Forbidden')).status, 404);
  const mcp = await h.update(f.id, '# Forbidden');
  assert.equal(mcp.isError, true); assert.match(JSON.stringify(mcp.content), /not found|404/i, 'MCP must refuse as not found');
  assert.equal((await h.properties(f.id)).status, 404);
  const after = await h.row(f.id); assert.ok(before); assert.equal(after.body, before.body); assert.equal(after.rev, before.rev);
});

test('D3', 'doc: restore ignores poisoned trash file and keeps last flush', async () => {
  const f = await h.fixture(); const token = h.stamp('last-flush'); const client = await h.live(f.id);
  client.write(token); await delay(1800);
  const before = await h.read(f.id); assert.ok(before.includes(token), 'last flush visible before deletion');
  const canonical = await h.row(f.id);
  assert.ok(canonical.body.includes(token), 'precondition: last flush reached the content row');
  const trashId = await h.deleted(f.id);
  const poison = h.stamp('TRASH-POISON');

  if (h.protocol.mirror) {
    const result = await h.sql(`SELECT trash_path FROM ${h.schema.trashItems} WHERE id=$1`, [trashId]);
    const relative = z.object({ trash_path: z.string() }).parse(result.rows[0]).trash_path;
    const file = path.join(DATA, '.trash', relative);
    assert.ok(fs.statSync(file).isFile(), 'trash target must be a file');
    fs.writeFileSync(file, `# Poison\n\n${poison}\n`);
  }

  const { id, after } = await h.restoredContent(f.id, trashId);
  assert.deepEqual(after[h.schema.snapshot], canonical[h.schema.snapshot], 'restore moves the committed Yjs snapshot');
  const actual = await h.read(id);
  h.note(`Restored GET: last flush=${actual.includes(token)}, trash poison=${actual.includes(poison)}`);
  assert.ok(actual.includes(token), 'restore lost the last flushed text and read the trash file');
  assert.ok(!actual.includes(poison), 'restore used mirror output as input');
  assert.ok(canonical); assert.equal((await h.row(id)).body, canonical.body);
});

test('D4', 'doc: a deleted page gets no timer version', async () => {
  const f = await h.fixture(); const client = await h.live(f.id); client.write(h.stamp('timer-delete')); await delay(1800);
  await h.deleted(f.id); const initial = await h.versions(f.id);
  await delay(100_000); assert.deepEqual(await h.versions(f.id), initial, 'timer wrote a version for a deleted page');
});
