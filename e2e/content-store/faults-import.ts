import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { z } from 'zod';
import * as h from './harness.ts';
import { DATA } from './stack.ts';
import { test } from './cases.ts';

test('F1', 'doc: 300-second Postgres outage retains the live room and all edits', async () => {
  const f = await h.fixture();
  const client = await h.live(f.id);
  const tokens: string[] = [];
  h.stack.postgres('stop');
  const start = Date.now();
  let closed = false;

  try {
    while (Date.now() - start < 300_000) {
      const token = h.stamp('outage-edit');
      tokens.push(token);
      client.write(token);
      closed ||= !client.socket.isOpen;
      assert.ok(client.text().includes(token), 'client lost its text');
      h.note(`Outage edit ${tokens.length} at ${Date.now() - start} ms, socket open=${client.socket.isOpen}`);
      await delay(Math.max(0, Math.min(5000, 300_000 - (Date.now() - start))));
    }
  } finally {
    h.stack.postgres('start');
  }

  h.note(`Postgres remained stopped for ${Date.now() - start} ms; room closed=${closed}, server alive=${h.stack.alive}`);
  assert.equal(h.stack.alive, true, 'server process exited during the 300-second outage');
  assert.equal(closed, false, 'room socket closed during the 300-second outage');
  const returned = Date.now();
  await h.c.until(
    async () => {
      try {
        const r = await h.row(f.id);

        return tokens.every((t) => r.body.includes(t));
      } catch (e) {
        if (e instanceof h.Prerequisite) throw e;

        return false;
      }
    },
    70_000,
    'every outage edit reaches Postgres',
  );
  const r = await h.row(f.id);

  for (const token of tokens) assert.equal(r.body.split(token).length - 1, 1);
  h.note(`${tokens.length} outage edits committed within ${Date.now() - returned} ms of container restart`);
});

for (const route of ['PUT', 'MCP', 'collab', 'property'] as const)
  test('F2', `${route}: mirror permission failure cannot fail a commit`, async () => {
    const f = await h.fixture();
    const token = h.stamp('readonly');
    const before = await h.maybeRow(f.id);
    await h.readonlyMirror(async () => {
      if (route === 'PUT') h.c.ok(await h.put(f.id, `# Content\n\n${token}\n`), 'PUT while mirror read-only');

      if (route === 'MCP') await h.mcpReplace(f.id, `# Content\n\n${token}\n`);

      if (route === 'collab') {
        const client = await h.live(f.id);
        client.write(token);
        await delay(1800);
      }

      if (route === 'property') h.c.ok(await h.properties(f.id, token), 'property while mirror read-only');
      const r = await h.row(f.id);
      assert.ok(before);
      assert.ok(r.rev > before.rev);
      assert.ok(r.body.includes(token), 'write did not commit while mirror was read-only');
    });
    await h.quietMirror(f.id, 5000 + 2000);
  });

for (const kind of h.kinds.filter((kind) => kind !== 'doc'))
  test('F2', `${kind}: own route commits while mirror is read-only`, async () => {
    const f = await h.fixture(kind);
    const token = h.stamp('readonly-kind');
    const before = await h.maybeRow(f.id);
    await h.readonlyMirror(async () => {
      h.c.ok(await h.ownWrite(f.id, kind, token), 'own route while mirror read-only');
      const r = await h.row(f.id);
      assert.ok(before);
      assert.ok(r.rev > before.rev);
    });
    await h.quietMirror(f.id, 5000 + 2000);
  });

for (const action of ['move', 'rename', 'restore'] as const)
  test('F2', `${action}: structural commit survives mirror permission failure`, async () => {
    const f = await h.fixture();
    const destination = await h.c.folder(h.manager.cookie, f.spaceId, h.stamp('readonly-destination'));
    const trash = action === 'restore' ? await h.deleted(f.id) : undefined;
    const before = await h.maybeRow(f.id);
    let id = f.id;
    await h.readonlyMirror(async () => {
      if (action === 'restore') {
        assert.ok(trash);
        id = (await h.restoredContent(f.id, trash)).id;
      } else
        h.c.ok(
          await h.c.http(
            `/api/pages/${f.id}/${action === 'rename' ? 'slug' : 'move'}`,
            'POST',
            action === 'rename' ? { slug: h.stamp('readonly-name') } : { toParentPath: (await h.node(destination)).path },
            { cookie: h.manager.cookie },
          ),
          'structural write while mirror read-only',
        );
      const r = await h.row(id);
      assert.ok(before);
      assert.ok(r.rev > before.rev);
    });
    await h.quietMirror(id, 5000 + 2000);
  });

test('F2', 'delete: content commits while the live mirror cannot move', async () => {
  const f = await h.fixture();
  const file = await h.mirror(f.id);
  const before = await h.maybeRow(f.id);
  let trash = '';
  await h.readonlyMirror(async () => {
    trash = await h.deleted(f.id);
    const r = await h.row(f.id);
    assert.ok(before);
    assert.equal(r.body, before.body);
    assert.equal(r.rev, before.rev + 1);
  });
  const r = await h.row(f.id);
  const saved = await h.sql(`SELECT trash_path FROM ${h.schema.trashItems} WHERE id=$1`, [trash]);
  const relative = z.object({ trash_path: z.string() }).parse(saved.rows[0]).trash_path;
  const target = path.join(DATA, '.trash', relative);
  await h.c.until(
    async () => !fs.existsSync(file) && fs.existsSync(target) && fs.readFileSync(target, 'utf8') === r.body,
    5000 + 2000,
    'delete mirror converges after permissions return',
  );
});

test('F2', 'version restore: the row commits while the mirror is read-only', async () => {
  const f = await h.fixture();
  await h.replace(f.id, '# Content\n\nEarlier version\n');
  const version = (await h.versions(f.id))[0];
  assert.ok(version);
  await h.replace(f.id, '# Content\n\nLater version\n');
  const before = await h.row(f.id);
  await h.readonlyMirror(async () => {
    h.c.ok(await h.c.http(h.routes.restore(f.id, version.rev), 'POST', {}, { cookie: h.manager.cookie }), 'restore version while mirror read-only');
    const r = await h.row(f.id);
    assert.equal(r.body, version.body);
    assert.equal(r.rev, before.rev + 1);
  });
  await h.quietMirror(f.id, 5000 + 2000);
});

test('F3', '20 committed pages are re-mirrored before the first startup HTTP response', async () => {
  const pages = await Promise.all(Array.from({ length: 20 }, () => h.fixture()));

  for (const f of pages) await h.live(f.id);
  const expected = new Map<string, { file: string; rowBody: string }>();
  let crashed = false;

  try {
    await h.readonlyMirror(async () => {
      for (const f of pages) {
        const token = h.stamp('crash-commit');
        const file = await h.mirror(f.id);
        const response = await h.put(f.id, `${await h.read(f.id)}\n${token}\n`);
        h.note(`Write before crash ${f.id}: HTTP ${response.status}`);
        h.c.ok(response, 'commit while mirror read-only');
        const canonical = await h.row(f.id);
        assert.ok(canonical.body.includes(token), 'acknowledged commit is in the canonical row');
        expected.set(f.id, { file, rowBody: canonical.body });
      }

      await h.stack.stop('SIGKILL');
      crashed = true;
    });
    // start() returns on the first successful /api/health response; check files
    // synchronously before any other HTTP request or collab reconnection.
    await h.stack.start(1);
    crashed = false;
    const mismatches = [...expected].filter(([, v]) => !fs.existsSync(v.file) || fs.readFileSync(v.file, 'utf8') !== v.rowBody);
    h.note(`First successful startup HTTP response: ${mismatches.length}/20 mirrors stale; canonical content rows checked=20`);
    assert.equal(mismatches.length, 0, 'startup served HTTP before re-mirroring acknowledged commits');

    for (const f of pages) await h.row(f.id);
  } finally {
    if (crashed) await h.stack.start();
  }
});

test('F4', '200 mixed writes never expose a partial or older mirror', async () => {
  const f = await h.fixture();
  const file = await h.mirror(f.id);
  const body = (n: number) => `# Content\n\nsequence:${n}\n${'x'.repeat(2048)}\nend-sequence:${n}\n`;
  await h.replace(f.id, body(0));
  await delay(1000);
  const client = await h.live(f.id);
  let last = 0;
  let samples = 0;
  const failures: string[] = [];

  const poll = setInterval(() => {
    try {
      const text = fs.readFileSync(file, 'utf8');
      const starts = [...text.matchAll(/^sequence:(\d+)$/gm)];
      const ends = [...text.matchAll(/^end-sequence:(\d+)$/gm)];

      if (starts.length !== 1 || ends.length !== 1 || starts[0][1] !== ends[0][1]) failures.push('partial file or mixed body');
      else {
        const n = Number(starts[0][1]);

        if (n < last) failures.push(`sequence regressed ${last} -> ${n}`);
        last = Math.max(last, n);
      }

      samples++;
    } catch (e) {
      failures.push(String(e));
    }
  }, 10);

  try {
    for (let n = 1; n <= 200; n++) {
      if (n % 3 === 0) {
        const text = client.socket.doc.getText('content');
        client.socket.doc.transact(() => {
          text.delete(0, text.length);
          text.insert(0, body(n));
        });
        await h.c.until(async () => (await h.read(f.id)).includes(`sequence:${n}\n`), 3000, 'collab reaches server');
        await delay(1000);
      } else if (n % 3 === 1) await h.replace(f.id, body(n));
      else await h.mcpReplace(f.id, body(n));
    }

    await h.c.until(async () => fs.readFileSync(file, 'utf8').includes('sequence:200\n'), 5000, 'final mirror');
  } finally {
    clearInterval(poll);
  }

  h.note(`${samples} mirror samples, highest sequence=${last}, defects=${failures.length}`);
  assert.equal(last, 200);
  assert.deepEqual(failures, []);
  await h.quietMirror(f.id);
});

export async function gitRemoval(control: { sha: string; docId: string; note: string }) {
  const f = await h.fixture();
  const n = await h.node(f.id);
  h.note(control.note);
  const observed: string[] = [];

  for (const [route, method, body] of [
    [`/api/spaces/${f.spaceId}/sync`, 'POST', {}],
    [`/api/spaces/${f.spaceId}/connect-git`, 'POST', { url: 'https://example.com/synthetic.git' }],
    [`/api/spaces/${f.spaceId}/git/reset-to-remote`, 'POST', {}],
    [h.routes.version(f.id, 'a'.repeat(40)), 'GET', undefined],
    [h.routes.restore(f.id, 'a'.repeat(40)), 'POST', {}],
    [h.routes.version(control.docId, control.sha), 'GET', undefined],
    [h.routes.restore(control.docId, control.sha), 'POST', {}],
  ] satisfies [string, string, unknown][]) {
    const r = await h.c.http(route, method, body, { cookie: h.manager.cookie });
    observed.push(`${method} ${route}: ${r.status}`);
  }

  observed.forEach(h.note);
  const gitDir = fs.existsSync(path.join(DATA, 'repos', n.space, '.git'));
  h.note(`New space .git exists=${gitDir}`);
  assert.equal(gitDir, false, 'new spaces must not get a Git repository');

  for (const observation of observed) assert.ok(observation.endsWith(': 404'), observation);
}

test('I3', 'Git routes return 404, a new space has no .git', async () => {
  assert.ok(h.legacy, 'setup supplies a valid SHA from the synthetic legacy repository');
  await gitRemoval({
    sha: h.legacy.sha,
    docId: h.legacy.docId,
    note: `Valid-SHA positive control: archived server returned 2xx for ${h.legacy.sha} on ${h.legacy.docId}`,
  });
});
