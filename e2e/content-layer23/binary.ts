import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { z } from 'zod';
import * as h from '../content-store/harness.ts';
import { DATA } from '../content-store/stack.ts';
import { test } from './cases.ts';
import * as a from './api.ts';
import * as r from './runtime.ts';

async function treeFile() {
  const f = await h.fixture();
  const mode = await h.c.http(`/api/spaces/${f.spaceId}/asset-mode`, 'PUT', { assetMode: 'repo' }, { cookie: h.manager.cookie });

  if (mode.status === 404)
    throw new h.Parked(
      'B3 tree-file upload contract is missing: retain POST /api/spaces/:space/assets with a returned relative path, or specify its replacement',
    );
  h.c.ok(mode, 'select tree assets');
  const asset = await a.attachment(f.spaceId);
  assert.ok(asset.path, 'tree asset upload must return a relative path');
  const parent = path.posix.dirname((await h.node(f.id)).path);
  const relative = path.posix.relative(parent === '.' ? '' : parent, asset.path);
  await h.replace(f.id, `# Content\n\n![Fixture](${relative})\n`);

  return { ...f, asset, relative };
}

const checks: { id: string; name: string; run: () => Promise<void> }[] = [];

const binary = (id: string, name: string, run: () => Promise<void>) => {
  checks.push({ id, name, run });
  test(id, name, run);
};

for (const ext of ['pdf', 'docx', 'xlsx', 'pptx'])
  binary('B1', `${ext}: page and tree routes return the uploaded bytes from the asset store`, async () => {
    const f = await a.filePage(ext);
    await a.exact(f);
    await a.stored(f.bytes);
    h.note(`${ext}: both HTTP routes match ${f.bytes.length} uploaded bytes; ${r.backend} sha256=${f.sha}`);
  });

binary('B2', 'same-extension and changed-extension replacements keep history, restore bytes and relink', async () => {
  const f = await a.filePage();
  const link = await h.fixture('doc', f.space);
  await h.replace(link.id, `# Content\n\n[Binary](${f.path})\n`);
  const initial = h.c.ok(await h.c.http(h.routes.history(f.id), 'GET', undefined, { cookie: h.manager.cookie }), 'binary history');
  const history = z.array(z.object({ rev: z.number().int() })).safeParse(initial.history);
  assert.ok(history.success, 'binary history uses numeric revisions');

  if (!history.data.length) throw new h.Prerequisite('binary creation has no earlier revision to restore');
  const old = history.data[0].rev;
  const same = await a.document('pdf');
  const different = await a.document('docx');
  let current = { ...f };

  for (const [ext, bytes] of [
    ['pdf', same],
    ['docx', different],
  ] satisfies [string, Buffer][]) {
    const response = await a.upload(`/api/pages/${f.id}/file`, `replacement.${ext}`, bytes);
    assert.equal(response.status, 200, 'binary replace');
    const meta = a.pageMeta.safeParse(response.value);
    assert.ok(meta.success, 'replace returns metadata');
    current = { ...current, ...meta.data, bytes };
    await a.exact(current);
  }

  assert.notEqual(current.path, f.path);
  const body = await h.read(link.id);
  assert.ok(body.includes(current.path), 'extension change did not relink the source page');
  assert.ok(!body.includes(`](${f.path})`), 'old extension remains in a link');
  const after = h.c.ok(await h.c.http(h.routes.history(f.id), 'GET', undefined, { cookie: h.manager.cookie }), 'replacement history');
  const revisions = z.array(z.object({ rev: z.number().int() })).safeParse(after.history);
  assert.ok(revisions.success);
  assert.ok(revisions.data.length >= history.data.length + 2, 'each replace must keep its earlier version');
  assert.ok(revisions.data.some((v) => v.rev === old));
  h.c.ok(await h.c.http(h.routes.restore(f.id, old), 'POST', {}, { cookie: h.manager.cookie }), 'restore earlier binary version');
  const restored = a.pageMeta.safeParse(await h.get(f.id));
  assert.ok(restored.success);
  await a.exact({ ...restored.data, bytes: f.bytes });

  for (const bytes of [f.bytes, same, different]) await a.stored(bytes);
});

binary('B3', 'a document relative image survives read, export and share', async () => {
  const f = await treeFile();
  assert.ok((await h.read(f.id)).includes(f.relative));
  const token = await a.share(f.id);

  for (const [url, cookie] of [
    [f.asset.url, h.manager.cookie],
    [`${f.asset.url}?share=${encodeURIComponent(token)}`, undefined],
  ] satisfies [string, string | undefined][]) {
    const response = await a.raw(url, cookie);
    assert.equal(response.status, 200);
    assert.deepEqual(response.bytes, f.asset.bytes);
  }

  const exported = await a.zip(f.spaceId);
  assert.equal(exported.status, 200);
  const archive = await JSZip.loadAsync(exported.bytes);
  const file = Object.values(archive.files).find((file) => !file.dir && file.name.endsWith(f.asset.path!));
  assert.ok(file, 'export omits the relative tree image');
  assert.deepEqual(await file.async('nodebuffer'), f.asset.bytes);
  const shared = await a.raw(`/api/share/${token}`);
  assert.equal(shared.status, 200);
  assert.ok(shared.bytes.toString().includes(f.relative) || shared.bytes.toString().includes(f.asset.path!));
  await a.stored(f.asset.bytes);
});

for (const kind of ['file-page', 'tree-file'] as const)
  binary('B4', `${kind}: hidden bytes stay hidden through files, unrelated share, public site, export and MCP`, async () => {
    const tree = kind === 'tree-file' ? await treeFile() : undefined;
    const f = tree ? { id: tree.id, space: tree.spaceId, path: (await h.node(tree.id)).path, bytes: tree.asset.bytes } : await a.filePage();
    const url = tree ? tree.asset.url : a.fileUrl(f.space, f.path);
    const control = await a.raw(url, h.viewer.cookie);
    assert.equal(control.status, 200);
    assert.deepEqual(control.bytes, f.bytes);
    h.c.ok(
      await h.c.http(`/api/users/${h.viewer.id}`, 'PATCH', { isAdmin: true }, { cookie: h.manager.cookie }),
      'export control makes viewer an instance admin with an explicit space grant',
    );
    assert.equal((await a.zip(f.space, h.viewer.cookie)).status, 200, 'authorized export control before restriction');

    if (!tree) assert.ok(!(await h.callTool('sotai_read_page', { id: f.id })).isError, 'authorized MCP binary read control');
    const publicDoc = await h.fixture();
    h.c.ok(await h.c.http(`/api/nodes/${publicDoc.spaceId}/publication`, 'PUT', {}, { cookie: h.manager.cookie }), 'publish unrelated space');
    assert.equal((await a.raw(`/api/public/spaces/${publicDoc.spaceId}/pages/${publicDoc.id}`)).status, 200, 'unrelated public page control');
    const token = await a.share(publicDoc.id);
    assert.equal((await a.raw(`/api/share/${token}`)).status, 200, 'unrelated share control');
    await h.c.restrict(h.manager.cookie, f.id);

    for (const [route, cookie] of [
      [url, h.viewer.cookie],
      [`${url}?share=${encodeURIComponent(token)}`, undefined],
      [url, undefined],
      [`/api/public/spaces/${publicDoc.spaceId}/pages/${f.id}`, undefined],
      [`/api/pages/${f.id}/export.md`, h.viewer.cookie],
    ] satisfies [string, string | undefined][]) {
      const response = await a.raw(route, cookie);
      assert.ok(response.status === 401 || response.status === 403 || response.status === 404, `hidden bytes returned HTTP ${response.status}`);
      assert.ok(!response.bytes.equals(f.bytes));
    }

    const exportResponse = await a.zip(f.space, h.viewer.cookie);
    assert.ok(exportResponse.status >= 400 && exportResponse.status < 500, 'hidden space export succeeded');
    const mcp = await h.callTool('sotai_read_page', { id: f.id });
    assert.equal(mcp.isError, true, 'MCP exposed a restricted page');
    h.note('Authorized byte control passed before restriction; unrelated share/public controls passed; all forbidden surfaces rejected');
  });

binary('B5', 'a deferred Postgres failure cannot publish a binary reference', async () => {
  const space = await h.c.space(h.manager.cookie, 'Commit failure');
  const bytes = await a.document();
  const name = `${h.stamp('failed-commit')}.pdf`;
  await h.sql("CREATE FUNCTION gate_reject_binary() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'gate deferred commit failure'; END $$");
  await h.sql(
    `CREATE CONSTRAINT TRIGGER gate_reject_binary AFTER INSERT ON ${h.schema.nodes} DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (NEW.type='page') EXECUTE FUNCTION gate_reject_binary()`,
  );

  try {
    const response = await a.upload(`/api/spaces/${space}/file`, name, bytes);
    assert.ok(response.status >= 400, 'commit fault did not reject the upload');
    assert.deepEqual(await a.referencedRows(name), [], 'failed transaction left a row that references the upload');
    assert.deepEqual(await a.referencedRows(a.hash(bytes)), [], 'failed transaction left a blob reference');
    const tree = h.c.ok(await h.c.http(`/api/spaces/${space}/tree`, 'GET', undefined, { cookie: h.manager.cookie }), 'tree after failed commit');
    assert.ok(!JSON.stringify(tree).includes(name));
  } finally {
    await h.sql(`DROP TRIGGER gate_reject_binary ON ${h.schema.nodes}`);
    await h.sql('DROP FUNCTION gate_reject_binary()');
  }

  const control = await a.filePage('pdf', space);
  await a.exact(control);
  h.note('A real deferred constraint rejected COMMIT; the same upload route succeeded after the fault was removed; orphan blobs are permitted');
});

binary('B5', 'a rejected blob write cannot leave any upload row', async () => {
  const space = await h.c.space(h.manager.cookie, 'Blob failure');
  const bytes = await a.document();
  const name = `${h.stamp('failed-blob')}.pdf`;
  let originalMode: number | undefined;
  const assets = path.join(DATA, 'assets');

  if (r.backend === 's3') await r.denyPuts(true);
  else {
    fs.mkdirSync(assets, { recursive: true });
    originalMode = fs.statSync(assets).mode;
    fs.chmodSync(assets, 0o555);
  }

  try {
    const response = await a.upload(`/api/spaces/${space}/file`, name, bytes);
    assert.ok(response.status >= 400, 'blob fault did not reject the upload');
    assert.deepEqual(await a.referencedRows(name), [], 'blob failure left a row');
    assert.deepEqual(await a.referencedRows(a.hash(bytes)), [], 'blob failure left a hash reference');
  } finally {
    if (r.backend === 's3') await r.denyPuts(false);
    else {
      assert.ok(originalMode !== undefined);
      fs.chmodSync(assets, originalMode);
    }
  }

  const control = await a.filePage('pdf', space);
  await a.exact(control);
  await a.stored(control.bytes);
});

binary('B6', 'purge keeps bytes shared by another page, earlier version and attachment URL', async () => {
  const bytes = await a.document();
  const first = await a.filePage('pdf', undefined, '', bytes);
  const second = await a.filePage('pdf', first.space, '', bytes);
  const attached = await a.attachment(first.space, bytes, 'shared.pdf');
  const replaced = await a.upload(`/api/pages/${second.id}/file`, 'later.pdf', await a.document());
  assert.equal(replaced.status, 200);
  const third = await a.filePage('pdf', first.space, '', bytes);
  const trash = await h.deleted(first.id);
  h.c.ok(await h.c.http(`/api/trash/${trash}`, 'DELETE', undefined, { cookie: h.manager.cookie }), 'purge one binary page');
  await a.exact(third);
  const response = await a.raw(attached.url);
  assert.equal(response.status, 200);
  assert.deepEqual(response.bytes, bytes);
  await a.stored(bytes);
  const history = h.c.ok(await h.c.http(h.routes.history(second.id), 'GET', undefined, { cookie: h.manager.cookie }), 'surviving earlier binary version');
  const versions = z.array(z.object({ rev: z.number().int() })).safeParse(history.history);
  assert.ok(versions.success && versions.data.length >= 2, 'replacement must retain earlier version after another page is purged');
  const old = versions.data.at(-1);
  assert.ok(old);
  h.c.ok(await h.c.http(h.routes.restore(second.id, old.rev), 'POST', {}, { cookie: h.manager.cookie }), 'restore retained shared blob');
  await a.exact({ ...second, bytes });
});

for (const [name, bytes, type, inline, sandbox] of [
  ['raster.html', a.png, 'image/png', true, false],
  ['diagram.png', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><text>Fixture</text></svg>'), 'image/svg+xml', true, true],
  ['active.png', Buffer.from('<!doctype html><script>/* fixture */</script>'), 'application/octet-stream', false, true],
] satisfies [string, Buffer, string, boolean, boolean][])
  binary('B7', `${name}: anonymous capability URL uses byte-derived headers`, async () => {
    const space = await h.c.space(h.manager.cookie, 'Attachment capability');
    const asset = await a.attachment(space, bytes, name);
    assert.match(asset.url, /^\/a\/[a-f0-9]{64}\//);
    const response = await a.raw(asset.url);
    assert.equal(response.status, 200);
    assert.deepEqual(response.bytes, bytes);
    assert.equal(response.headers.get('content-type')?.split(';')[0], type);
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.match(response.headers.get('content-disposition') ?? '', inline ? /^inline/ : /^attachment/);
    const csp = response.headers.get('content-security-policy');

    if (sandbox) {
      assert.match(csp ?? '', /(?:^|;)\s*sandbox(?:;|$)/);
      assert.ok(!csp?.includes('allow-same-origin'));
    } else assert.equal(csp, null);
    await a.stored(bytes);
  });

for (const check of checks) test('B8', `local ${check.id}: ${check.name}`, check.run);

test('B9', 'file: move, rename, duplicate, copy, trash and restore preserve blob bytes', async () => {
  const space = await h.c.space(h.manager.cookie, 'Binary operations');
  const destination = await h.c.folder(h.manager.cookie, space, 'Destination');
  const f = await a.filePage('pdf', space);
  const beforeKeys = await r.inventory();

  for (const [action, body] of [
    ['move', { toParentPath: (await h.node(destination)).path }],
    ['slug', { slug: h.stamp('binary-renamed') }],
    ['duplicate', {}],
    ['copy', { toSpace: space, toParentPath: '', includeChildren: true }],
  ] satisfies [string, object][]) {
    const answer = h.c.ok(await h.c.http(`/api/pages/${f.id}/${action}`, 'POST', body, { cookie: h.manager.cookie }), `binary ${action}`);

    if (action === 'duplicate' || action === 'copy') {
      const id = z.string().parse(answer.id);
      await a.exact({ ...f, id, path: (await h.node(id)).path });
    }

    await a.exact({ ...f, path: (await h.node(f.id)).path });
    assert.deepEqual(await r.inventory(), beforeKeys, `${action} moved or rewrote a blob`);
  }

  const restored = await h.restoreTrash(await h.deleted(f.id));
  const id = z.string().parse(restored.pageId);
  await a.exact({ ...f, id, path: (await h.node(id)).path });

  const remaining = z
    .array(z.object({ id: z.string(), path: z.string() }))
    .parse((await h.sql(`SELECT id,path FROM ${h.schema.nodes} WHERE space=$1 AND type='page' AND NOT deleted`, [space])).rows);

  assert.equal(remaining.length, 3, 'trash/restore lost a duplicate or copy');

  for (const page of remaining) await a.exact({ ...f, ...page });
  assert.deepEqual(await r.inventory(), beforeKeys, 'trash/restore moved or rewrote a blob');
  await a.stored(f.bytes);
});

test('B9', 'parent page: move, rename, trash and restore retain binary children and relative tree files', async () => {
  const parent = await h.fixture();
  let root = parent.id;
  // The public tree upload puts images under assets/. This parent owns that subtree.
  h.c.ok(await h.c.http(`/api/pages/${root}/slug`, 'POST', { slug: 'assets' }, { cookie: h.manager.cookie }), 'name parent of the upload subtree');
  h.c.ok(await h.c.http(`/api/spaces/${parent.spaceId}/asset-mode`, 'PUT', { assetMode: 'repo' }, { cookie: h.manager.cookie }), 'select tree assets');
  const asset = await a.attachment(parent.spaceId);
  assert.ok(asset.path?.startsWith('assets/'), 'tree upload belongs to the parent subtree');
  await h.replace(root, `# Binary parent\n\n![Fixture](${asset.path})\n`);
  const f = await a.filePage('pdf', parent.spaceId);
  h.c.ok(await h.c.http(`/api/pages/${f.id}/move`, 'POST', { toParentPath: 'assets' }, { cookie: h.manager.cookie }), 'put file page under the parent');
  const destination = await h.c.folder(h.manager.cookie, parent.spaceId, 'Destination');
  const beforeKeys = await r.inventory();

  async function check() {
    const parentPath = (await h.node(root)).path;
    const childDir = parentPath.replace(/\.md$/, '');

    const rows = z
      .array(z.object({ id: z.string(), path: z.string() }))
      .parse(
        (
          await h.sql(`SELECT id,path FROM ${h.schema.nodes} WHERE space=$1 AND type='page' AND NOT deleted AND path LIKE $2`, [
            parent.spaceId,
            `${childDir}/%`,
          ])
        ).rows,
      );

    assert.equal(rows.length, 1, 'parent lost its file-page child');
    await a.exact({ ...f, ...rows[0] });
    const imagePath = `${childDir}/${path.posix.basename(asset.path!)}`;
    const response = await a.raw(a.fileUrl(parent.spaceId, imagePath), h.manager.cookie);
    assert.equal(response.status, 200, 'parent lost its tree file');
    assert.deepEqual(response.bytes, asset.bytes);
    const markdown = await h.read(root);
    const link = /!\[Fixture\]\(([^)]+)\)/.exec(markdown);
    assert.ok(link, 'parent lost its relative image link');
    assert.equal(
      path.posix.normalize(path.posix.join(path.posix.dirname(parentPath), link[1])),
      imagePath,
      'relative image link no longer resolves into the subtree',
    );
    assert.deepEqual(await r.inventory(), beforeKeys, 'parent operation moved or rewrote a blob');
  }

  await check();

  for (const [action, body] of [
    ['move', { toParentPath: (await h.node(destination)).path }],
    ['slug', { slug: h.stamp('renamed-parent') }],
  ] satisfies [string, object][]) {
    h.c.ok(await h.c.http(`/api/pages/${root}/${action}`, 'POST', body, { cookie: h.manager.cookie }), `parent ${action}`);
    await check();
    h.note(`parent ${action}: child bytes and relative tree file retained`);
  }

  const trash = await h.deleted(root);
  assert.deepEqual(await r.inventory(), beforeKeys, 'delete moved a blob');
  root = z.string().parse((await h.restoreTrash(trash)).pageId);
  await check();
  await a.stored(f.bytes);
  await a.stored(asset.bytes);
});
