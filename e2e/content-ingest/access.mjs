import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { file } from './fixtures.mjs';
import { Prerequisite, sha } from './api.mjs';

export function accessCases(c, test) {
  const { api, stack } = c;

  const denied = (id, covers, name, setup) => test(id, covers, name, async () => {
    const input = await setup(); const bytes = Buffer.from(`denied-${id}-${randomUUID()}`);
    const assets = Number(stack.sql('SELECT count(*) FROM assets'));
    const r = await api.upload(input.actor, input.space ?? c.space, input.pageId ?? c.restricted.id, bytes);
    c.note({ status: r.status, expected: input.status }); assert.equal(r.status, input.status);
    assert.equal(Number(stack.sql('SELECT count(*) FROM assets')), assets, 'denied request published metadata');
    assert.equal((await api.raw(`/a/${sha(bytes)}/fixture.bin`)).status, 404);
  });

  denied('A04', ['A04'], 'space editor cannot upload with hidden restricted-page context', async () => ({ actor: c.editor.cookie, status: 404 }));
  denied('A05', ['A05'], 'page viewer with space edit rights cannot upload to that page', async () => {
    await api.json(`/api/nodes/${c.restricted.id}/grants/user/${c.editor.id}`, c.admin, 'PUT', { role: 'viewer' });

    return { actor: c.editor.cookie, status: 403 };
  });
  denied('A06', ['A06'], 'page context must belong to the selected space', async () => ({ actor: c.admin, space: c.otherSpace, pageId: c.page.id, status: 404 }));

  for (const kind of ['offline', 'folder', 'missing']) denied(`A07.${kind}`, ['A07'], `upload refuses ${kind} page context`, async () => ({ actor: c.admin, pageId: kind === 'folder' ? c.space : kind === 'offline' ? 'local:offline-page' : randomUUID(), status: kind === 'offline' ? 400 : 404 }));
  test('A12', ['A12'], 'multipart upload refuses duplicate authority fields', async () => {
    const r = await api.upload(c.admin, c.space, c.page.id, Buffer.from('duplicate fields'), 'duplicate.bin', [['pageId', c.page.id]]);
    assert.equal(r.status, 400);
  });
  const add = (id, covers, name, run) => test(id, covers, name, async () => { await c.requireImport(); await run(); });

  for (const [id, who, status] of [['A01', () => '', 401], ['A02', () => c.viewer.cookie, 403], ['A03', () => c.outsider.cookie, 403]]) add(`import.${id}`, [id], `Markdown start refuses ${id} actor`, async () => {
    const before = Number(stack.sql('SELECT count(*) FROM authorization_nodes'));
    const r = await api.start(who(), c.space, [file('denied.md', '# Denied')]);
    assert.equal(r.status, status); assert.equal(Number(stack.sql('SELECT count(*) FROM authorization_nodes')), before);
  });
  add('A15.destination', ['A15'], 'import cannot target reserved paths', async () => {
    for (const targetPath of ['.agent', '_templates', '.folio', '%2eagent']) await c.rejectImport([file('note.md', '# Note')], { targetPath, expectedReason: 'reserved_destination' }, [400, 403, 404]);
  });
  add('A18', ['A18', 'A19', 'J16', 'A23'], 'job reports hide existence and expose only D6 fields', async () => {
    const j = await api.import(c.editor.cookie, c.space, [file('private-source-name.md', '# Report page'), file('unused.bin', 'private-source-bytes')]);

    for (const actor of ['', c.viewer.cookie, c.unrelated.cookie]) {
      const existing = await api.raw(`/api/import/jobs/${j.id}`, { actor }); const missing = await api.raw(`/api/import/jobs/${randomUUID()}`, { actor });
      assert.equal(existing.status, missing.status); assert.deepEqual(JSON.parse(existing.text), JSON.parse(missing.text));
    }

    const admin = await api.json(`/api/import/jobs/${j.id}`, c.admin); c.note(admin);
    assert.equal((await api.raw(`/api/import/jobs/${j.id}`, { actor: c.outsider.cookie })).status, 200);
    // Rule 105 (revision 15): an instance admin reads every page, so the outsider admin reads it
    // without a grant. The report still widens nothing: that read comes from admin status alone.
    assert.equal((await api.raw(`/api/pages/${j.report.imported[0].id}`, { actor: c.outsider.cookie })).status, 200, 'an instance admin reads the imported page by rule 105');
    assert.deepEqual(Object.keys(admin.report).sort(), ['counts', 'failed', 'imported', 'skipped']);
    assert.ok(!/private-source-name|private-source-bytes|sourcePath|sha256|\/app\/|base64|dataBase64|operational|sourceMap/.test(JSON.stringify(admin)));
  });
  add('J16.browser', ['J16', 'J17', 'J20'], 'report screen shows every failed and skipped outcome without executing hostile titles', async () => {
    const j = await api.import(c.admin, c.space, [file('good.md', '# Good'), file('bad.md', '# Failed\n![Missing](missing.png)'), file('unused.txt', '<img src=x onerror=alert(1)>')]);
    const page = await c.browser.page(c.admin, c.page);

    try {
      await page.goto(`${stack.base}/import/${j.id}`);

      for (const [key, count] of [['imported', j.report.imported.length], ['skipped', j.report.skipped.length], ['failed', j.report.failed.length]]) {
        assert.equal(await page.getByTestId(`import-${key}-count`).innerText(), String(count));
      }

      const text = await page.getByTestId('import-failures').innerText();
      assert.ok(j.report.failed.every(f => text.includes(f.title) && text.includes(f.reason)));
      assert.equal(await page.getByTestId('import-pages').getByRole('link').count(), j.report.imported.length);
      assert.ok((await page.getByTestId('import-skipped').innerText()).includes(j.report.skipped[0].reason));
    } finally { await c.browser.release(page); }
  });
}
