import assert from 'node:assert/strict';
import http from 'node:http';
import { API, TOOLS, CHUNK, MAX, result, denied, status, sha, key } from './protocol.mjs';
import { fresh } from './fixtures.mjs';

export function chunkCases(c) {
  const { api } = c;

  const begin = async (size = CHUNK * 2, patch = {}) => {
    const f = await fresh(c);
    const bytes = Buffer.alloc(size, 71);

    return { ...f, bytes, s: await api.begin(f.token, f.target, bytes, patch) };
  };

  return {
    MT15: async () => {
      const f = await begin();
      const retry = status(result(await api.call(f.token, TOOLS[0], f.s.manifest)));
      assert.equal(retry.uploadId, f.s.uploadId);
      assert.equal(retry.nextOffset, 0);
      assert.equal(c.db.rows(f.s.uploadId).length, 1);
    },
    MT16: async () => {
      const f = await begin();

      for (const patch of [{ filename: 'other.bin' }, { size: 0 }, { sha256: sha('other') }, { pageId: c.target.page }, { space: c.target.slug }])
        denied(await api.call(f.token, TOOLS[0], { ...f.s.manifest, ...patch }));
      assert.equal((await api.get(f.token, f.s.uploadId)).nextOffset, 0);
      assert.equal(c.db.rows(f.s.uploadId).length, 1);
    },
    MT17: async () => {
      const f = await begin(0);
      const second = await api.begin(f.token, f.target, Buffer.alloc(0));
      denied(await api.call(f.token, TOOLS[0], { ...f.s.manifest, retryKey: key() }));
      assert.equal(result(await api.call(f.token, TOOLS[0], f.s.manifest)).uploadId, f.s.uploadId);
      await api.cancel(f.token, second.uploadId);
    },
    MT18: async () => {
      const f = await begin(0);
      await api.cancel(f.token, f.s.uploadId);

      for (const patch of [
        { sha256: 'x'.repeat(64) },
        { sha256: sha('').toUpperCase() },
        { filename: 'x'.repeat(256) },
        { filename: 'é'.repeat(128) },
        { pageId: '?' },
        { retryKey: 'weak' },
        { retryKey: 'a'.repeat(129) },
        { unknown: true },
        ...[-1, 0.1, Number.MAX_SAFE_INTEGER + 1, '1', null].map((size) => ({ size })),
      ]) {
        denied(await api.call(f.token, TOOLS[0], { ...f.s.manifest, retryKey: key(), ...patch }));
      }

      const normalized = await api.upload(f.token, f.target, Buffer.from('name'), { filename: '../a\\b\u0000.txt' });
      assert.doesNotMatch(normalized.asset.filename, /[\\/\x00]/);
      // Invalid manifests must not consume slots.
      const s = await api.begin(f.token, f.target, Buffer.alloc(0));
      await api.cancel(f.token, s.uploadId);
    },
    MT19: async () => {
      for (const kind of ['pat', 'oauth'])
        for (const size of [0, CHUNK, MAX - 1, MAX]) {
          const f = await fresh(c, kind);
          const bytes = Buffer.alloc(size, 83);
          const s = await api.begin(f.token, f.target, bytes);
          assert.equal(s.state, size === 0 ? 'ready' : 'receiving');

          for (let off = 0; off < size; off += CHUNK)
            assert.equal(status(result(await api.chunk(f.token, s.uploadId, off, bytes.subarray(off, off + CHUNK)))).nextOffset, Math.min(off + CHUNK, size));
          await api.readback((await api.complete(f.token, s.uploadId)).asset, bytes, { cookie: f.actor.cookie });
          c.evidence.push({ kind, size, sha256: sha(bytes), chunks: Math.ceil(size / CHUNK) });
        }

      const f = await fresh(c);
      const before = c.db.snapshot();
      denied(
        await api.call(f.token, TOOLS[0], {
          space: f.target.slug,
          pageId: f.target.page,
          filename: 'too-large.bin',
          size: MAX + 1,
          sha256: sha('oversize'),
          retryKey: key(),
        }),
      );
      assert.deepEqual(c.db.snapshot(), before);
    },
    MT20: async () => {
      const f = await begin();

      for (const offset of [-1, 0.5, Number.MAX_SAFE_INTEGER + 1, 1, CHUNK - 1])
        denied(await api.chunk(f.token, f.s.uploadId, offset, f.bytes.subarray(0, CHUNK)), 'invalid_chunk');
      assert.equal((await api.get(f.token, f.s.uploadId)).nextOffset, 0);
      assert.equal(c.db.count(f.s.uploadId), 0);
    },
    MT21: async () => {
      const f = await begin(CHUNK + 7);

      for (const [offset, size] of [
        [0, 0],
        [0, 1],
        [0, CHUNK + 1],
        [CHUNK, 7],
        [1, CHUNK],
        [0, CHUNK - 1],
      ])
        denied(await api.chunk(f.token, f.s.uploadId, offset, Buffer.alloc(size, 71)));
      assert.equal((await api.get(f.token, f.s.uploadId)).nextOffset, 0);
      result(await api.chunk(f.token, f.s.uploadId, 0, f.bytes.subarray(0, CHUNK)));
      denied(await api.chunk(f.token, f.s.uploadId, CHUNK, Buffer.alloc(8, 71)));
      denied(await api.chunk(f.token, f.s.uploadId, CHUNK, Buffer.alloc(6, 71)));
      assert.equal((await api.get(f.token, f.s.uploadId)).nextOffset, CHUNK);
    },
    MT22: async () => {
      const f = await begin(1);

      for (const dataBase64 of [' Zg==', 'Zg==\n', 'data:application/octet-stream;base64,Zg==', '_w==', 'Zg=', 'Zh==', 'Zg==junk', 'Zg===', 'Zg', 'Zg== '])
        denied(await api.call(f.token, TOOLS[1], { uploadId: f.s.uploadId, offset: 0, dataBase64 }), 'invalid_chunk');
      assert.equal(c.db.count(f.s.uploadId), 0);
      assert.equal((await api.get(f.token, f.s.uploadId)).nextOffset, 0);
    },
    MT23: async () => {
      const f = await begin(CHUNK * 2);
      assert.equal(status(result(await api.chunk(f.token, f.s.uploadId, 0, f.bytes.subarray(0, CHUNK)))).nextOffset, CHUNK);
      denied(await api.chunk(f.token, f.s.uploadId, CHUNK, Buffer.alloc(CHUNK + 1)));
      const r = await api.call(f.token, TOOLS[1], { uploadId: f.s.uploadId, offset: CHUNK, dataBase64: 'A'.repeat(1048577) });
      assert.equal(r.status, 413);
      assert.equal((await api.get(f.token, f.s.uploadId)).nextOffset, CHUNK);
    },
    MT24: async () => {
      const f = await begin();
      const first = status(result(await api.chunk(f.token, f.s.uploadId, 0, f.bytes.subarray(0, CHUNK))));
      const before = c.db.snapshot();
      const retry = status(result(await api.chunk(f.token, f.s.uploadId, 0, f.bytes.subarray(0, CHUNK))));
      assert.deepEqual(retry, first);
      assert.equal(c.db.count(f.s.uploadId), 1);
      assert.deepEqual(c.db.snapshot(), before);
    },
    MT25: async () => {
      const f = await begin();
      result(await api.chunk(f.token, f.s.uploadId, 0, f.bytes.subarray(0, CHUNK)));
      const old = await api.get(f.token, f.s.uploadId);
      denied(await api.chunk(f.token, f.s.uploadId, 0, Buffer.alloc(CHUNK, 72)), 'offset_conflict');
      denied(await api.chunk(f.token, f.s.uploadId, CHUNK * 2, Buffer.alloc(CHUNK, 71)), 'offset_conflict');
      assert.deepEqual(await api.get(f.token, f.s.uploadId), old);
    },
    MT26: async () => {
      const f = await begin();
      const outputs = await Promise.all([0, 1].map(() => api.chunk(f.token, f.s.uploadId, 0, f.bytes.subarray(0, CHUNK))));

      for (const out of outputs) assert.equal(status(result(out)).nextOffset, CHUNK);
      assert.equal(c.db.count(f.s.uploadId), 1);
    },
    MT27: async () => {
      const f = await begin();
      const responses = await Promise.all([71, 72].map((v) => api.chunk(f.token, f.s.uploadId, 0, Buffer.alloc(CHUNK, v))));
      assert.equal(responses.filter((r) => !r.body.result?.isError).length, 1);

      for (const r of responses) if (r.body.result?.isError) denied(r, 'offset_conflict');
      assert.equal(c.db.count(f.s.uploadId), 1);
      assert.equal((await api.get(f.token, f.s.uploadId)).nextOffset, CHUNK);
    },
    MT28: async () => {
      const f = await begin();
      const drop = await c.db.hold(c.db.chunk, 'INSERT');

      try {
        const body = JSON.stringify({
          jsonrpc: '2.0',
          id: 7801,
          method: 'tools/call',
          params: { name: TOOLS[1], arguments: { uploadId: f.s.uploadId, offset: 0, dataBase64: f.bytes.subarray(0, CHUNK).toString('base64') } },
        });

        const request = http.request(
          `${api.base}/mcp`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${f.token}`,
              Accept: 'application/json, text/event-stream',
              'Content-Type': 'application/json',
              'Content-Length': Buffer.byteLength(body),
            },
          },
          (r) => r.resume(),
        );

        request.on('error', () => {});
        request.end(body);
        await drop.wait();
        request.destroy();
        drop.release();
      } finally {
        await drop.close();
      }

      const state = await api.get(f.token, f.s.uploadId);
      assert.ok([0, CHUNK].includes(state.nextOffset));
      result(await api.chunk(f.token, f.s.uploadId, 0, f.bytes.subarray(0, CHUNK)));
      assert.equal(c.db.count(f.s.uploadId), 1);
      c.evidence.push({ afterBrokenConnection: state.nextOffset, recovered: CHUNK });
    },
    MT29: async () => {
      const f = await begin();
      result(await api.chunk(f.token, f.s.uploadId, 0, f.bytes.subarray(0, CHUNK)));
      await c.stack.restart('app', true);
      assert.equal((await api.get(f.token, f.s.uploadId)).nextOffset, CHUNK);
      const replica = new API(c.stack, c.folder, c.stack.base2);
      assert.equal((await replica.get(f.token, f.s.uploadId)).nextOffset, CHUNK);
      result(await replica.chunk(f.token, f.s.uploadId, CHUNK, f.bytes.subarray(CHUNK)));
      await api.readback((await api.complete(f.token, f.s.uploadId)).asset, f.bytes, { cookie: f.actor.cookie });
    },
    MT30: async () => {
      const f = await begin();
      result(await api.chunk(f.token, f.s.uploadId, 0, f.bytes.subarray(0, CHUNK)));
      assert.equal(result(await api.call(f.token, TOOLS[0], f.s.manifest)).nextOffset, CHUNK);
      const other = await api.begin(f.token, f.target, f.bytes);
      assert.notEqual(other.uploadId, f.s.uploadId);
      assert.ok(!c.names.some((n) => /list.*upload|adopt.*upload/.test(n)));
    },
    MT31: async () => {
      const f = await begin(CHUNK + 1);
      result(await api.chunk(f.token, f.s.uploadId, 0, f.bytes.subarray(0, CHUNK)));
      denied(await api.chunk(f.token, f.s.uploadId, 0, Buffer.alloc(CHUNK, 72)), 'offset_conflict');
      result(await api.chunk(f.token, f.s.uploadId, CHUNK, Buffer.from([72])));
      denied(await api.call(f.token, TOOLS[3], { uploadId: f.s.uploadId }), 'hash_mismatch');
      assert.equal((await api.get(f.token, f.s.uploadId)).state, 'failed');
      assert.equal(c.db.count(f.s.uploadId), 0);
    },
    MT32: async () => {
      const f = await begin();
      const id = 7802;

      const a = await api.call(
        f.token,
        TOOLS[1],
        { uploadId: f.s.uploadId, offset: 0, dataBase64: f.bytes.subarray(0, CHUNK).toString('base64') },
        { 'Last-Event-ID': 'invented-replay' },
        id,
      );

      result(a);

      const b = await api.call(
        f.token,
        TOOLS[1],
        { uploadId: f.s.uploadId, offset: 0, dataBase64: f.bytes.subarray(0, CHUNK).toString('base64') },
        { 'Last-Event-ID': 'invented-replay' },
        id,
      );

      assert.equal(result(b).nextOffset, CHUNK);
      assert.equal(c.db.count(f.s.uploadId), 1);
    },
    MT33: async () => {
      const f = await begin();
      result(await api.chunk(f.token, f.s.uploadId, 0, f.bytes.subarray(0, CHUNK)));
      await api.http(
        '/mcp',
        'POST',
        { jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: api.sequence, reason: 'client closed' } },
        { token: f.token },
      );
      assert.equal((await api.get(f.token, f.s.uploadId)).nextOffset, CHUNK);
      assert.equal((await api.cancel(f.token, f.s.uploadId)).state, 'cancelled');
    },
    MT34: async () => {
      const f = await begin();
      const before = c.db.snapshot();
      denied(await api.call(f.token, TOOLS[3], { uploadId: f.s.uploadId }), 'upload_incomplete');
      assert.deepEqual(c.db.snapshot(), before);
      assert.equal((await api.get(f.token, f.s.uploadId)).state, 'receiving');
      const ready = await api.ready(f.token, f.target, Buffer.from('bad digest'));
      c.db.corrupt(ready.uploadId);
      denied(await api.call(f.token, TOOLS[3], { uploadId: ready.uploadId }), 'hash_mismatch');
      assert.equal(c.db.count(ready.uploadId), 0);
      assert.deepEqual(c.db.snapshot(), before);
    },
    MT35: async () => {
      for (const size of [0, MAX]) {
        const f = await fresh(c);
        const bytes = Buffer.alloc(size, 91);
        const s = await api.ready(f.token, f.target, bytes);
        assert.equal(c.db.count(s.uploadId), Math.ceil(size / CHUNK));
        const out = await api.complete(f.token, s.uploadId);
        await api.readback(out.asset, bytes, { cookie: f.actor.cookie });
        assert.equal(c.db.count(s.uploadId), 0);
        c.evidence.push({ size, sha256: sha(bytes), backend: c.stack.backend });
      }
    },
  };
}
