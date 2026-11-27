// TB15-TB17 (F15-F17 of the task board spec): front matter pasted into the editor.
import assert from 'node:assert/strict';
import { type World, until, marker } from './client.ts';
import { type Case } from './evidence.ts';
import { as, bodyOf, setBody, workspace } from './fixtures.ts';
import { userFrontMatter, userProps } from './tb-ui.ts';
import { lines, openEditing, pasteText } from './tb-editor.ts';

const OFFER = 'The pasted text has properties:';

const PASTED = ['---', 'owner: priya', 'summary: Release notes for 4.2', 'effort: 5', 'reviewers: [ana, tomas]', 'reviewed: true', '---', 'Body paragraph that follows the block.', ''].join('\n');

const PASTED_KEYS = ['effort', 'owner', 'reviewed', 'reviewers', 'summary'];

const toast = (page: import('@playwright/test').Page) => page.locator('.sotai-editor__toast');

export function pasteFrontMatterCases(w: World): Case[] {
  const room = async () => {
    const space = await workspace(w);
    const host = await w.page(w.admin.cookie, space.id, `Release notes ${marker('h')}`, 'Existing first paragraph.\n');

    return { space, host };
  };

  return [
    { id: 'TB15', name: 'TB15_pasting_front_matter_in_live_edit_inserts_only_the_body_and_offers_exactly_the_pasted_keys_in_a_toast', browser: true, run: async () => {
      const { space, host } = await room();
      const page = await openEditing(w, w.admin, space, host, 'Live edit');
      await pasteText(page, page.locator('.cm-content'), PASTED);
      await page.getByText('Body paragraph that follows the block.').first().waitFor({ timeout: 15_000 });
      const shown = (await lines(page)).join('\n');
      assert.ok(!shown.includes('---'), `the --- block is not body text: ${JSON.stringify(shown)}`);
      assert.ok(!/owner: priya|summary:|reviewers/.test(shown), 'no YAML line is body text');
      await toast(page).waitFor({ timeout: 10_000 }).catch(() => assert.fail('pasting front matter shows no toast'));
      const text = (await toast(page).textContent()) ?? '';
      assert.ok(text.includes(OFFER), `the toast offers the properties: ${text}`);
      const listed = text.split(OFFER)[1].replace(/Add to page.*$/s, '').replace(/\.\s*$/, '').split(',').map((k) => k.trim()).sort();
      assert.deepEqual(listed, PASTED_KEYS, 'the toast lists the pasted keys and no others');
      assert.equal(await toast(page).getByRole('button', { name: 'Add to page' }).count(), 1, 'the toast has the Add to page action');
      assert.deepEqual(await userProps(w, host, w.admin), {}, 'nothing is added before the action');
      await w.ui!.shot(page, 'tb15-toast');
      // Dismissing (letting the toast go) adds nothing.
      await toast(page).waitFor({ state: 'detached', timeout: 20_000 });
      await page.waitForTimeout(1500);
      assert.deepEqual(await userProps(w, host, w.admin), {}, 'a dismissed toast adds no property');
      await until(async () => bodyOf(await w.stored(host)).includes('Body paragraph that follows the block.'), 45_000, 'the body is saved');
      const stored = await w.stored(host);
      assert.ok(!stored.includes('owner: priya'), 'the block is not stored in the page');
    } },

    { id: 'TB16', name: 'TB16_add_to_page_merges_exactly_the_pasted_keys_overwrites_a_shared_key_and_keeps_the_other_existing_keys', browser: true, run: async () => {
      const { space, host } = await room();
      w.ok(await w.setProps(host, { owner: 'dana', priority: 'high', watchers: ['ops'] }, as(w.admin)), 'seed properties');
      const page = await openEditing(w, w.admin, space, host, 'Live edit');
      await pasteText(page, page.locator('.cm-content'), PASTED);
      await toast(page).getByRole('button', { name: 'Add to page' }).click();
      await until(async () => (await userProps(w, host, w.admin)).summary !== undefined, 20_000, 'the pasted properties are written');
      assert.deepEqual(await userProps(w, host, w.admin), {
        owner: 'priya', priority: 'high', watchers: ['ops'], summary: 'Release notes for 4.2', effort: 5, reviewers: ['ana', 'tomas'], reviewed: true,
      }, 'the pasted keys win; existing keys stay; no other key appears; types survive');
      assert.deepEqual(await userFrontMatter(w, host), { owner: 'priya', priority: 'high', watchers: ['ops'], summary: 'Release notes for 4.2', effort: 5, reviewers: ['ana', 'tomas'], reviewed: true }, 'the stored front matter agrees');
      await w.ui!.shot(page, 'tb16-added');
    } },

    { id: 'TB17', name: 'TB17_front_matter_that_is_not_valid_yaml_is_pasted_as_text_in_live_edit_and_shows_no_toast', browser: true, run: async () => {
      const { space, host } = await room();
      const broken = ['---', 'owner: [priya', 'summary: Release notes', '---', 'Body after the broken block.', ''].join('\n');
      const page = await openEditing(w, w.admin, space, host, 'Live edit');
      await pasteText(page, page.locator('.cm-content'), broken);
      await page.getByText('Body after the broken block.').first().waitFor({ timeout: 15_000 });
      const shown = (await lines(page)).join('\n');
      assert.ok(shown.includes('owner: [priya') && shown.includes('summary: Release notes'), `the whole text is inserted: ${JSON.stringify(shown)}`);
      await page.waitForTimeout(2000);
      assert.equal(await toast(page).count(), 0, 'no toast for a block that is not YAML');
      assert.deepEqual(await userProps(w, host, w.admin), {}, 'no property is added');
    } },

    { id: 'TB17', name: 'TB17_pasting_front_matter_in_source_mode_inserts_all_the_text_and_shows_no_toast', browser: true, run: async () => {
      const { space, host } = await room();
      await setBody(w, host, 'Existing first paragraph.\n', w.admin.cookie);
      const page = await openEditing(w, w.admin, space, host, 'Source');
      await pasteText(page, page.locator('.cm-content'), PASTED);
      await page.getByText('Body paragraph that follows the block.').first().waitFor({ timeout: 15_000 });
      const shown = await lines(page);

      for (const line of ['---', 'owner: priya', 'summary: Release notes for 4.2', 'reviewers: [ana, tomas]']) assert.ok(shown.includes(line), `Source keeps the line "${line}": ${JSON.stringify(shown)}`);
      assert.equal(shown.filter((l) => l === '---').length, 2, 'both --- lines are text');
      await page.waitForTimeout(2000);
      assert.equal(await toast(page).count(), 0, 'no toast in Source mode');
    } },
  ];
}
