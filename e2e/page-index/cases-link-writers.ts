// FAILURES.md item 18: links converge, with no save of the source page, after the writers of the space generation
// (R3): an import batch, an attachment upload, a space appearance asset. A space created and deleted is item 17.
// The gate has no API to move or delete one attachment file, so those two steps of the item are not expressed.

import assert from 'node:assert/strict';
import { type World, token, until } from './client.ts';
import { type Case } from './evidence.ts';
import { docBody } from './fixtures.ts';
import type { ExpectedLink } from './oracle.ts';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

export function linkWriterCases(w: World): Case[] {
  /** The kind a link to a space file must have right now: the space_files table decides. */
  const assetKind = async (slug: string, filePath: string) =>
    (await w.sql('SELECT 1 FROM space_files WHERE space_slug = $1 AND path = $2', [slug, filePath])).length > 0 ? 'asset' : 'unresolved';

  return [
    {
      id: 'P18',
      name: 'P18_links_converge_without_a_save_after_an_import_batch_an_attachment_upload_and_an_appearance_asset',
      run: async () => {
        const space = await w.space('Generations');
        const t = token();
        const importedStem = `Imported target ${t}`;
        const b = await w.create(space, 'Generation source');
        await w.save(b.id, docBody(t, { links: [`[[${importedStem}]]`, '![diagram](assets/diagram.png)', '[logo](.folio/assets/logo.svg)'] }));

        const links = async (importedId: string | null): Promise<ExpectedLink[]> => [
          { linkPath: importedStem, kind: importedId ? 'page' : 'unresolved', targetPageId: importedId },
          { linkPath: 'assets/diagram.png', kind: await assetKind(space.slug, 'assets/diagram.png') },
          { linkPath: '.folio/assets/logo.svg', kind: await assetKind(space.slug, '.folio/assets/logo.svg') },
        ];

        await w.converges(b.id, { links: await links(null) }, 90_000, 'start');
        const rev = (await w.content(b.id)).rev;
        // an import batch adds the target page
        const text = `# ${importedStem}\n\nImported paragraph zq${t}.\n`;

        const manifest = {
          kind: 'folder',
          name: 'batch',
          targetSpace: space.slug,
          targetPath: '',
          retryKey: `gate-${t}`,
          files: [{ field: 'file1', path: `${importedStem}.md`, size: Buffer.byteLength(text) }],
        };

        const form = new FormData();
        form.set('manifest', JSON.stringify(manifest));
        form.set('file1', new Blob([text], { type: 'text/markdown' }), 'file1');

        const started = await fetch(new URL('/api/import/markdown', w.base), {
          method: 'POST',
          headers: { Origin: w.base, Cookie: w.admin.cookie },
          body: form,
          signal: AbortSignal.timeout(60_000),
        });

        assert.ok(started.status === 200 || started.status === 201, `import start answered ${started.status} ${(await started.text()).slice(0, 200)}`);
        let importedId: string | null = null;
        await until(
          async () => {
            importedId = (await w.tree(space.slug)).find((n) => n.title === importedStem)?.id ?? null;

            return importedId !== null;
          },
          60_000,
          'the import creates the target page',
        );
        w.note('import', { importedId });
        await w.converges(b.id, { links: await links(importedId) }, 90_000, 'after the import batch');
        // an attachment is uploaded (files mode: the file lands in space_files)
        w.ok(await w.setup(`/api/spaces/${space.slug}/asset-mode`, 'PUT', { assetMode: 'repo' }), 'asset mode');
        const upload = new FormData();
        upload.set('file', new Blob([PNG], { type: 'image/png' }), 'diagram.png');

        const uploaded = await fetch(new URL(`/api/spaces/${space.slug}/assets`, w.base), {
          method: 'POST',
          headers: { Origin: w.base, Cookie: w.admin.cookie },
          body: upload,
        });

        assert.equal(uploaded.status, 201, `upload answered ${uploaded.status}`);
        assert.equal(await assetKind(space.slug, 'assets/diagram.png'), 'asset', 'the upload wrote the space file');
        await w.converges(b.id, { links: await links(importedId) }, 90_000, 'after the attachment upload');

        // a space appearance asset that the page links to is added, replaced, removed
        const put = async (query: string) => {
          const wire = await fetch(new URL(`/api/spaces/${space.slug}/appearance/assets?name=logo.svg${query}`, w.base), {
            method: 'POST',
            headers: { Origin: w.base, Cookie: w.admin.cookie, 'Content-Type': 'image/svg+xml' },
            body: `<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"><title>${token()}</title></svg>`,
          });

          assert.equal(wire.status, 201, `appearance asset answered ${wire.status}`);
        };

        await put('');
        assert.equal(await assetKind(space.slug, '.folio/assets/logo.svg'), 'asset', 'the appearance asset is a space file');
        await w.converges(b.id, { links: await links(importedId) }, 90_000, 'after the appearance asset is added');
        await put('&replace=1');
        await w.converges(b.id, { links: await links(importedId) }, 90_000, 'after the appearance asset is replaced');
        w.ok(await w.http(`/api/spaces/${space.slug}/appearance/assets/logo.svg`, 'DELETE', undefined, w.auth()), 'delete appearance asset');
        assert.equal(await assetKind(space.slug, '.folio/assets/logo.svg'), 'unresolved', 'the appearance asset is gone');
        await w.converges(b.id, { links: await links(importedId) }, 90_000, 'after the appearance asset is removed');
        assert.equal((await w.content(b.id)).rev, rev, 'B was not saved by the test');
      },
    },
  ];
}
