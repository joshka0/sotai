// T09: a base with a board view keeps its other views and its unknown keys.
import assert from 'node:assert/strict';
import * as yamlNS from 'js-yaml';
import { as, boardFixture } from './fixtures.ts';
import { type World } from './client.ts';
import { type Case } from './evidence.ts';

const yaml = ((yamlNS as unknown as { default?: typeof yamlNS }).default ?? yamlNS) as typeof yamlNS;

export function boardBaseFileCases(w: World): Case[] {
  const fixture = (tasks: Record<string, Record<string, unknown>>, yamlText?: string) => boardFixture(w, tasks, yamlText);

  return [
    { id: 'T09', name: 'T09_base_with_a_board_view_keeps_its_table_cards_and_list_views_and_a_save_keeps_unknown_keys', browser: true, run: async () => {
      const source = [
        'filters:',
        '  and:',
        '    - \'file.inFolder("Tasks")\'',
        'x-sotai-gate: {owner: platform, revision: 7}',
        'properties:',
        '  note.state:',
        '    displayName: Task state',
        'views:',
        '  - type: board',
        '    name: Board',
        '    groupBy:',
        '      property: note.state',
        '      direction: ASC',
        '    columns: [Todo, Doing, Done]',
        '    x-board-note: keep me',
        '  - type: table',
        '    name: Table',
        '    order: [file.name, note.state]',
        '    x-table-width: 320',
        '  - type: cards',
        '    name: Cards',
        '    order: [file.name, note.state]',
        '  - type: list',
        '    name: List',
        '    order: [file.name]',
        '',
      ].join('\n');

      const { space, base } = await fixture({ 'Fix login redirect': { state: 'Todo' }, 'Ship the beta': { state: 'Done' } }, source);

      for (const [view, layout] of [['Board', 'board'], ['Table', 'table'], ['Cards', 'cards'], ['List', 'list']] as const) {
        const answer = w.ok(await w.query(base, as(w.admin), view), `query ${view}`);
        assert.equal(answer.error, undefined, `${view}: no error`);
        assert.equal(answer.layout, layout, `${view}: renders as ${layout}, not as a fallback`);
        assert.equal(answer.view, view);
        assert.equal(answer.total, 2, `${view}: both pages`);
        assert.deepEqual(answer.warnings, [], `${view}: no warning`);
      }

      assert.deepEqual(w.ok(await w.query(base, as(w.admin)), 'query').views.map((v: any) => [v.name, v.type, v.supported]), [['Board', 'board', true], ['Table', 'table', true], ['Cards', 'cards', true], ['List', 'list', true]]);
      // The visual editor saves the parsed config; the file keeps what Sotai does not read.
      const current = w.ok(await w.http(`/api/pages/${base}/base/source`, 'GET', undefined, as(w.admin)), 'source');
      const config = structuredClone(current.config);
      config.views[1].name = 'Task table';
      const saved = w.ok(await w.http(`/api/pages/${base}/base`, 'PUT', { etag: current.etag, config }, as(w.admin)), 'save config');
      const file = yaml.load(saved.source, { schema: yaml.CORE_SCHEMA }) as any;
      assert.deepEqual(file['x-sotai-gate'], { owner: 'platform', revision: 7 }, 'an unknown top-level key survives the save');
      assert.equal(file.views[0]['x-board-note'], 'keep me', 'an unknown key of the board view survives');
      assert.equal(file.views[1]['x-table-width'], 320, 'an unknown key of the table view survives');
      assert.deepEqual(file.views[0].columns, ['Todo', 'Doing', 'Done'], 'the board keeps its columns');
      assert.deepEqual(file.views[0].groupBy, { property: 'note.state', direction: 'ASC' });
      assert.equal(file.views[1].name, 'Task table', 'the change itself was saved');
      assert.equal((await w.stored(base)), saved.source, 'the stored file is the answered file');
      // A source save of a board with a new view keeps the other views readable.
      const again = w.ok(await w.http(`/api/pages/${base}/base`, 'PUT', { etag: saved.etag, source: saved.source.replace('columns: [Todo, Doing, Done]', 'columns: [Todo, Done]') }, as(w.admin)), 'save source');
      assert.ok(again.source.includes('x-board-note: keep me'));
      // In the browser every view still opens.
      const ui = w.ui!;
      const page = await ui.page(w.admin);
      await ui.board(page, space.slug, base);
      assert.deepEqual((await ui.columns(page)).map((c) => c.label), ['Todo', 'Done'], 'the board shows the saved columns');

      for (const name of ['Task table', 'Cards', 'List']) {
        await page.getByText(name, { exact: true }).first().click();
        await page.getByText('Fix login redirect').first().waitFor({ timeout: 15_000 }).catch(() => assert.fail(`the ${name} view shows no page`));
        assert.equal(await page.getByText('Ship the beta').count() > 0, true, `the ${name} view shows both pages`);
        await ui.shot(page, `t09-${name.toLowerCase().replace(' ', '-')}`);
      }
    } },
  ];
}
