import assert from 'node:assert/strict';
import { file } from './fixtures.mjs';
import { filesEvent } from './browser.mjs';
import { Prerequisite, sha } from './api.mjs';

export function editorLifecycleCases(c, test) {
  const { api, browser } = c;

  for (const action of ['replace', 'revoke']) test(`E13.${action}`, [action === 'replace' ? 'E13' : 'E15', 'E16', 'R07'], `${action} after upload commit cancels a late insertion`, async () => {
    const meta = await api.create(c.admin, c.space, `Late ${action}`, `# Late ${action}\n\nOriginal body.`);
    const page = await browser.page(c.editor.cookie, meta, 'Source');
    const bytes = Buffer.from(`late-response-${action}`); let release;
    const barrier = new Promise(resolve => { release = resolve; }); let committed;
    const accepted = new Promise(resolve => { committed = resolve; });

    try {
      await page.route('**/api/spaces/*/assets', async route => {
        const response = await route.fetch(); committed(response.status()); await barrier; await route.fulfill({ response });
      });
      await page.locator('.cm-content').click(); await page.keyboard.press('ControlOrMeta+End');
      await filesEvent(page, '.cm-content', [file('late-response.bin', bytes)], 'paste');

      if (!await page.getByTestId('attachment-upload').count()) throw new Prerequisite('local pending upload state is absent');
      assert.equal(await accepted, 201, 'asset did not commit before the state change');
      assert.equal((await api.raw(`/a/${sha(bytes)}/late-response.bin`)).status, 200);

      if (action === 'replace') await api.json(`/api/pages/${meta.id}`, c.admin, 'PUT', { markdown: `# Late ${action}\n\nReplacement body.` });
      else await api.json(`/api/nodes/${c.space}/grants/user/${c.editor.id}`, c.admin, 'PUT', { role: 'viewer' });
      release(); await page.unrouteAll({ behavior: 'wait' }); await page.waitForLoadState('networkidle');
      const saved = await api.page(c.admin, meta.id); assert.ok(!saved.content.includes(sha(bytes)), 'late response inserted a stale reference');

      if (action === 'replace') assert.ok(saved.content.includes('Replacement body.'));
      c.note({ committedBeforeChange: true, capabilityRetained: true, insertionAbsent: true });
    } finally {
      release(); await page.unrouteAll({ behavior: 'wait' }); await browser.release(page);

      if (action === 'revoke') await api.json(`/api/nodes/${c.space}/grants/user/${c.editor.id}`, c.admin, 'PUT', { role: 'editor' });
    }
  });
  test('E20', ['E20', 'U20', 'R05'], 'one undo removes a completed reference and redo restores it without deleting its blob', async () => {
    await c.requireUpload();
    const meta = await api.create(c.admin, c.space, 'Undo attachment', '# Undo attachment\n\nAnchor.');
    const bytes = Buffer.from('undo-retained-binary');
    await browser.withPage(c.admin, meta, 'Source', async page => {
      await page.locator('.cm-content').click(); await page.keyboard.press('ControlOrMeta+End');
      await filesEvent(page, '.cm-content', [file('undo.bin', bytes)], 'paste');
      const saved = await api.textEventually(c.admin, meta.id, text => text.includes(sha(bytes)));
      const ref = /\/a\/[a-f0-9]{64}\/[^)\s]+/.exec(saved.content)?.[0]; assert.ok(ref);
      await page.keyboard.press('ControlOrMeta+z');
      await api.textEventually(c.admin, meta.id, text => !text.includes(sha(bytes)));
      assert.deepEqual((await api.raw(ref)).bytes, bytes);
      await page.keyboard.press('ControlOrMeta+Shift+z');
      const redone = await api.textEventually(c.admin, meta.id, text => text.includes(sha(bytes)));
      assert.equal(redone.content.split(sha(bytes)).length, 2);
    });
  });

  for (const [label, html, text, expected] of [
    ['markdown', '', '**plain-markdown**', '**plain-markdown**'],
    ['spreadsheet', '<table><tr><td>Cell one</td><td>Cell two</td></tr></table>', 'Cell one\tCell two', '|'],
    ['html', '<p><strong>Rich text</strong></p>', 'Rich text', '**Rich text**'],
  ]) test(`E08.${label}`, ['E06', 'E08'], `existing ${label} paste precedence survives attachment support`, async () => {
    await c.requireUpload();
    const meta = await api.create(c.admin, c.space, `Paste ${label}`, `# Paste ${label}\n\nEnd.`);
    await browser.withPage(c.admin, meta, html ? 'Live edit' : 'Source', async page => {
      let uploads = 0; page.on('request', r => { if (r.method() === 'POST' && r.url().endsWith('/assets')) uploads++; });
      await page.locator('.cm-content').click(); await page.keyboard.press('ControlOrMeta+End');
      await filesEvent(page, '.cm-content', [file('ignored.txt', 'file representation')], 'paste', { html, text });
      const result = await api.textEventually(c.admin, meta.id, value => value.includes(expected));
      assert.equal(uploads, 0); assert.ok(!result.content.includes('ignored.txt'));
    });
  });
}
