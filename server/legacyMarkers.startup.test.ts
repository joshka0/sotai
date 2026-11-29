import { spawn } from 'node:child_process';
import { on, once } from 'node:events';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import * as Y from 'yjs';
import { setting, textPage } from './content/fixture.js';
import { query } from './db/pool.js';
import { closeRedis } from './db/redis.js';
import { setUpTestSchema } from './db/testSchema.js';
import { createSpace } from './fixture.js';

async function startAndStopServer(): Promise<void> {
  const server = spawn(process.execPath, ['--import', 'tsx', fileURLToPath(new URL('./index.ts', import.meta.url))], {
    env: {
      PATH: process.env.PATH,
      DATABASE_URL: process.env.DATABASE_URL,
      REDIS_URL: process.env.REDIS_URL,
      DB_SCHEMA: process.env.DB_SCHEMA,
      FOLIO_SECRET: process.env.FOLIO_SECRET,
      PUBLIC_URL: 'http://127.0.0.1',
      NODE_ENV: 'test',
      PORT: '0',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const lines = createInterface({ input: server.stdout });
  const closed = once(server, 'close');
  let log = '';
  let origin: string | undefined;
  lines.on('line', (line) => { log += `${line}\n`; });
  server.stderr.on('data', (chunk: Buffer) => { log += chunk.toString(); });

  try {
    for await (const [line] of on(lines, 'line', { close: ['close'], signal: AbortSignal.timeout(60_000) })) {
      origin = /Server listening at (http:\/\/127\.0\.0\.1:\d+)/.exec(String(line))?.[1];
      if (origin) break;
    }

    if (!origin) throw new Error('No server listening address');
    const health = await fetch(`${origin}/api/health`, { signal: AbortSignal.timeout(10_000) });
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({ ok: true });
  } catch (error) {
    throw new Error(`Sotai did not start\n${log}`, { cause: error });
  } finally {
    const deadline = setTimeout(() => server.kill('SIGKILL'), 30_000);
    server.kill('SIGTERM');

    try {
      await closed;
    } finally {
      clearTimeout(deadline);
      lines.close();
    }
  }

  expect(server.exitCode, log).toBe(0);
}

async function storedRows() {
  return {
    pages: await query('SELECT row_to_json(c)::text AS row FROM page_content c ORDER BY page_id'),
    versions: await query('SELECT row_to_json(v)::text AS row FROM page_versions v ORDER BY id'),
    appearance: await query('SELECT row_to_json(s)::text AS row FROM space_settings s ORDER BY space_slug, name'),
    steps: await query('SELECT name FROM schema_migrations ORDER BY name'),
  };
}

it('LR1 server startup leaves every seeded row byte-identical and records no marker step', async () => {
  const teardown = await setUpTestSchema();

  try {
    if (!process.env.DATABASE_URL || !process.env.REDIS_URL) throw new Error('Set the disposable DATABASE_URL and REDIS_URL before running LR1');
    const { slug } = await createSpace('Legacy startup', null);
    const markdown = 'Café\n\n<span class="folio-status folio-status--green">Open</span>\n';
    const id = await textPage(slug, 'agenda.md', markdown);
    const doc = new Y.Doc();
    doc.getText('content').insert(0, markdown);
    const snapshot = Buffer.from(Y.encodeStateAsUpdate(doc));
    doc.destroy();

    const properties = 'summary: \'<mark class="folio-hl-yellow">Note</mark>\'\n';
    await query('UPDATE page_content SET ydoc = $2, properties = $3 WHERE page_id = $1', [id, snapshot, properties]);
    await query('INSERT INTO page_versions (page_id, rev, body, properties) VALUES ($1, 0, $2, $3)', [id, markdown, properties]);
    await setting(slug, 'site.css', '.folio-status { color: green; }\n');
    await setting(slug, 'export.css', '.folio-bg-blue { background-color: blue; }\n');
    await setting(slug, 'pdf-header.html', '<span class="folio-status">Open</span>\n');
    await setting(slug, 'pdf-footer.html', '<mark class="folio-hl-yellow">Note</mark>\n');

    const before = await storedRows();
    expect(before.steps).not.toContainEqual({ name: 'data:sotai-markers' });
    await startAndStopServer();
    const after = await storedRows();
    expect.soft(after.pages, 'page text, snapshot, revision and index revision').toEqual(before.pages);
    expect.soft(after.versions, 'page versions').toEqual(before.versions);
    expect.soft(after.appearance, 'appearance settings').toEqual(before.appearance);
    expect.soft(after.steps, 'migration ledger').toEqual(before.steps);
  } finally {
    await closeRedis();
    await teardown();
  }
}, 180_000);
