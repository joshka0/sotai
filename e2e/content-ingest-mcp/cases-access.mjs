import assert from 'node:assert/strict';
import { API, TOOLS, result, denied, status, success, key, CHUNK } from './protocol.mjs';
import { fresh, pat, oauth, refresh, invite, target, literal } from './fixtures.mjs';

export function accessCases(c) {
  const { api, stack } = c;
  const call = (token, name, args) => api.call(token, name, args);

  const manifest = (t, patch = {}) => ({
    space: t.slug,
    pageId: t.page,
    filename: 'specimen.bin',
    size: 0,
    sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    retryKey: key(),
    ...patch,
  });

  const control = async () => {
    const f = await fresh(c);
    const bytes = Buffer.alloc(CHUNK + 1, 13);
    const s = await api.begin(f.token, f.target, bytes);

    return { ...f, s, bytes };
  };

  return {
    MT01: async () => {
      const before = c.db.snapshot();

      for (const name of TOOLS)
        for (const auth of [{}, { cookie: c.owner.cookie }, { cookie: c.owner.cookie, token: 'invalid-bearer' }]) {
          const r = await api.rpc(undefined, 'tools/call', { name, arguments: name === TOOLS[0] ? manifest(c.target) : { uploadId: key() } }, auth);
          assert.equal(r.status, 401);
          assert.match(r.headers.get('www-authenticate') ?? '', /^Bearer /);
        }

      assert.deepEqual(c.db.snapshot(), before);
    },
    MT02: async () => {
      const p = await pat(api, c.owner);
      success(await api.http(`/api/me/tokens/${p.id}`, 'DELETE', undefined, { cookie: c.owner.cookie }));
      const o = await oauth(api, c.owner);
      stack.sql(`UPDATE oauth_access_tokens SET expires_at=clock_timestamp()-interval '1 second' WHERE client_id=${literal(o.clientId)}`);

      for (const token of [p.token, o.access, o.refresh])
        for (const name of TOOLS) {
          const r = await call(token, name, name === TOOLS[0] ? manifest(c.target) : { uploadId: key() });
          assert.equal(r.status, 401);
          assert.match(r.headers.get('www-authenticate') ?? '', /Bearer/);
        }

      const wrong = await oauth(api, c.owner);
      stack.sql(`UPDATE oauth_access_tokens SET resources='["https://example.com/mcp"]'::jsonb WHERE client_id=${literal(wrong.clientId)}`);
      assert.equal((await call(wrong.access, TOOLS[0], manifest(c.target))).status, 401);
    },
    MT03: async () => {
      const f = await control();
      const read = await pat(api, f.actor, ['read']);
      success(await api.http(`/api/nodes/${f.target.space}/grants/user/${c.outsider.id}`, 'PUT', { role: 'viewer' }, { cookie: f.actor.cookie }));

      for (const token of [read.token, (await pat(api, c.outsider)).token]) denied(await call(token, TOOLS[0], manifest(f.target)));

      for (const name of TOOLS.slice(1))
        denied(
          await call(read.token, name, {
            uploadId: f.s.uploadId,
            ...(name === TOOLS[1] ? { offset: 0, dataBase64: f.bytes.subarray(0, CHUNK).toString('base64') } : {}),
          }),
        );
      await c.requireCeiling(f);
    },
    MT04: async () => {
      const f = await control();
      const adminToken = (await pat(api, c.admin)).token;
      const hidden = await call(adminToken, TOOLS[0], manifest(f.target));
      const absent = await call(adminToken, TOOLS[0], manifest({ ...f.target, page: '00000000-0000-4000-8000-000000000000' }));
      assert.equal(denied(hidden), denied(absent));
      const second = await target(api, f.actor);
      denied(await call(f.token, TOOLS[0], manifest({ ...f.target, slug: second.slug })));
      success(await api.http(`/api/nodes/${f.target.space}/grants/user/${c.outsider.id}`, 'PUT', { role: 'editor' }, { cookie: f.actor.cookie }));
      success(await api.http(`/api/nodes/${f.target.page}/restriction`, 'PUT', {}, { cookie: f.actor.cookie }));
      const editor = (await pat(api, c.outsider)).token;
      denied(await call(editor, TOOLS[0], manifest(f.target)));
      success(await api.http(`/api/pages/${f.target.page}`, 'DELETE', undefined, { cookie: f.actor.cookie }));
      denied(await call(f.token, TOOLS[0], manifest(f.target)));

      const board = success(
        await api.http('/api/pages', 'POST', { parent: c.target.space, title: 'Board specimen', kind: 'board' }, { cookie: c.owner.cookie }),
      );

      denied(await call(c.token, TOOLS[0], manifest({ ...c.target, page: board.id })));
    },
    MT05: async () => {
      const f = await control();
      const share = success(await api.http(`/api/nodes/${f.target.page}/share-links`, 'POST', {}, { cookie: f.actor.cookie }));

      for (const token of [share.token, undefined]) assert.equal((await call(token, TOOLS[0], manifest(f.target))).status, 401);
      await c.assistant('public', f.target);
      await c.assistant('ask', f.target);
    },
    MT06: async () => {
      await c.assistant('ask', c.target);
      await c.assistant('agent', c.target);
    },
    MT07: async () => {
      const f = await control();
      const other = await pat(api, f.actor);
      const first = await oauth(api, f.actor);
      const second = await oauth(api, f.actor);

      for (const token of [other.token, first.access, second.access])
        for (const name of TOOLS.slice(1))
          denied(
            await call(token, name, {
              uploadId: f.s.uploadId,
              ...(name === TOOLS[1] ? { offset: 0, dataBase64: f.bytes.subarray(0, CHUNK).toString('base64') } : {}),
            }),
            'upload_not_found',
          );
      assert.equal((await api.get(f.token, f.s.uploadId)).nextOffset, 0);
    },
    MT08: async () => {
      const o = await oauth(api, c.owner);
      const other = await oauth(api, c.outsider, o.clientId);
      const t = await target(api, c.owner);
      success(await api.http(`/api/nodes/${t.space}/grants/user/${c.outsider.id}`, 'PUT', { role: 'editor' }, { cookie: c.owner.cookie }));
      const s = await api.begin(o.access, t, Buffer.alloc(0));
      denied(await call(other.access, TOOLS[2], { uploadId: s.uploadId }), 'upload_not_found');
    },
    MT09: async () => {
      const f = await fresh(c);
      const o = await oauth(api, f.actor);
      const bytes = Buffer.alloc(CHUNK + 7, 17);
      const s = await api.begin(o.access, f.target, bytes);
      result(await api.chunk(o.access, s.uploadId, 0, bytes.subarray(0, CHUNK)));
      stack.sql(`UPDATE oauth_access_tokens SET expires_at=clock_timestamp()-interval '1 second' WHERE client_id=${literal(o.clientId)}`);
      assert.equal((await call(o.access, TOOLS[2], { uploadId: s.uploadId })).status, 401);
      const next = await refresh(api, o);
      assert.equal((await api.get(next.access, s.uploadId)).nextOffset, CHUNK);
      result(await api.chunk(next.access, s.uploadId, CHUNK, bytes.subarray(CHUNK)));
      await api.readback((await api.complete(next.access, s.uploadId)).asset, bytes, { cookie: f.actor.cookie });
    },
    MT10: async () => {
      const o = await oauth(api, c.owner);
      const s = await api.begin(o.access, c.target, Buffer.alloc(0));
      const connections = success(await api.http('/api/me/oauth-connections', 'GET', undefined, { cookie: c.owner.cookie }));
      assert.ok(Array.isArray(connections.connections));
      const connection = stack.rows(`SELECT id FROM oauth_consents WHERE client_id=${literal(o.clientId)} AND user_id=${literal(c.owner.id)}`)[0];
      assert.ok(connection);
      success(await api.http(`/api/me/oauth-connections/${connection.id}`, 'DELETE', undefined, { cookie: c.owner.cookie }));
      assert.equal((await call(o.access, TOOLS[2], { uploadId: s.uploadId })).status, 401);
      const next = await oauth(api, c.owner, o.clientId);
      denied(await call(next.access, TOOLS[2], { uploadId: s.uploadId }), 'upload_not_found');
      c.db.secretsAbsent(api);
    },
    MT11: async () => {
      const f = await control();
      result(await api.chunk(f.token, f.s.uploadId, 0, f.bytes.subarray(0, CHUNK)));
      success(await api.http(`/api/nodes/${f.target.space}/grants/user/${c.admin.id}`, 'PUT', { role: 'manager' }, { cookie: f.actor.cookie }));
      success(await api.http(`/api/nodes/${f.target.space}/grants/user/${f.actor.id}`, 'PUT', { role: 'viewer' }, { cookie: c.admin.cookie }));

      for (const name of TOOLS.slice(1))
        denied(
          await call(f.token, name, {
            uploadId: f.s.uploadId,
            ...(name === TOOLS[1] ? { offset: CHUNK, dataBase64: f.bytes.subarray(CHUNK).toString('base64') } : {}),
          }),
        );
      await c.requireFormal('MT11');
    },
    MT12: async () => {
      const f = await fresh(c);
      const s = await api.ready(f.token, f.target, Buffer.from('stable identity'));
      success(await api.http(`/api/pages/${f.target.page}/slug`, 'POST', { slug: 'renamed-specimen' }, { cookie: f.actor.cookie }));
      assert.equal((await api.complete(f.token, s.uploadId)).state, 'complete');
      const mode = await api.begin(f.token, f.target, Buffer.alloc(0));
      success(await api.http(`/api/spaces/${f.target.slug}/asset-mode`, 'PUT', { assetMode: 'repo' }, { cookie: f.actor.cookie }));
      denied(await call(f.token, TOOLS[3], { uploadId: mode.uploadId }));
      await c.requireMoves(f);
    },
    MT13: async () => {
      const f = await fresh(c);
      const parent = success(await api.http('/api/pages', 'POST', { parent: f.target.space, title: 'Restricted parent' }, { cookie: f.actor.cookie }));
      const child = success(await api.http('/api/pages', 'POST', { parent: parent.id, title: 'Editable child' }, { cookie: f.actor.cookie }));
      success(await api.http(`/api/nodes/${f.target.space}/grants/user/${c.outsider.id}`, 'PUT', { role: 'editor' }, { cookie: f.actor.cookie }));
      success(await api.http(`/api/nodes/${child.id}/grants/user/${c.outsider.id}`, 'PUT', { role: 'editor' }, { cookie: f.actor.cookie }));
      const token = (await pat(api, c.outsider)).token;
      const bytes = Buffer.from('exact child authority');
      const t = { ...f.target, page: child.id };
      const s = await api.begin(token, t, bytes);
      assert.equal(success(await api.http(`/api/nodes/${parent.id}`, 'GET', undefined, { token })).role, 'editor');
      success(await api.http(`/api/nodes/${parent.id}/restriction`, 'PUT', {}, { cookie: f.actor.cookie }));
      assert.equal((await api.http(`/api/pages/${parent.id}`, 'GET', undefined, { token })).status, 404);
      denied(await call(token, TOOLS[0], manifest({ ...f.target, page: parent.id })), 'page_not_found');
      const access = success(await api.http(`/api/nodes/${child.id}`, 'GET', undefined, { token }));
      assert.equal(access.role, 'editor');
      assert.equal(access.can.edit, true);
      assert.equal(success(await api.http(`/api/pages/${child.id}`, 'GET', undefined, { token })).id, child.id);
      assert.equal(result(await call(token, TOOLS[0], s.manifest)).uploadId, s.uploadId);
      assert.equal((await api.get(token, s.uploadId)).nextOffset, 0);
      assert.equal(result(await api.chunk(token, s.uploadId, 0, bytes)).nextOffset, bytes.length);
      const done = await api.complete(token, s.uploadId);
      await api.readback(done.asset, bytes, { cookie: c.outsider.cookie });
    },
    MT14: async () => {
      const f = await fresh(c);
      const bytes = Buffer.from('retained capability');
      const done = await api.upload(f.token, f.target, bytes);
      success(await api.http(`/api/pages/${f.target.page}`, 'DELETE', undefined, { cookie: f.actor.cookie }));

      for (const name of TOOLS.slice(2)) {
        const r = await call(f.token, name, { uploadId: done.uploadId });
        denied(r);
        assert.ok(!r.text.includes(done.asset.url));
      }

      await api.readback(done.asset, bytes, { cookie: f.actor.cookie });
    },
  };
}
