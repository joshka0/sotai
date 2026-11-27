import assert from 'node:assert/strict';
import { API, TOOLS, CHUNK, MAX, result, denied, status, success, key } from './protocol.mjs';
import { fresh, literal } from './fixtures.mjs';

export function commitCases(c) {
  const { api, db, stack } = c;

  const ready = async (mode = 'flat', size = CHUNK + 1) => {
    const f = await fresh(c, 'pat', mode);
    const bytes = Buffer.alloc(size, 103);
    bytes.write(key().slice(0, Math.min(size, 48)));

    return { ...f, bytes, s: await api.ready(f.token, f.target, bytes) };
  };

  return {
    MT36: async () => {
      const f = await ready('tree');
      const replica = new API(stack, c.folder, stack.base2);
      const before = db.snapshot();
      const replies = await Promise.all([api, replica].map((a) => a.call(f.token, TOOLS[3], { uploadId: f.s.uploadId })));
      const committed = replies.filter((r) => !r.body.result?.isError).map(result);
      assert.ok(committed.length >= 1);

      for (const r of replies) if (r.body.result?.isError) denied(r, 'upload_busy');
      const saved = await api.get(f.token, f.s.uploadId);

      for (const out of committed) assert.deepEqual(out, saved);
      assert.deepEqual(await api.complete(f.token, f.s.uploadId), saved);
      assert.ok(saved.asset.path);
      assert.equal(db.snapshot().files, before.files + 1);
      await api.readback(saved.asset, f.bytes, { cookie: f.actor.cookie });
    },
    MT37: async () => {
      for (const phase of ['after-blob', 'after-commit']) {
        const f = await ready('tree', 19);
        let hold;

        if (phase !== 'after-commit') hold = await db.hold(phase === 'before-blob' ? db.session : 'assets', phase === 'before-blob' ? 'UPDATE' : 'INSERT');

        try {
          const pending = api.call(f.token, TOOLS[3], { uploadId: f.s.uploadId }).catch(() => null);

          if (hold) {
            await hold.wait();
            await stack.restart('app', true);
            hold.release();
          } else await pending;
          await pending;
        } finally {
          if (hold) await hold.close();
        }

        if (phase === 'after-commit') await stack.restart('app', true);
        const s = await api.get(f.token, f.s.uploadId);
        assert.equal(s.state, phase === 'after-commit' ? 'complete' : 'ready');
        const done = await api.complete(f.token, f.s.uploadId);
        assert.deepEqual(await api.complete(f.token, f.s.uploadId), done);
        await api.readback(done.asset, f.bytes, { cookie: f.actor.cookie });
        c.evidence.push({ phase, recovered: s.state });
      }

      await c.requireFormal('MT37');
    },
    MT38: async () => {
      for (const [table, event] of [
        ['assets', 'INSERT'],
        ['space_files', 'INSERT'],
        [db.chunk, 'DELETE'],
        [db.session, 'UPDATE'],
      ]) {
        const f = await ready('tree', 17);
        const before = db.snapshot();
        const cleanup = db.fault(table, event);

        try {
          denied(await api.call(f.token, TOOLS[3], { uploadId: f.s.uploadId }));
        } finally {
          cleanup();
        }

        assert.equal((await api.get(f.token, f.s.uploadId)).state, 'ready');
        assert.equal(db.count(f.s.uploadId), 1);
        assert.deepEqual(db.snapshot(), before);
        const done = await api.complete(f.token, f.s.uploadId);
        assert.deepEqual(await api.complete(f.token, f.s.uploadId), done);
        await api.readback(done.asset, f.bytes, { cookie: f.actor.cookie });
      }

      if (stack.backend === 's3') {
        const f = await ready();
        await stack.command('store-stop', stack.compose(['stop', 'minio']));

        try {
          denied(await api.call(f.token, TOOLS[3], { uploadId: f.s.uploadId }), 'storage_unavailable');
          assert.equal((await api.get(f.token, f.s.uploadId)).state, 'ready');
        } finally {
          await stack.command('store-start', stack.compose(['start', 'minio']));
          await stack.readyStore();
        }

        await api.readback((await api.complete(f.token, f.s.uploadId)).asset, f.bytes, { cookie: f.actor.cookie });
      }
    },
    MT39: async () => {
      for (const terminal of ['cancel', 'expiry']) {
        const f = await ready();
        const before = db.snapshot();

        if (terminal === 'expiry') db.expiry(f.s.uploadId);

        const pair = await Promise.all([
          api.call(f.token, TOOLS[3], { uploadId: f.s.uploadId }),
          terminal === 'cancel' ? api.call(f.token, TOOLS[4], { uploadId: f.s.uploadId }) : api.call(f.token, TOOLS[2], { uploadId: f.s.uploadId }),
        ]);

        const saved = await api.get(f.token, f.s.uploadId);
        assert.ok(['complete', 'cancelled', 'expired'].includes(saved.state));

        if (terminal === 'expiry') assert.equal(saved.state, 'expired');

        for (const r of pair)
          if (r.body.result?.isError) denied(r);
          else assert.equal(status(result(r)).state, saved.state);

        if (saved.state !== 'complete') assert.deepEqual(db.snapshot(), before);
        assert.equal(db.count(f.s.uploadId), 0);
      }

      await c.requireFormal('MT39');
    },
    MT40: async () => {
      const f = await fresh(c, 'pat', 'tree');
      const bytes = Buffer.from('<html><script>fixture()</script></html>');
      const a = await api.upload(f.token, f.target, bytes, { filename: 'picture.png' });
      const b = await api.upload(f.token, f.target, bytes, { filename: 'picture.png' });
      assert.notEqual(a.asset.path, b.asset.path);
      assert.equal(a.asset.sha256, b.asset.sha256);
      assert.equal(a.asset.insertion, 'link');
      assert.equal(b.asset.insertion, 'link');

      for (const asset of [a.asset, b.asset]) {
        await api.readback(asset, bytes, { cookie: f.actor.cookie });
        const r = await api.http(asset.url, 'GET', undefined, { cookie: f.actor.cookie });
        assert.match(r.headers.get('content-disposition') ?? '', /attachment/i);
        assert.notEqual(asset.contentType, 'image/png');
      }

      const other = await fresh(c);
      const same = await api.upload(other.token, other.target, bytes, { filename: 'different.html' });
      assert.equal(same.asset.filename, a.asset.filename);
      assert.ok(!JSON.stringify(same).includes(f.actor.id));
    },
    MT41: async () => {
      await c.requireFormal('MT41');
    },
    MT42: async () => {
      const a = await ready();
      const b = await ready();
      const d = await ready();
      const hold = await db.hold('assets', 'INSERT');
      const replica = new API(stack, c.folder, stack.base2);
      let requests = [];

      try {
        requests = [api.call(a.token, TOOLS[3], { uploadId: a.s.uploadId }), replica.call(b.token, TOOLS[3], { uploadId: b.s.uploadId })];
        await hold.wait();
        await db.wait(
          "SELECT count(*)::int AS count FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock' AND pid<>pg_backend_pid()",
          (rows) => rows[0].count >= 2,
          'two completion transactions blocked',
        );
        denied(await replica.call(d.token, TOOLS[3], { uploadId: d.s.uploadId }), 'upload_busy');
        denied(await replica.call(a.token, TOOLS[3], { uploadId: a.s.uploadId }), 'upload_busy');
      } finally {
        hold.release();
        await hold.close();
        await Promise.allSettled(requests);
      }

      await api.complete(d.token, d.s.uploadId);
      await c.requireFormal('MT42');
    },
    MT43: async () => {
      const f = await ready();
      const hold = await db.hold('assets', 'INSERT');
      let request;

      try {
        request = api.call(f.token, TOOLS[3], { uploadId: f.s.uploadId }).catch(() => null);
        await hold.wait();
        await stack.restart('app', true);
      } finally {
        hold.release();
        await hold.close();
        await request;
      }

      assert.notEqual((await api.get(f.token, f.s.uploadId)).state, 'finalizing');
      await api.complete(f.token, f.s.uploadId);
      await c.requireFormal('MT43');
    },
    MT44: async () => {
      await c.requireFormal('MT44');
    },
    MT45: async () => {
      for (const operation of ['begin', 'chunk', 'complete']) {
        const f = await fresh(c);
        const bytes = Buffer.alloc(CHUNK + 1, 109);

        const session =
          operation === 'begin' ? null : await (operation === 'complete' ? api.ready(f.token, f.target, bytes) : api.begin(f.token, f.target, bytes));

        const before = db.snapshot();

        const operationCall =
          operation === 'begin'
            ? api.begin(f.token, f.target, bytes)
            : operation === 'chunk'
              ? api.chunk(f.token, session.uploadId, 0, bytes.subarray(0, CHUNK))
              : api.call(f.token, TOOLS[3], { uploadId: session.uploadId });

        const [write, remove] = await Promise.allSettled([
          operationCall,
          api.http(`/api/users/${f.actor.id}`, 'DELETE', undefined, { cookie: c.admin.cookie }),
        ]);

        assert.equal(remove.status, 'fulfilled');
        assert.equal(remove.value.status, 204, 'remove actor');
        assert.equal(remove.value.bytes.length, 0, 'removal has no body');
        assert.equal(
          (
            await api.call(f.token, TOOLS[0], {
              space: f.target.slug,
              pageId: f.target.page,
              filename: 'after.bin',
              size: 0,
              sha256: c.emptyHash,
              retryKey: c.key(),
            })
          ).status,
          401,
        );
        const live = stack.rows(`SELECT name,email,disabled FROM users WHERE id=${literal(f.actor.id)}`)[0];
        assert.equal(live.name, 'Former member');
        assert.equal(live.disabled, true);
        assert.equal(
          Number(stack.sql(`SELECT count(*) FROM ${c.ident(db.session)} WHERE user_id=${literal(f.actor.id)}`)),
          0,
          'removal clears private session attribution',
        );
        assert.equal(
          Number(stack.sql(`SELECT count(*) FROM ${c.ident(db.chunk)} ch LEFT JOIN ${c.ident(db.session)} s USING(upload_id) WHERE s.upload_id IS NULL`)),
          0,
          'no orphan private chunks',
        );
        c.evidence.push({ operation, write: write.status, assetDelta: db.snapshot().assets - before.assets });
      }
    },
    MT46: async () => {
      const deadlocks = () => Number(stack.sql('SELECT deadlocks FROM pg_stat_database WHERE datname=current_database()'));
      const before = deadlocks();

      for (let iteration = 0; iteration < 4; iteration++) {
        const f = await ready();

        const calls = [
          api.call(f.token, TOOLS[3], { uploadId: f.s.uploadId }),
          api.call(f.token, TOOLS[4], { uploadId: f.s.uploadId }),
          api.call(f.token, TOOLS[2], { uploadId: f.s.uploadId }),
        ];

        await Promise.all(calls);
        assert.ok(['complete', 'cancelled'].includes((await api.get(f.token, f.s.uploadId)).state));
        assert.equal(db.count(f.s.uploadId), 0);
      }

      assert.equal(deadlocks(), before);
      await c.requireFormal('MT46');
    },
  };
}
