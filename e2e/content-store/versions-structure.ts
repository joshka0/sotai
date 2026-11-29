import assert from 'node:assert/strict';
import fs from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { z } from 'zod';
import * as h from './harness.ts';
import { test } from './cases.ts';

for (const kind of h.kinds)
  test('V1', `${kind}: explicit writes commit exactly one version`, async () => {
    const f = await h.fixture(kind);

    const actions: [string, () => Promise<unknown>][] = [
      [
        'REST',
        async () =>
          h.c.ok(
            kind === 'table'
              ? await h.c.http(`/api/pages/${f.id}`, 'PUT', { icon: 'star' }, { cookie: h.editor.cookie })
              : await h.ownWrite(f.id, kind, h.stamp('version')),
            'REST',
          ),
      ],
      ...(kind === 'doc' ? [['MCP', async () => h.mcpReplace(f.id, '# Content\n\nMCP version\n')] satisfies [string, () => Promise<unknown>]] : []),
      [
        'rename',
        async () => h.c.ok(await h.c.http(`/api/pages/${f.id}/slug`, 'POST', { slug: h.stamp('version-rename') }, { cookie: h.manager.cookie }), 'rename'),
      ],
      [
        'move',
        async () => {
          const folder = await h.c.folder(h.manager.cookie, f.spaceId, h.stamp('destination'));
          h.c.ok(await h.c.http(`/api/pages/${f.id}/move`, 'POST', { toParentPath: (await h.node(folder)).path }, { cookie: h.manager.cookie }), 'move');
        },
      ],
      [
        'restore version',
        async () => {
          const old = (await h.versions(f.id)).at(-1);
          assert.ok(old);
          h.c.ok(await h.c.http(h.routes.restore(f.id, old.rev), 'POST', {}, { cookie: h.manager.cookie }), 'restore version');
        },
      ],
    ];

    for (const [name, action] of actions) {
      const before = await h.row(f.id);
      const count = (await h.versions(f.id)).length;
      await action();
      await h.atomic(f.id, before.rev, false, true);
      assert.equal((await h.versions(f.id)).length, count + 1, `${name} adds exactly one version`);
      h.note(`${name} version committed with content`);
    }

    const trash = await h.deleted(f.id);
    const before = await h.row(f.id);
    const count = (await h.versions(f.id)).length;
    const restored = await h.restoredContent(f.id, trash);
    await h.atomic(restored.id, before.rev, false, true);
    assert.equal(
      (await h.versions(f.id)).length + (await h.versions(restored.id)).length,
      count + 1,
      'trash restore adds one version across the old and fresh identities',
    );
  });

async function timerStart() {
  const f = await h.fixture();
  const before = await h.row(f.id);
  const client = await h.live(f.id);
  client.write(h.stamp('timer'));
  await h.c.until(async () => (await h.row(f.id)).rev > before.rev, 5000, 'flush commit');

  return { ...f, client, committedAt: Date.now(), committed: await h.row(f.id) };
}

test('V2', 'doc: timer version appears 88 to 100 seconds after the last flush', async () => {
  const f = await timerStart();

  while (Date.now() - f.committedAt < 100_000) {
    const v = (await h.versions(f.id)).find((v) => v.rev === f.committed.rev);
    const elapsed = Date.now() - f.committedAt;

    if (v) {
      h.note(`Timer first observed ${elapsed} ms after flush observation, poll interval 200 ms`);
      assert.ok(elapsed >= 88_000 && elapsed <= 100_000, 'version outside frozen 88-100 s window');
      assert.equal(v.body, f.committed.body);

      return;
    }

    await delay(200);
  }

  assert.fail('no timer version within 100 s');
});

test('V3', 'doc: one burst each minute for four minutes resets the deadline', async () => {
  const f = await timerStart();
  let lastCommit = f.committedAt;
  let rev = f.committed.rev;
  const end = f.committedAt + 240_000;
  let nextBurst = f.committedAt + 60_000;

  while (Date.now() < end) {
    const pending = (await h.versions(f.id)).filter((v) => v.rev >= f.committed.rev);
    assert.equal(pending.length, 0, `timer version before 88 s since last flush (${Date.now() - lastCommit} ms)`);

    if (Date.now() >= nextBurst) {
      f.client.write(h.stamp('burst'));
      await h.c.until(async () => (await h.row(f.id)).rev > rev, 5000, 'burst flush');
      lastCommit = Date.now();
      rev = (await h.row(f.id)).rev;
      nextBurst += 60_000;
    }

    await delay(300);
  }

  // Include the burst at the four-minute boundary, then check its quiet period.
  f.client.write(h.stamp('final-burst'));
  await h.c.until(async () => (await h.row(f.id)).rev > rev, 5000, 'final burst flush');
  lastCommit = Date.now();
  rev = (await h.row(f.id)).rev;

  while (Date.now() - lastCommit < 88_000) {
    assert.equal((await h.versions(f.id)).filter((v) => v.rev >= f.committed.rev).length, 0, 'deadline was not restarted');
    await delay(300);
  }

  await h.c.until(async () => (await h.versions(f.id)).some((v) => v.rev === rev), 12_000, 'final timer version');
  h.note('Four-minute burst schedule and final 88-100 s quiet period observed');
});

test('V4', 'versions have unique (page_id, rev)', async () => {
  const f = await timerStart();
  await h.replace(f.id, '# Content\n\nExplicit version races the timer\n');
  await delay(100_000);
  const duplicate = await h.sql(`SELECT page_id,rev,count(*) FROM ${h.schema.versions} GROUP BY page_id,rev HAVING count(*)>1`);
  assert.equal(duplicate.rows.length, 0, 'duplicate versions');
  assert.ok((await h.versions(f.id)).length > 0, 'nonempty control');
});

test('V5', 'history lists row versions newest first and returns their bodies', async () => {
  const f = await h.fixture();
  await h.replace(f.id, '# Content\n\nFirst\n');
  await h.replace(f.id, '# Content\n\nSecond\n');
  const expected = await h.versions(f.id);

  if (expected.length < 2) throw new h.Prerequisite('two explicit versions are required for the history ordering control');
  const response = h.c.ok(await h.c.http(h.routes.history(f.id), 'GET', undefined, { cookie: h.manager.cookie }), 'history');
  const parsed = z.array(z.object({ rev: z.number().int(), createdAt: z.iso.datetime() }).passthrough()).safeParse(response.history);
  assert.ok(parsed.success, 'history has numeric rev and createdAt entries');
  const history = parsed.data;
  assert.deepEqual(
    history.map((v) => v.rev),
    expected.map((v) => v.rev),
  );
  assert.deepEqual(
    history.map((v) => new Date(v.createdAt).toISOString()),
    expected.map((v) => z.coerce.date().parse(v.created_at).toISOString()),
  );

  for (const item of history) assert.ok(!('sha' in item) && !('commit' in item), 'history exposes a Git commit');

  for (const v of expected) {
    const r = h.c.ok(await h.c.http(h.routes.version(f.id, v.rev), 'GET', undefined, { cookie: h.manager.cookie }), 'read version');
    assert.equal(r.body, v.body, 'version returns exact whole body');
  }
});

test('V6', 'history uses current page read and edit permissions', async () => {
  const f = await h.fixture();
  await h.replace(f.id, '# Content\n\nBefore restriction\n');
  const listed = h.c.ok(await h.c.http(h.routes.history(f.id), 'GET', undefined, { cookie: h.manager.cookie }), 'history control');
  const parsed = z.array(z.object({ rev: z.number().int(), createdAt: z.iso.datetime() })).safeParse(listed.history);
  assert.ok(parsed.success, 'authorized history control has revision entries');
  const version = parsed.data[0]?.rev;

  if (version === undefined) throw new h.Prerequisite('no version exists for authorized history control');
  await h.c.restrict(h.manager.cookie, f.id);

  for (const actor of [h.editor, h.viewer, h.outsider]) {
    for (const [route, method] of [
      [h.routes.history(f.id), 'GET'],
      [h.routes.version(f.id, version), 'GET'],
      [h.routes.restore(f.id, version), 'POST'],
    ]) {
      assert.equal(
        (await h.c.http(route, method, method === 'POST' ? {} : undefined, { cookie: actor.cookie })).status,
        404,
        'unreadable history must return 404',
      );
    }
  }

  await h.c.grant(h.manager.cookie, f.id, `user/${h.viewer.id}`, 'viewer');
  h.c.ok(await h.c.http(h.routes.version(f.id, version), 'GET', undefined, { cookie: h.viewer.cookie }), 'viewer reads version');
  const before = await h.row(f.id);
  const restore = await h.c.http(h.routes.restore(f.id, version), 'POST', {}, { cookie: h.viewer.cookie });
  assert.ok(restore.status >= 400 && restore.status < 500, 'viewer cannot restore');
  assert.deepEqual(await h.row(f.id), before, 'denied restore changed row');
});

async function tree() {
  const root = await h.fixture();
  const ids = [root.id];
  const parents: string[] = [root.id];

  for (let depth = 1; depth <= 3; depth++) {
    const count = depth === 3 ? 4 : 3;
    const added: string[] = [];

    for (let i = 0; i < count; i++) {
      const f = await h.fixture('doc', parents[i % parents.length]);
      added.push(f.id);
      ids.push(f.id);
    }

    parents.splice(0, parents.length, ...added);
  }

  return { ...root, ids };
}

async function moveAndRename(withTyping: boolean) {
  const f = await tree();

  const before = await Promise.all(
    f.ids.map(async (id) => ({ id, row: await h.maybeRow(id), node: await h.node(id), file: await h.mirror(id), body: await h.read(id) })),
  );

  const destination = await h.c.folder(h.manager.cookie, f.spaceId, h.stamp('destination'));
  const descendant = f.ids.at(-1)!;
  const token = h.stamp('moving-edit');
  const client = withTyping ? await h.live(descendant) : undefined;

  const changes = (async () => {
    h.c.ok(await h.c.http(`/api/pages/${f.id}/move`, 'POST', { toParentPath: (await h.node(destination)).path }, { cookie: h.manager.cookie }), 'move subtree');
    h.c.ok(await h.c.http(`/api/pages/${f.id}/slug`, 'POST', { slug: h.stamp('renamed-parent') }, { cookie: h.manager.cookie }), 'rename subtree');
  })();

  if (client) client.write(token);
  await changes;
  await delay(5000);
  const parent = await h.node(f.id);

  for (const old of before) {
    const current = await h.node(old.id);
    const file = await h.mirror(old.id);
    h.note(`${old.id}: ${old.node.path} -> ${current.path}; old file exists=${fs.existsSync(old.file)}`);
    assert.notEqual(current.path, old.node.path, 'descendant path did not change');

    if (old.id !== f.id) assert.ok(current.path.startsWith(parent.path.replace(/\.md$/, '') + '/'), 'descendant path does not follow parent');

    if (h.protocol.mirror) {
      assert.ok(!fs.existsSync(old.file), 'old mirror path remains');
      assert.ok(fs.existsSync(file), 'new mirror missing');
    }

    if (old.id === descendant && client) assert.ok((await h.row(old.id)).body.includes(token), 'typing missing at new path');
  }

  for (const old of before) {
    const r = await h.row(old.id);
    const file = await h.mirror(old.id);
    assert.ok(old.row);
    assert.ok(r.rev >= old.row.rev + 2, 'move and rename must bump every descendant revision');

    if (!client || old.id !== descendant) assert.equal(r.body, old.row.body, 'structural write changed descendant body');

    if (h.protocol.mirror) assert.equal(fs.readFileSync(file, 'utf8'), r.body);
  }
}

test('S1', '11 pages over three descendant levels move then rename', () => moveAndRename(false));

test('S2', 'typing into a descendant during move and rename', () => moveAndRename(true));

test('S3', 'rename relinks an open page without losing its pending text', async () => {
  const a = await h.fixture();
  const b = await h.fixture('doc', a.spaceId);
  const oldPath = (await h.node(a.id)).path;
  await h.replace(b.id, `# Content\n\n[Page A](${oldPath})\n`);
  const client = await h.live(b.id);
  const observer = await h.live(b.id);
  const token = h.stamp('pending-link-edit');
  client.write(token);
  await h.c.until(async () => observer.text().includes(token), 500, 'pending edit reached server');
  h.c.ok(await h.c.http(`/api/pages/${a.id}/slug`, 'POST', { slug: h.stamp('new-name') }, { cookie: h.manager.cookie }), 'rename target');
  await delay(1800);
  const r = await h.row(b.id);
  const newPath = (await h.node(a.id)).path;
  assert.ok(r.body.includes(token));
  assert.ok(r.body.includes(newPath));
  assert.ok(!r.body.includes(`](${oldPath})`));
});

test('S4', 'structural authorization event, node, content and version share xmin', async () => {
  const f = await h.fixture();
  let id = f.id;
  let trash = '';
  const destination = await h.c.folder(h.manager.cookie, f.spaceId, h.stamp('destination'));

  for (const action of ['move', 'rename', 'delete', 'restore']) {
    const before = await h.row(id);
    const last = await h.sql(`SELECT coalesce(max(sequence),0)::text AS sequence FROM ${h.schema.events}`);
    const sequence = z.object({ sequence: z.string() }).parse(last.rows[0]).sequence;

    if (action === 'move')
      h.c.ok(await h.c.http(`/api/pages/${id}/move`, 'POST', { toParentPath: (await h.node(destination)).path }, { cookie: h.manager.cookie }), 'move');

    if (action === 'rename') h.c.ok(await h.c.http(`/api/pages/${id}/slug`, 'POST', { slug: h.stamp('new') }, { cookie: h.manager.cookie }), 'rename');

    if (action === 'delete') trash = await h.deleted(id);

    if (action === 'restore') id = (await h.restoredContent(id, trash)).id;
    await h.atomic(id, before.rev, false, true);
    const r = await h.row(id);
    assert.equal((await h.node(id)).tx, r.tx, 'node and content transaction');
    const events = await h.sql(`SELECT xmin::text AS tx,record FROM ${h.schema.events} WHERE sequence>$1`, [sequence]);
    assert.ok(events.rows.length > 0, `${action} missing authorization event`);
    assert.ok(
      events.rows.some((event) => event.tx === r.tx),
      `${action} event and content differ in xmin`,
    );
  }
});

test('S5', '20 overlapping subtree writes with concurrent typing finish', async () => {
  const f = await tree();
  const clients = await Promise.all(f.ids.slice(0, 3).map((id) => h.live(id)));
  const tokens = clients.map(() => h.stamp('overlapping-live'));
  const typing = setInterval(() => clients.forEach((client, i) => client.write(`${tokens[i]}-${Date.now()}`)), 100);

  try {
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        h.c.http(`/api/pages/${f.ids[i % 3]}/slug`, 'POST', { slug: h.stamp(`overlap-${i}`) }, { cookie: h.manager.cookie }),
      ),
    );

    results.forEach((result) => h.c.ok(result, 'overlapping rename'));
  } finally {
    clearInterval(typing);
  }

  await delay(1800);

  for (let i = 0; i < 3; i++) assert.ok((await h.row(f.ids[i])).body.includes(tokens[i]), 'typing lost');

  for (const id of f.ids) await h.quietMirror(id);
  const files = await Promise.all(f.ids.map((id) => h.mirror(id)));
  assert.equal(new Set(files).size, f.ids.length, 'overlapping writes alias paths');
});
