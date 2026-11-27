import { readStoredText } from '../content/fixture.js';
/**
 * Obsidian Bases (server/bases/**), real PG + real files: a `.base` file is
 * indexed as a page; its view lists only pages the reader may open (restricted,
 * `.agent/`, `_templates/` left out); `canEdit` follows page access; the SQL
 * prefilter never drops a row the evaluator keeps; a cell edit is a properties
 * PUT (etag / 409 / roles); the visual editor's write keeps comments and
 * unknown keys (etag / 409 / roles / invalid YAML); a broken file answers a
 * readable error; ```base previews see `this`; POST /api/pages creates one;
 * MCP sotai_query_base and sotai_read_page.
 *
 * This file holds the read-only part: the listing, page access, the SQL prefilter,
 * a broken file, ```base previews and MCP. The editing part (a cell edit, the visual
 * editor, POST /api/pages) is in basesEditing.test.ts; the fixture is in bases.testApp.ts.
 */
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { User } from '../../shared/contracts.js';
import type { BaseQueryResponse, BaseSourceResponse } from '../../shared/bases/types.js';
import { parseBaseConfig } from '../../shared/bases/parse.js';
import { query } from '../db/pool.js';
import { buildSotaiMcpServer, type McpActor } from '../mcp.js';
import * as storage from '../fixture.js';
import { userViewer } from '../authorization/visibility.js';
import { prefilterSql } from './sql.js';
import { queryBase } from './query.js';
import { setUpBasesFixture, tearDownBasesFixture } from './bases.testApp.js';

describe('bases: a view over the pages the reader may open (real PG)', () => {
  let teardownSchema: () => Promise<void>;
  let app: FastifyInstance;
  let owner: User;
  let viewer: User;
  let slug: string;
  let ids: Record<string, string>;
  let auth: Record<string, Record<string, string>>;

  beforeAll(async () => {
    ({ teardownSchema, app, owner, viewer, slug, ids, auth } = await setUpBasesFixture());
  });
  afterAll(async () => {
    await tearDownBasesFixture({ app, slug, teardownSchema });
  });

  const get = async <T = BaseQueryResponse>(url: string, who: string) => {
    const res = await app.inject({ method: 'GET', url, headers: auth[who] });

    return { status: res.statusCode, body: res.json() as T };
  };

  const send = async <T = BaseSourceResponse>(method: 'PUT' | 'POST', url: string, who: string, payload: unknown) => {
    const res = await app.inject({ method, url, headers: auth[who], payload: payload as Record<string, unknown> });

    return { status: res.statusCode, body: res.json() as T };
  };

  const paths = (r: BaseQueryResponse) => r.rows.map((x) => x.path).sort();

  it('indexes a .base file as a page named by its stem', async () => {
    const entry = (await storage.getEntry(ids['Projects.base']))!;
    expect(entry.kind).toBe('base');
    expect(entry.title).toBe('Projects');
    const doc = await get<{ kind: string; markdown?: string }>(`/api/pages/${ids['Projects.base']}`, 'viewer');
    expect(doc.body.kind).toBe('base');
  });

  it('lists only readable pages; groups, formulas and summaries; restricted / .agent / templates never appear', async () => {
    const asEditor = await get(`/api/pages/${ids['Projects.base']}/base`, 'editor');
    expect(asEditor.status).toBe(200);
    expect(paths(asEditor.body)).toEqual(['projects/alpha.md', 'projects/beta.md', 'projects/gamma.md', 'projects/nostatus.md']);
    expect(JSON.stringify(asEditor.body)).not.toContain('eve');
    expect(asEditor.body.view).toBe('By status');
    expect(asEditor.body.groups!.map((g) => g.key)).toEqual([{ t: 'text', v: 'doing' }, { t: 'text', v: 'done' }, { t: 'text', v: 'todo' }, null]);
    expect(asEditor.body.columns.find((c) => c.id === 'status')!.label).toBe('Status');
    expect(asEditor.body.columns.find((c) => c.id === 'owner')!.summary).toEqual({ name: 'Unique', value: { t: 'number', v: 2 } });
    const alpha = asEditor.body.rows.find((r) => r.path === 'projects/alpha.md')!;
    expect(alpha.cells.due).toEqual({ t: 'date', v: '2026-10-01' });
    expect(alpha.cells['formula.late']).toEqual({ t: 'text', v: 'late' });

    const asGranted = await get(`/api/pages/${ids['Projects.base']}/base`, 'granted');
    expect(paths(asGranted.body)).toContain('projects/secret.md');
    const asOwner = await get(`/api/pages/${ids['Projects.base']}/base?view=Gallery`, 'owner');
    expect(asOwner.body.layout).toBe('cards');
    expect(paths(asOwner.body)).toContain('projects/secret.md');
  });

  it('canEdit follows the page role: editors yes, viewers no, a restricted page only with an edit grant', async () => {
    const canEdit = (r: BaseQueryResponse) => Object.fromEntries(r.rows.map((x) => [x.path, x.canEdit]));
    expect(Object.values(canEdit((await get(`/api/pages/${ids['Projects.base']}/base`, 'viewer')).body)).every((v) => v === false)).toBe(true);
    expect(canEdit((await get(`/api/pages/${ids['Projects.base']}/base`, 'editor')).body)['projects/alpha.md']).toBe(true);
    const g = canEdit((await get(`/api/pages/${ids['Projects.base']}/base`, 'granted')).body);
    expect(g['projects/secret.md']).toBe(true);
    expect(g['projects/alpha.md']).toBe(true);
  });

  it('the SQL prefilter keeps every row the evaluator keeps', async () => {
    const statements = [
      'file.inFolder("projects")',
      'file.hasTag("work")',
      '!file.hasTag("archived")',
      'status == "todo"',
      'status != "done"',
      'owner.contains("an")',
      'file.ext == "md"',
      'file.folder == "projects"',
      'file.name == "alpha.md"',
      'file.hasProperty("due")',
      'due < date("2026-10-15")',
      'status == "todo" || file.hasTag("work")',
      '!(status == "todo")',
    ];

    for (const st of statements) {
      const config = parseBaseConfig(`filters:\n  and:\n    - '${st.replace(/'/g, "''")}'\n`).config!;
      const viaEngine = await queryBase({ space: slug, config, viewer: userViewer(owner), spaceEditor: true, tokenMayWrite: true, thisPageId: null });
      const params: unknown[] = [slug];
      const sql = prefilterSql([config.filters], params);
      const sqlRows = await query<{ path: string }>(`SELECT p.path FROM pages_index p WHERE p.space_slug = $1 AND p.kind <> 'folder' AND ${sql}`, params);
      const kept = new Set(sqlRows.map((r) => r.path));

      for (const row of viaEngine.rows) expect(kept.has(row.path), `${st}: ${row.path}`).toBe(true);
    }

    // Exact ones are exact: the tag / folder / extension statements match the same set in SQL and in the engine.
    for (const st of ['file.hasTag("work")', '!file.hasTag("archived")', 'file.inFolder("projects")', 'file.folder == "projects"']) {
      const config = parseBaseConfig(`filters: '${st}'\n`).config!;
      const viaEngine = await queryBase({ space: slug, config, viewer: userViewer(owner), spaceEditor: true, tokenMayWrite: true, thisPageId: null });
      const params: unknown[] = [slug];

      const sqlRows = await query<{ path: string }>(
        `SELECT p.path FROM pages_index p WHERE p.space_slug = $1 AND p.kind <> 'folder' AND NOT (p.path LIKE '\\_templates/%') AND ${prefilterSql([config.filters], params)}`,
        params,
      );

      expect(sqlRows.map((r) => r.path).sort(), st).toEqual(viaEngine.rows.map((r) => r.path).sort());
    }
  });


  it('a broken file answers a readable error; the file is never rewritten by viewing', async () => {
    const before = await readStoredText(slug, 'Broken.base');
    const r = await get(`/api/pages/${ids['Broken.base']}/base`, 'viewer');
    expect(r.status).toBe(200);
    expect(r.body.error?.message).toMatch(/not valid YAML/);
    expect(r.body.error?.line).toBe(3);
    expect(await readStoredText(slug, 'Broken.base')).toBe(before);
  });

  it('a ```base block preview sees `this` = the embedding page', async () => {
    const source = 'filters: file.hasLink(this.file)\nviews:\n  - type: list\n    name: Links here\n';
    const r = await send<BaseQueryResponse>('POST', `/api/spaces/${slug}/base/preview`, 'viewer', { source, pageId: ids['projects/beta.md'] });
    expect(r.status).toBe(200);
    expect(r.body.layout).toBe('list');
    expect(r.body.rows.map((x) => x.path)).toEqual(['projects/alpha.md']);
    const other = await send<BaseQueryResponse>('POST', `/api/spaces/${slug}/base/preview`, 'viewer', { source, pageId: ids['projects/secret.md'] });
    expect(other.status).toBe(404);
  });

  it('file.folder shows the folder page title in the web answer; the path stays for agents and in filters', async () => {
    const source = 'filters: file.inFolder("ops")\nviews:\n  - type: table\n    name: T\n    order:\n      - file.name\n      - file.folder\n';
    const r = await send<BaseQueryResponse>('POST', `/api/spaces/${slug}/base/preview`, 'viewer', { source, pageId: ids['projects/beta.md'] });
    expect(r.status).toBe(200);
    const folder = (p: string) => r.body.rows.find((x) => x.path === p)!.cells['file.folder'];
    expect(folder('ops/index.md')).toEqual({ t: 'text', v: 'Operations hub' });
    expect(folder('ops/runbooks/restart.md')).toEqual({ t: 'text', v: 'Operations hub / runbooks' }); // no page for runbooks: its slug
    // The same query without the display option (agents, MCP): the path.
    const config = parseBaseConfig(source).config!;
    const plain = await queryBase({ space: slug, config, viewer: userViewer(viewer), spaceEditor: false, tokenMayWrite: false, thisPageId: null });
    expect(plain.rows.find((x) => x.path === 'ops/runbooks/restart.md')!.cells['file.folder']).toEqual({ t: 'text', v: 'ops/runbooks' });
  });


  it('MCP sotai_query_base and sotai_read_page: the agent\'s own ACL, compact values', async () => {
    const call = async (actor: McpActor, name: string, args: Record<string, unknown>) => {
      const server = buildSotaiMcpServer(actor);
      const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
      const client = new Client({ name: 'test', version: '1.0.0' });
      await Promise.all([client.connect(clientTransport), server.connect(serverTransport)]);

      try {
        return await client.callTool({ name, arguments: args });
      } finally {
        await client.close();
      }
    };

    const actor: McpActor = { user: viewer, scopes: ['read'], tokenId: 'bases-viewer' };
    const r = await call(actor, 'sotai_query_base', { id: ids['Projects.base'] });
    expect(r.isError).toBeFalsy();
    const sc = r.structuredContent as { rows: Array<{ path: string; values: Record<string, unknown> }>; groups: unknown[] };
    expect(sc.rows.map((x) => x.path).filter((p) => p.endsWith('.md')).sort()).toEqual(['projects/alpha.md', 'projects/beta.md', 'projects/gamma.md', 'projects/nostatus.md']);
    expect(sc.rows.find((x) => x.path === 'projects/alpha.md')!.values.due).toBe('2026-10-01');
    expect(JSON.stringify(r)).not.toContain('eve');
    expect((await call(actor, 'sotai_query_base', { id: ids['projects/alpha.md'] })).isError).toBe(true);
    const read = await call(actor, 'sotai_read_page', { id: ids['Projects.base'] });
    expect(JSON.stringify(read.structuredContent)).toContain('sotai_query_base');
  });
});
