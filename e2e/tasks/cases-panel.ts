// T24-T28: the Add property form and the base editor after the manual UI test.
import assert from 'node:assert/strict';
import { type Page } from '@playwright/test';
import { type World, until } from './client.ts';
import { type Case } from './evidence.ts';
import { as, workspace } from './fixtures.ts';

const tableYaml = ['filters:', '  and:', '    - \'file.inFolder("Tasks")\'', 'views:', '  - type: table', '    name: Table', '    order: [file.name]', ''].join('\n');

export function panelCases(w: World): Case[] {
  /** The Add property form with a key typed in; the page is a task page in Live edit mode. */
  const openForm = async (page: Page, key: string) => {
    await page.getByRole('button', { name: 'Add property' }).click();
    await page.getByLabel('Property name').fill(key);
  };

  const declared = async (space: { slug: string }) => (w.ok(await w.http(`/api/spaces/${space.slug}/property-types`, 'GET', undefined, as(w.admin)), 'property types').types ?? {}) as Record<string, string>;

  return [
    { id: 'T24', name: 'T24_a_person_key_added_in_the_panel_is_declared_for_the_space_before_its_first_value_is_saved', browser: true, run: async () => {
      const space = await workspace(w);
      const vera = await w.member(space, 'vera', 'viewer');
      const wren = await w.member(space, 'wren', 'viewer');
      const ui = w.ui!;
      // (a) Person, box ticked: the first assignee is notified.
      const first = await w.task(space, 'Review the contract', { state: 'Todo' });
      const browser = await ui.page(w.admin);
      await ui.editPage(browser, space.slug, first);
      await openForm(browser, 'reviewer');
      await browser.getByLabel('Property type').selectOption({ label: 'Person' });
      await browser.getByLabel('Save this type for the space').check();
      await browser.getByRole('button', { name: 'Add', exact: true }).click();
      const input = browser.getByPlaceholder('Add a person…');
      await input.fill(`@${vera.username}`);
      await input.press('Enter');
      await until(async () => ((await w.frontMatter(first)).reviewer ?? []).includes(`@${vera.username}`), 15_000, 'the first value reaches the file');
      await until(async () => (await w.taskRows({ page: first })).length > 0, 10_000, 'the notice is written with the save').catch(() => assert.fail('the first assignee of a new person key got no task_assigned notice'));
      assert.equal((await w.taskRows({ page: first, user: vera.id })).length, 1, 'vera is notified once');
      assert.equal((await declared(space)).reviewer, 'person', 'the key is declared person for the space');
      // (b) Person without ticking anything declares the key too, so the notice is not silently lost.
      const second = await w.task(space, 'Review the budget', { state: 'Todo' });
      const other = await ui.page(w.admin);
      await ui.editPage(other, space.slug, second);
      await openForm(other, 'approver');
      await other.getByLabel('Property type').selectOption({ label: 'Person' });
      await other.getByRole('button', { name: 'Add', exact: true }).click();
      const again = other.getByPlaceholder('Add a person…');
      await again.fill(`@${wren.username}`);
      await again.press('Enter');
      await until(async () => ((await w.frontMatter(second)).approver ?? []).includes(`@${wren.username}`), 15_000, 'the first value reaches the file');
      await until(async () => (await w.taskRows({ page: second })).length > 0, 10_000, 'the notice is written with the save').catch(() => assert.fail('choosing Person without the box got no notice and no declaration'));
      assert.equal((await declared(space)).approver, 'person', 'choosing Person declared the key for the space');
      await ui.shot(other, 't24-person-declared');
      // (c) A user who cannot declare types: Person is not offered for an undeclared key, and the option says why.
      const ana = await w.member(space, 'ana', 'editor');
      const third = await w.task(space, 'Review the plan', { state: 'Todo' });
      const editor = await ui.page(ana);
      await ui.editPage(editor, space.slug, third);
      await openForm(editor, 'checker');
      const option = editor.getByLabel('Property type').locator('option[value="person"]');
      assert.equal(await option.isDisabled(), true, 'Person is disabled for an editor on an undeclared key');
      assert.match((await option.textContent()) ?? '', /admin/i, 'the option itself says that a space admin is needed');
      // A key already declared person is usable: the select shows Person, locked.
      await editor.getByLabel('Property name').fill('assignee');
      await until(async () => (await editor.getByLabel('Property type').inputValue()) === 'person', 15_000, 'a declared person key brings its type along');
      assert.equal(await editor.getByLabel('Property type').isDisabled(), true, 'and the editor cannot retype it');
    } },

    { id: 'T25', name: 'T25_a_space_admin_can_change_an_inferred_or_declared_type_from_the_add_property_select', browser: true, run: async () => {
      const space = await workspace(w);
      const vera = await w.member(space, 'vera', 'viewer');
      const ana = await w.member(space, 'ana', 'editor');
      await w.task(space, 'Seen with a list', { state: 'Todo', stakeholders: ['x', 'y'] });
      const page = await w.task(space, 'Fresh task', { state: 'Todo' });
      const ui = w.ui!;
      // The editor: the inferred type stays locked, and the select says why.
      const editor = await ui.page(ana);
      await ui.editPage(editor, space.slug, page);
      await openForm(editor, 'stakeholders');
      await until(async () => (await editor.getByLabel('Property type').inputValue()) === 'list', 15_000, 'the inferred type shows');
      assert.equal(await editor.getByLabel('Property type').isDisabled(), true, 'an editor cannot retype an inferred key');
      assert.ok(await editor.getByLabel('Property type').getAttribute('title'), 'the locked select explains itself');
      // The space admin can.
      const browser = await ui.page(w.admin);
      await ui.editPage(browser, space.slug, page);
      await openForm(browser, 'stakeholders');
      await until(async () => (await browser.getByLabel('Property type').inputValue()) === 'list', 15_000, 'the inferred type shows');
      assert.equal(await browser.getByLabel('Property type').isDisabled(), false, 'the space admin can change the inferred type');
      await browser.getByLabel('Property type').selectOption({ label: 'Person' });
      await browser.getByRole('button', { name: 'Add', exact: true }).click();
      const input = browser.getByPlaceholder('Add a person…');
      await input.fill(`@${vera.username}`);
      await input.press('Enter');
      await until(async () => ((await w.frontMatter(page)).stakeholders ?? []).includes(`@${vera.username}`), 15_000, 'the value reaches the file');
      await until(async () => (await declared(space)).stakeholders === 'person', 10_000, 'the change is declared for the space');
      assert.equal((await w.taskRows({ page, user: vera.id })).length, 1, 'the new type took effect before the value was saved');
      // A declared type is reachable too.
      const next = await w.task(space, 'Another task', { state: 'Todo' });
      const declaredPage = await ui.page(w.admin);
      await ui.editPage(declaredPage, space.slug, next);
      await openForm(declaredPage, 'assignee');
      await until(async () => (await declaredPage.getByLabel('Property type').inputValue()) === 'person', 15_000, 'the declared type shows');
      assert.equal(await declaredPage.getByLabel('Property type').isDisabled(), false, 'the space admin can change a declared type');
    } },

    { id: 'T26', name: 'T26_yaml_tab_of_the_base_editor_shows_the_unsaved_visual_edits_and_saves_them', browser: true, run: async () => {
      const space = await workspace(w);
      await w.task(space, 'Fix login redirect', { state: 'Todo' });
      const base = await w.makeBase(space, 'Editor base', tableYaml);
      const ui = w.ui!;
      const page = await ui.page(w.admin);
      await page.goto(ui.pageUrl(space.slug, base));
      await page.getByRole('button', { name: 'Configure' }).click();
      const dialog = page.getByRole('dialog');

      for (let n = 0; n < 2; n++) {
        await dialog.getByRole('button', { name: 'Add view' }).click();
        await dialog.getByLabel('Layout').selectOption({ label: 'Board' });
      }

      await dialog.getByRole('tab', { name: 'YAML' }).click();
      const text = await dialog.getByRole('textbox', { name: 'YAML' }).inputValue();
      assert.equal(text.match(/type: board/g)?.length, 2, `the YAML tab shows both new board views, got:\n${text}`);
      await dialog.getByRole('button', { name: 'Save YAML' }).click();
      await dialog.waitFor({ state: 'detached' });
      const stored = await w.stored(base);
      assert.equal(stored.match(/type: board/g)?.length, 2, `the saved file has both board views, got:\n${stored}`);
      assert.match(stored, /type: table/, 'and keeps the table view');
      await ui.shot(page, 't26-yaml-saved');
    } },

    { id: 'T27', name: 'T27_yaml_typed_in_the_base_editor_is_kept_when_saving_from_a_visual_tab', browser: true, run: async () => {
      const space = await workspace(w);
      await w.task(space, 'Fix login redirect', { state: 'Todo' });
      const base = await w.makeBase(space, 'Typed base', tableYaml);
      const ui = w.ui!;
      const page = await ui.page(w.admin);
      await page.goto(ui.pageUrl(space.slug, base));
      await page.getByRole('button', { name: 'Configure' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('tab', { name: 'YAML' }).click();

      const typed = [
        '# typed in the YAML tab', 'x-team-note: kept', 'filters:', '  and:', '    - \'file.inFolder("Tasks")\'', 'views:',
        '  - type: table', '    name: Table', '    order: [file.name]', '  - type: list', '    name: Typed list', '    order: [file.name]', '',
      ].join('\n');

      await dialog.getByRole('textbox', { name: 'YAML' }).fill(typed);
      // Leaving the YAML tab puts the typed text into the draft: the visual tabs show it.
      await dialog.getByRole('tab', { name: 'View' }).click();
      await dialog.getByRole('button', { name: 'Typed list' }).waitFor({ timeout: 5_000 }).catch(() => assert.fail('the View tab does not show the view typed in the YAML tab'));
      // A visual edit on top of the typed text, then Save from the visual tab.
      await dialog.getByRole('button', { name: 'Add view' }).click();
      await dialog.getByLabel('Layout').selectOption({ label: 'Board' });
      await dialog.getByRole('button', { name: 'Save', exact: true }).click();
      await dialog.waitFor({ state: 'detached' });
      const stored = await w.stored(base);
      assert.match(stored, /name: Typed list/, `the view typed in the YAML tab is saved, got:\n${stored}`);
      assert.match(stored, /type: board/, `and so is the visual edit, got:\n${stored}`);
      assert.match(stored, /x-team-note: kept/, `an unknown key typed in the YAML tab survives, got:\n${stored}`);
      assert.match(stored, /# typed in the YAML tab/, 'and so does its comment');
      await ui.shot(page, 't27-yaml-kept');
    } },

    { id: 'T28', name: 'T28_invalid_yaml_keeps_the_base_editor_on_the_yaml_tab_with_the_error', browser: true, run: async () => {
      const space = await workspace(w);
      await w.task(space, 'Fix login redirect', { state: 'Todo' });
      const base = await w.makeBase(space, 'Broken base', tableYaml);
      const ui = w.ui!;
      const page = await ui.page(w.admin);
      await page.goto(ui.pageUrl(space.slug, base));
      await page.getByRole('button', { name: 'Configure' }).click();
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('tab', { name: 'YAML' }).click();
      const yaml = dialog.getByRole('textbox', { name: 'YAML' });
      await yaml.fill('views: [\n  - type: table');
      await dialog.getByRole('tab', { name: 'View' }).click();
      assert.equal(await dialog.getByRole('tab', { name: 'YAML' }).getAttribute('aria-selected'), 'true', 'the editor stays on the YAML tab');
      await dialog.getByRole('alert').filter({ hasText: /not valid YAML/i }).waitFor({ timeout: 5_000 }).catch(() => assert.fail('the YAML tab shows no parse error'));
      assert.match(await yaml.inputValue(), /views: \[/, 'and keeps the typed text');
      // A mapping that is not a base is refused the same way.
      await yaml.fill('- just\n- a list\n');
      await dialog.getByRole('tab', { name: 'Filters' }).click();
      assert.equal(await dialog.getByRole('tab', { name: 'YAML' }).getAttribute('aria-selected'), 'true', 'a YAML list is not a base either');
      // Once the text parses, the tab can be left.
      await yaml.fill(tableYaml.replace('name: Table', 'name: Fixed'));
      await dialog.getByRole('tab', { name: 'View' }).click();
      await dialog.getByRole('button', { name: 'Fixed' }).waitFor({ timeout: 5_000 }).catch(() => assert.fail('the fixed text did not reach the View tab'));
      await ui.shot(page, 't28-yaml-error');
    } },
  ];
}
