import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { query } from './db/pool.js';
import { setUpTestSchema, deleteTestSpace } from './db/testSchema.js';
import * as fixture from './fixture.js';
import { migrateStoredMarkers } from './sotaiDataMigration.js';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 240_000 });

let teardown: () => Promise<void>;

let space: string;

beforeAll(async () => {
  teardown = await setUpTestSchema();
  const user = await fixture.createUser({ email: `appearance-${Date.now()}@example.com`, name: 'Morgan', isAdmin: false });
  space = (await fixture.createSpace(`Appearance ${Date.now()}`, user.id)).slug;
});

afterAll(async () => {
  if (space) await deleteTestSpace(space);
  await teardown?.();
});

it('D15: migrates stored CSS selectors and HTML template attributes while retaining quoted data', async () => {
  const css =
    '.folio-bg-red, .folio-status-done, .folio-hl-yellow, .folio-task, .folio-comment-anchor, [data-folio-report], [data-folio-raw-table] { color: red; }\n/* folio-status is a documented example */\n.example::after { content: "folio-status"; }\n.portfolio { color: blue; }';

  const newCss =
    '.sotai-bg-red, .sotai-status-done, .sotai-hl-yellow, .sotai-task, .sotai-comment-anchor, [data-sotai-report], [data-sotai-raw-table] { color: red; }\n/* folio-status is a documented example */\n.example::after { content: "folio-status"; }\n.portfolio { color: blue; }';

  const html =
    '<section class="folio-bg-red folio-status-done folio-hl-yellow folio-task folio-comment-anchor portfolio" title="folio-task" data-folio-report="folio-report-value" data-folio-raw-table><span>folio-status and a Folio page</span></section>';

  const newHtml =
    '<section class="sotai-bg-red sotai-status-done sotai-hl-yellow sotai-task sotai-comment-anchor portfolio" title="folio-task" data-sotai-report="folio-report-value" data-sotai-raw-table><span>folio-status and a Folio page</span></section>';

  const inputs = {
    'site.css': css,
    'export.css': css,
    'pdf-header.html': html,
    'pdf-footer.html': html,
    'site.json': '{"name":"A Folio page","description":"folio-status"}',
  };

  for (const [name, content] of Object.entries(inputs))
    await query('INSERT INTO space_settings(space_slug,name,content) VALUES($1,$2,$3) ON CONFLICT(space_slug,name) DO UPDATE SET content=EXCLUDED.content', [
      space,
      name,
      content,
    ]);
  await query('DELETE FROM schema_migrations WHERE name=$1', ['data:sotai-markers']);
  await migrateStoredMarkers();
  const read = () => query<{ name: string; content: string }>('SELECT name,content FROM space_settings WHERE space_slug=$1 ORDER BY name', [space]);
  const expected = { 'site.css': newCss, 'export.css': newCss, 'pdf-header.html': newHtml, 'pdf-footer.html': newHtml, 'site.json': inputs['site.json'] };
  expect(Object.fromEntries((await read()).map((row) => [row.name, row.content]))).toEqual(expected);
  const once = await read();
  await migrateStoredMarkers();
  expect(await read()).toEqual(once);
});
