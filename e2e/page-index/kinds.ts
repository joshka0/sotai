// Pages of every kind, and the index oracle for the kinds that are not documents. A table, form, board, base,
// PDF and Office page have a title (and, for a table and a form, search text); they have no headings, blocks or tags.

import assert from 'node:assert/strict';
import JSZip from 'jszip';
import { type World, type PageRef, token } from './client.ts';
import { docBody } from './fixtures.ts';
import { parseStored } from './oracle.ts';

export type Kind = 'doc' | 'board' | 'table' | 'form' | 'base' | 'pdf' | 'office';

export const KINDS: Kind[] = ['doc', 'board', 'table', 'form', 'base', 'pdf', 'office'];

export type KindPage = PageRef & { kind: Kind; t: string };

const PDF = (t: string) => Buffer.from(`%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Count 1/Kids[3 0 R]>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\n% ${t}\ntrailer<</Root 1 0 R/Size 4>>\n%%EOF\n`);

async function docx(t: string) {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>');
  zip.file('_rels/.rels', '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/document.xml', `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Memorandum ${t}</w:t></w:r></w:p></w:body></w:document>`);

  return zip.generateAsync({ type: 'nodebuffer' });
}

/** A page of the kind with a unique token in its title (`Label <t>`), so one search word finds it. */
export async function makeKind(w: World, space: { slug: string }, kind: Kind, label: string): Promise<KindPage> {
  const t = token();
  const title = `${label} ${t}`;

  const file = async (name: string, bytes: Buffer, type: string): Promise<PageRef> => {
    const form = new FormData();
    form.set("file", new Blob([new Uint8Array(bytes)], { type }), name);
    form.set('parentPath', '');
    const response = await fetch(new URL(`/api/spaces/${space.slug}/file`, w.base), { method: 'POST', headers: { Origin: w.base, Cookie: w.admin.cookie }, body: form });
    const text = await response.text();
    assert.equal(response.status, 201, `upload ${name} answered ${response.status} ${text.slice(0, 200)}`);

    return w.refOf(JSON.parse(text), space.slug);
  };

  let ref: PageRef;

  if (kind === 'doc') ref = await w.create(space, title, docBody(t));
  else if (kind === 'board') ref = await w.create(space, title, undefined, { kind: 'board' });
  else if (kind === 'table' || kind === 'form') {
    const table = await w.create(space, kind === 'form' ? `${title} source` : title, undefined, { kind: 'table', columns: [{ id: 'item', name: 'Item', type: 'text' }] });
    w.ok(await w.setup(`/api/tables/${table.id}/rows`, 'POST', { rows: [{ item: `Row zq${t}` }] }), 'insert row');

    if (kind === 'table') ref = table;
    else {
      ref = w.refOf(w.ok(await w.setup(`/api/pages/${table.id}/create-form`, 'POST', {}), 'create form'), space.slug);
      w.ok(await w.setup(`/api/pages/${ref.id}/rename`, 'POST', { title }), 'title the form');
    }
  } else if (kind === 'base') ref = await w.create(space, title, undefined, { kind: 'base', base: 'views:\n  - type: table\n    name: Everything\n' });
  else if (kind === 'pdf') ref = await file(`${title}.pdf`, PDF(t), 'application/pdf');
  else ref = await file(`${title}.docx`, await docx(t), 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');

  return { ...ref, kind, t };
}

/** The title the index must show for the committed body (psql) of a page of this kind. */
export async function titleOf(w: World, page: { id: string; kind: Kind; path?: string }): Promise<string> {
  const row = await w.content(page.id);
  const body = row.body;

  switch (page.kind) {
    case 'doc': case 'table': return parseStored(body).title ?? '';
    case 'form': return String((parseStored(body).frontMatter as any).title ?? '');
    case 'board': return Buffer.from(/<!--\s*sotai-title:\s*([A-Za-z0-9+/=]*)\s*-->/.exec(body)?.[1] ?? '', 'base64').toString('utf8');
    case 'base': return row.path.split('/').at(-1)!.replace(/\.base$/i, '');
    default: return row.path.split('/').at(-1)!; // a PDF or Office page is titled by its file name
  }
}

/** Differences between the index and the committed body for any kind; documents use the full oracle. */
export async function kindMismatches(w: World, page: { id: string; kind: Kind }, o: { found?: string[]; absent?: string[]; clean?: boolean } = {}): Promise<string[]> {
  const expected = await titleOf(w, page);
  const out: string[] = [];
  const metaWire = await w.meta(page.id);

  if (metaWire.status !== 200) return [`GET meta answered ${metaWire.status}`];

  if (metaWire.body.title !== expected) out.push(`meta title "${metaWire.body.title}" != "${expected}"`);
  const node = (await w.tree(metaWire.body.space)).find((n) => n.id === page.id);

  if (!node) out.push('page missing from the tree');
  else if (node.title !== expected) out.push(`tree title "${node.title}" != "${expected}"`);

  for (const word of o.found ?? []) if (!(await w.search(word, metaWire.body.space)).some((h) => h.id === page.id)) out.push(`search for "${word}" does not find the page`);

  for (const word of o.absent ?? []) if ((await w.search(word, metaWire.body.space)).some((h) => h.id === page.id)) out.push(`search for earlier word "${word}" still finds the page`);

  if (o.clean) {
    if (!(await w.isClean(page.id))) out.push('page is not clean');
    const doc = await w.doc(page.id);
    const content = await w.content(page.id);

    if (new Date(doc.body.updatedAt).getTime() !== content.updated_at.getTime()) out.push(`updatedAt ${doc.body.updatedAt} != page_content.updated_at ${content.updated_at.toISOString()}`);
  }

  return out;
}

export async function kindConverges(w: World, page: { id: string; kind: Kind }, o: Parameters<typeof kindMismatches>[2] = {}, ms = 90_000, label = page.id) {
  const deadline = Date.now() + ms;
  let last: string[] = [];

  while (Date.now() < deadline) {
    last = await kindMismatches(w, page, o);

    if (last.length === 0) return;
    await new Promise((r) => setTimeout(r, 250));
  }

  assert.fail(`${label}: the index does not match its content ${ms} ms after the last write: ${last.join('; ')}`);
}
