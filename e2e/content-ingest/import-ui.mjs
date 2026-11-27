import assert from 'node:assert/strict';
import { Prerequisite } from './api.mjs';

export function importUiCases(c, test) {
  for (const kind of ['folder', 'zip']) test(`I02.${kind}`, ['I02', 'I18', 'A21'], `${kind} input has an explicit destination and attachment policy before import`, async () => {
    await c.browser.withPage(c.admin, c.page, 'Reading', async page => {
      await page.getByRole('button', { name: 'Space menu', exact: true }).click();
      const item = page.getByRole('menuitem', { name: 'Import Markdown', exact: true });

      if (!await item.count()) throw new Prerequisite('Space menu has no Import Markdown action');
      await item.click(); const dialog = page.getByRole('dialog', { name: 'Import Markdown', exact: true }); await dialog.waitFor();
      const destination = dialog.getByRole('combobox', { name: 'Destination space', exact: true }); assert.equal(await destination.inputValue(), c.space);
      await dialog.getByRole('button', { name: kind === 'folder' ? 'Choose folder' : 'Choose zip', exact: true }).waitFor();
      await dialog.getByRole('button', { name: kind === 'folder' ? 'Choose zip' : 'Choose folder', exact: true }).waitFor();
      const policy = await dialog.getByTestId('attachment-policy').innerText();
      assert.match(policy, /anyone.*(?:link|URL)|(?:link|URL).*anyone/i); assert.match(policy, /remain|retain|indefinite|not revoke/i);
      assert.match(await dialog.getByTestId('markdown-folder-mapping').innerText(), /(?:new|fresh).*folder/i);
      const limits = await dialog.getByTestId('markdown-import-limits').innerText();

      for (const bound of ['50 MiB', '250 MiB', '5,000', '2,000', '1 MiB', '100:1']) assert.ok(limits.includes(bound), `dialog omits ${bound}`);
      assert.equal(await dialog.getByRole('button', { name: 'Import', exact: true }).isEnabled(), false);
    });
  });
}
