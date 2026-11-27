import { readStoredText } from '../content/fixture.js';
/**
 * Obsidian Bases (server/bases/**), real PG + real files, the editing part: a cell
 * edit is a properties PUT (etag / 409 / roles); the visual editor's write keeps
 * comments and unknown keys (etag / 409 / roles / invalid YAML); POST /api/pages
 * creates a base. These tests write to the seeded space; the read-only tests are in
 * bases.test.ts and the fixture is in bases.testApp.ts.
 */
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BaseQueryResponse, BaseSourceResponse } from '../../shared/bases/types.js';
import { parseBaseConfig } from '../../shared/bases/parse.js';
import * as storage from '../fixture.js';
import { PROJECTS_BASE, setUpBasesFixture, tearDownBasesFixture } from './bases.testApp.js';

describe('bases: a view over the pages the reader may open (real PG)', () => {
  let teardownSchema: () => Promise<void>;
  let app: FastifyInstance;
  let slug: string;
  let ids: Record<string, string>;
  let auth: Record<string, Record<string, string>>;

  beforeAll(async () => {
    ({ teardownSchema, app, slug, ids, auth } = await setUpBasesFixture());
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

  it('editing a cell is a properties PUT: the base shows the new value; a stale etag is a 409; a viewer is refused', async () => {
    const id = ids['projects/beta.md'];
    const props = await get<{ properties: Record<string, unknown>; etag: string; canEdit: boolean; foreign: string[] }>(`/api/pages/${id}/properties`, 'editor');
    expect(props.body.canEdit).toBe(true);
    // `status: todo` on a document is a foreign value of Sotai's own `status` key: read-only (the UI says so).
    expect(props.body.foreign).toContain('status');
    const next = { ...props.body.properties, owner: 'carol' };
    expect((await send('PUT', `/api/pages/${id}/properties`, 'viewer', { properties: next, etag: props.body.etag })).status).toBe(403);
    const put = await send<{ error?: string }>('PUT', `/api/pages/${id}/properties`, 'editor', { properties: next, etag: props.body.etag });
    expect(put.status, JSON.stringify(put.body)).toBe(200);
    expect((await send('PUT', `/api/pages/${id}/properties`, 'editor', { properties: { ...next, owner: 'dan' }, etag: props.body.etag })).status).toBe(409);
    const after = await get(`/api/pages/${ids['Projects.base']}/base`, 'editor');
    expect(after.body.rows.find((r) => r.id === id)!.cells.owner).toEqual({ t: 'text', v: 'carol' });
    const raw = await readStoredText(slug, 'projects/beta.md');
    expect(raw).toContain('owner: carol');
    expect(raw).toContain('status: todo');
    expect(raw).toContain('# Beta');
  });

  it('the visual editor writes back keeping comments; etag, roles and validity are checked', async () => {
    const id = ids['Projects.base'];
    const src = await get<BaseSourceResponse>(`/api/pages/${id}/base/source`, 'editor');
    expect(src.body.canEdit).toBe(true);
    expect((await get<BaseSourceResponse>(`/api/pages/${id}/base/source`, 'viewer')).body.canEdit).toBe(false);
    const config = src.body.config!;
    config.views[1] = { ...config.views[1], sort: [{ property: 'owner', direction: 'DESC' }] };
    expect((await send('PUT', `/api/pages/${id}/base`, 'viewer', { etag: src.body.etag, config })).status).toBe(403);
    const ok = await send('PUT', `/api/pages/${id}/base`, 'editor', { etag: src.body.etag, config });
    expect(ok.status).toBe(200);
    const text = (await storage.readBaseRaw(id)).text;
    expect(text).toContain('# Projects of the team');
    expect(text).toContain('  # grouped by status\n  - type: table\n    name: By status\n    order: [file.name, status, owner, due, formula.late]');
    expect(text).toContain('direction: DESC');
    expect(ok.body.etag).not.toBe(src.body.etag);
    expect((await send('PUT', `/api/pages/${id}/base`, 'editor', { etag: src.body.etag, config })).status).toBe(409);
    expect((await send('PUT', `/api/pages/${id}/base`, 'editor', { etag: ok.body.etag, source: 'views: [unclosed' })).status).toBe(400);
    const raw = await send('PUT', `/api/pages/${id}/base`, 'editor', { etag: ok.body.etag, source: PROJECTS_BASE });
    expect(raw.status).toBe(200);
    expect(raw.body.source).toBe(PROJECTS_BASE);
  });


  it('POST /api/pages creates a base (starter or given YAML), named by its title', async () => {
    const created = await send<{ id: string; path: string; kind: string; title: string }>('POST', '/api/pages', 'editor', { space: slug, parentPath: 'projects', title: 'Мої задачі', kind: 'base' });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ kind: 'base', path: 'projects/Мої задачі.base', title: 'Мої задачі' });
    const text = await readStoredText(slug, created.body.path);
    expect(parseBaseConfig(text).config!.filters).toEqual({ and: ['file.inFolder("projects")', 'file.ext == "md"'] });
    // The starter view: name, folder, tags, last updated — newest first.
    expect(parseBaseConfig(text).config!.views[0]).toMatchObject({ type: 'table', order: ['file.name', 'file.folder', 'file.tags', 'file.mtime'], sort: [{ property: 'file.mtime', direction: 'DESC' }] });
    const given = await send<{ id: string; path: string }>('POST', '/api/pages', 'editor', { space: slug, parentPath: '', title: 'From search', kind: 'base', base: 'filters: file.hasTag("work")\n' });
    expect(given.status).toBe(201);
    expect(await readStoredText(slug, given.body.path)).toBe('filters: file.hasTag("work")\n');
    expect((await send('POST', '/api/pages', 'editor', { space: slug, parentPath: '', title: 'Bad', kind: 'base', base: 'views: [' })).status).toBe(400);
    expect((await send('POST', '/api/pages', 'viewer', { space: slug, parentPath: '', title: 'Nope', kind: 'base' })).status).toBe(403);
  });

});
