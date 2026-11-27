import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import JSZip from 'jszip';
import { z } from 'zod';
import * as h from '../content-store/harness.ts';
import * as r from './runtime.ts';

export const hash = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

export const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

export async function document(ext = 'pdf', token = h.stamp('binary')) {
  if (ext === 'pdf') return Buffer.from(`%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n% ${token}\n%%EOF\n`);
  const zip = new JSZip();
  const part = ext === 'docx' ? 'word/document.xml' : ext === 'xlsx' ? 'xl/workbook.xml' : 'ppt/presentation.xml';
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>',
  );
  zip.file(
    '_rels/.rels',
    `<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="${part}"/></Relationships>`,
  );
  zip.file(
    part,
    ext === 'docx'
      ? `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${token}</w:t></w:r></w:p></w:body></w:document>`
      : ext === 'xlsx'
        ? '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheets/></workbook>'
        : '<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"/>',
  );
  zip.file('fixture.txt', token);

  return zip.generateAsync({ type: 'nodebuffer' });
}

export async function raw(route: string, cookie?: string, init: RequestInit = {}) {
  const response = await fetch(new URL(route, h.stack.base), {
    ...init,
    headers: { ...(cookie ? { Cookie: cookie } : {}), ...init.headers },
    signal: AbortSignal.timeout(30_000),
  });

  const bytes = Buffer.from(await response.arrayBuffer());

  return { status: response.status, headers: response.headers, bytes };
}

export async function upload(route: string, name: string, bytes: Buffer, fields: Record<string, string> = {}) {
  const form = new FormData();

  for (const [key, value] of Object.entries(fields)) form.append(key, value);
  form.append('file', new Blob([new Uint8Array(bytes)], { type: 'application/octet-stream' }), name);
  const response = await raw(route, h.manager.cookie, { method: 'POST', body: form });
  let value: unknown;

  try {
    value = JSON.parse(response.bytes.toString());
  } catch {
    value = null;
  }

  return { ...response, value };
}

export const pageMeta = z.object({ id: z.string(), path: z.string(), space: z.string() }).passthrough();

export async function filePage(ext = 'pdf', spaceId?: string, parentPath = '', bytes?: Buffer) {
  const space = spaceId ?? (await h.c.space(h.manager.cookie, 'Binary gate'));
  await h.c.grant(h.manager.cookie, space, `user/${h.viewer.id}`, 'viewer');
  await h.c.grant(h.manager.cookie, space, `user/${h.editor.id}`, 'editor');
  const source = bytes ?? (await document(ext));
  const name = `${h.stamp('binary')}.${ext}`;
  const result = await upload(`/api/spaces/${space}/file`, name, source, { parentPath });
  assert.equal(result.status, 201, `file upload returned ${result.status}: ${result.bytes.toString().slice(0, 200)}`);
  const parsed = pageMeta.safeParse(result.value);
  assert.ok(parsed.success, 'file upload must return page id, space and path');

  return { ...parsed.data, bytes: source, sha: hash(source), name };
}

export function fileUrl(space: string, file: string) {
  return `/files/${encodeURIComponent(space)}/${file.split('/').map(encodeURIComponent).join('/')}`;
}

export async function exact(f: { id: string; space: string; path: string; bytes: Buffer }, cookie = h.manager.cookie) {
  for (const route of [`/api/pages/${f.id}/file`, fileUrl(f.space, f.path)]) {
    const response = await raw(route, cookie);
    assert.equal(response.status, 200, route);
    assert.deepEqual(response.bytes, f.bytes, `${route} changed binary bytes`);
  }
}

export async function stored(bytes: Buffer) {
  const key = hash(bytes);
  const value = await r.blob(key);
  assert.ok(value, `the ${r.backend} asset store has no blob for ${key}`);
  assert.deepEqual(value, bytes, 'asset store changed uploaded bytes');
}

export async function attachment(space: string, bytes: Buffer = png, name = `${h.stamp('image')}.png`) {
  const response = await upload(`/api/spaces/${space}/assets`, name, bytes);
  assert.equal(response.status, 201, 'attachment upload');
  const parsed = z.object({ url: z.string(), path: z.string().optional() }).safeParse(response.value);
  assert.ok(parsed.success, 'attachment returns url');

  return { ...parsed.data, bytes, sha: hash(bytes), name };
}

export async function share(id: string) {
  return (await h.c.link(h.manager.cookie, id)).token;
}

export async function zip(space: string, cookie = h.manager.cookie) {
  return raw(`/api/admin/spaces/${space}/export.zip`, cookie);
}

export async function referencedRows(needle: string) {
  const tables = z.array(z.object({ tablename: z.string() })).parse((await h.sql("SELECT tablename FROM pg_tables WHERE schemaname='public'")).rows);
  const found: string[] = [];

  for (const { tablename } of tables) {
    assert.match(tablename, /^[a-zA-Z0-9_]+$/);
    const result = await h.sql(`SELECT count(*)::int AS count FROM "${tablename}" t WHERE to_jsonb(t)::text LIKE $1`, [`%${needle}%`]);

    if (z.object({ count: z.number() }).parse(result.rows[0]).count > 0) found.push(tablename);
  }

  return found.sort();
}
