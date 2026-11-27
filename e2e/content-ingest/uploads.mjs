import assert from 'node:assert/strict';
import { z } from 'zod';
import { PNG, file, zip } from './fixtures.mjs';
import { Prerequisite, sha } from './api.mjs';

const success = z
  .object({
    sha256: z.string().regex(/^[a-f0-9]{64}$/),
    size: z.number().int(),
    filename: z.string(),
    contentType: z.string(),
    insertion: z.enum(['image', 'link']),
    url: z.string(),
    path: z.string().optional(),
  })
  .strict();

export function uploadCases(c, test) {
  const { api } = c;
  let available;

  async function requireResponse() {
    if (available === undefined) {
      const r = await api.upload(c.admin, c.space, c.page.id, PNG, 'probe.png');
      assert.equal(r.status, 201);
      const parsed = success.safeParse(JSON.parse(r.text));
      available = parsed.success;
      c.save('upload-prerequisite.json', { status: r.status, body: JSON.parse(r.text), schemaMatches: available });
    }

    if (!available) throw new Prerequisite('shared committed upload response is absent; see upload-prerequisite.json');
  }

  c.requireUpload = requireResponse;

  const add = (id, covers, name, run) =>
    test(id, covers, name, async () => {
      await requireResponse();
      await run();
    });

  add('U01', ['U01', 'U02'], 'decoded attachment boundary is inclusive at 50 MiB', async () => {
    for (const size of [50 * 1024 * 1024 - 1, 50 * 1024 * 1024, 50 * 1024 * 1024 + 1]) {
      const r = await api.upload(c.admin, c.space, c.page.id, Buffer.alloc(size, 0x61), `limit-${size}.bin`);
      assert.equal(r.status, size <= 50 * 1024 * 1024 ? 201 : 413);

      if (r.status === 201) assert.equal(success.parse(JSON.parse(r.text)).size, size);
    }
  });

  for (const [label, bytes, name, insertion] of [
    ['empty', Buffer.alloc(0), 'empty.bin', 'link'],
    ['png', PNG, 'dot.png', 'image'],
    ['html', Buffer.from('<script>globalThis.assetExecuted=true</script>'), 'fake.png', 'link'],
    ['zip', zip([file('../escape.md', '# Escape')]), 'notes.zip', 'link'],
  ])
    add(`U04.${label}`, ['U04', 'U05', 'U08', 'I34', 'R08'], `${label} upload has safe serving and exact byte readback`, async () => {
      const r = await api.upload(c.admin, c.space, c.page.id, bytes, name);
      assert.equal(r.status, 201);
      const value = success.parse(JSON.parse(r.text));
      assert.equal(value.sha256, sha(bytes));
      assert.equal(value.size, bytes.length);
      assert.equal(value.insertion, insertion);
      const read = await api.raw(value.url);
      assert.equal(read.status, 200);
      assert.deepEqual(read.bytes, bytes);
      assert.equal(read.headers.get('x-content-type-options'), 'nosniff');

      if (label === 'html') assert.match(read.headers.get('content-disposition'), /^attachment/);
    });
  add('U10', ['U10', 'U11'], 'filename normalization cannot escape paths, headers or Markdown labels', async () => {
    const r = await api.upload(c.admin, c.space, c.page.id, Buffer.from('filename bytes'), '../x[y](z)\r\n.bin');
    assert.equal(r.status, 201);
    const value = success.parse(JSON.parse(r.text));
    assert.ok(!/[\r\n/\\]/.test(value.filename));
    assert.ok(value.url.startsWith(`/a/${sha('filename bytes')}/`));
    assert.deepEqual((await api.raw(value.url)).bytes, Buffer.from('filename bytes'));
  });
  add('U13', ['U13', 'U14', 'U19', 'A20'], 'equal-byte concurrent uploads return one immutable object with safe stored policy', async () => {
    const bytes = Buffer.from('same content for concurrent upload');
    const results = await Promise.all(['first.bin', 'second.png'].map((name) => api.upload(c.admin, c.space, c.page.id, bytes, name)));

    const values = results.map((r) => {
      assert.equal(r.status, 201);

      return success.parse(JSON.parse(r.text));
    });

    assert.equal(values[0].sha256, values[1].sha256);
    assert.equal(values[0].contentType, values[1].contentType);

    for (const value of values) assert.deepEqual((await api.raw(value.url)).bytes, bytes);
    assert.equal(Number(c.stack.sql(`SELECT count(*) FROM assets WHERE sha256='${sha(bytes)}'`)), 1);
  });
  add('U15', ['U15', 'U23'], 'tree mode keeps distinct same-name files and binary identity', async () => {
    const space = await api.space(c.admin, 'Tree assets');
    const page = await api.create(c.admin, space, 'Tree note', '# Tree note');
    await api.json(`/api/spaces/${space}/asset-mode`, c.admin, 'PUT', { assetMode: 'repo' });
    const results = await Promise.all(['first', 'second'].map((b) => api.upload(c.admin, space, page.id, Buffer.from(b), 'same.bin')));
    const values = results.map((r) => success.parse(JSON.parse(r.text)));
    assert.notEqual(values[0].path, values[1].path);

    for (const [i, v] of values.entries()) assert.deepEqual((await api.raw(v.url, { actor: c.admin })).bytes, Buffer.from(i === 0 ? 'first' : 'second'));
  });
  add('A21', ['A21', 'U20', 'U21', 'R05'], 'page restriction and deletion do not revoke a known capability attachment', async () => {
    const p = await api.create(c.admin, c.space, 'Retained', '# Retained');
    const bytes = Buffer.from('retained capability');
    const value = success.parse(JSON.parse((await api.upload(c.admin, c.space, p.id, bytes, 'retained.bin')).text));
    await api.json(`/api/nodes/${p.id}/restriction`, c.admin, 'PUT');
    await api.json(`/api/nodes/${p.id}`, c.admin, 'DELETE');
    assert.deepEqual((await api.raw(value.url)).bytes, bytes);
  });
}
