/**
 * Formula columns and workbook sheets (ADR 0032), read through the real system:
 * real PostgreSQL, the real Fastify routes with real sessions and a personal
 * token, and real MCP tool calls. Items S, Q, A, R of docs/workbook/failure-list.md.
 * Each test name starts with its failure id. Run:
 *
 *   DATABASE_URL=<test database url> FOLIO_SECRET=<test secret> \
 *     npx vitest run server/tables/workbook.test.ts --no-file-parallelism
 *
 * Marker numbers: 4217 and 9186 live only in the table the reader may not read.
 * If either shows up in a response for that reader, the item failed.
 */
import { describe, expect, it } from 'vitest';
import type { TableRow } from '../../shared/contracts.js';
import { isTableParseError, parseTableFile } from '../../shared/tables/index.js';
import { query } from '../db/pool.js';
import { deleteTestSpace } from '../db/testSchema.js';
import { createShareLink } from '../shares.js';
import { setSpacePublicSettings } from '../publicSites.js';
import * as storage from '../fixture.js';
import { as, call, ok, text as resultText } from '../mcpBuilders/fixture.js';
import * as service from './service.js';
import { withFormulaValues } from './formulas.js';
import { setSpace, useWorkbookWorld, SECRET_COSTS, col, http, ids, makeTable, owner, readRows, reader, readerToken, restrictToOwner, row, siteAdmin, space, stamp, valuesOf } from './workbook.fixture.js';

useWorkbookWorld();

describe('A: a reader never gets data from a table they cannot read', () => {
  const leaks = (text: string) => SECRET_COSTS.filter((marker) => text.includes(marker));

  it('A01_on_every_read_path_a_reader_without_access_to_the_referenced_table_sees_no_data_from_it', async () => {
    // The control: the owner sees the secret costs through the same formula.
    expect(valuesOf(await readRows('owner', ids.orders), 'cost')).toEqual([4217, 9186]);

    const bodies: Record<string, string> = {};
    bodies['GET /api/tables/:id'] = (await http('reader', 'GET', `/api/tables/${ids.orders}`)).text;
    bodies['GET /rows'] = (await http('reader', 'GET', `/api/tables/${ids.orders}/rows`)).text;
    bodies['GET /rows?q'] = (await http('reader', 'GET', `/api/tables/${ids.orders}/rows?q=4217`)).text;

    for (const format of ['csv', 'tsv', 'md', 'json', 'yaml']) bodies[`export ${format}`] = (await http('reader', 'GET', `/api/tables/${ids.orders}/export?format=${format}`)).text;
    bodies['mcp query'] = resultText(await call(as(reader), 'sotai_table_query', { id: ids.orders }));
    bodies['mcp query markdown'] = resultText(await call(as(reader), 'sotai_table_query', { id: ids.orders, format: 'markdown' }));
    bodies['mcp query q'] = resultText(await call(as(reader), 'sotai_table_query', { id: ids.orders, q: '9186' }));
    bodies['mcp fetch'] = resultText(await call(as(reader), 'sotai_fetch', { id: ids.orders }));
    bodies['page markdown'] = (await http('reader', 'GET', `/api/pages/${ids.orders}`)).text;

    // These two carry no cell of the denied column (a page file, a search that matched nothing).
    const withoutCells = new Set(['page markdown', 'GET /rows?q', 'mcp query q']);

    for (const [path, body] of Object.entries(bodies)) {
      expect(body.length, `${path} answered`).toBeGreaterThan(0);
      expect(leaks(body), `${path} leaked ${leaks(body).join(',')}: ${body.slice(0, 300)}`).toEqual([]);

      // The path answered with the table and the guard named itself: a refusal for some other reason would not show this.
      if (!withoutCells.has(path)) expect(body, `${path} shows why the cell is empty`).toContain('#NO_ACCESS');
    }

    // The reader still gets the sheet they may read, and the denied cells say why.
    const rows = await readRows('reader', ids.orders);
    expect(valuesOf(rows, 'line')).toEqual([30, 24]);
    expect(valuesOf(rows, 'cost')).toEqual(['#NO_ACCESS', '#NO_ACCESS']);
    // A search for a number held only by the secret table finds nothing.
    expect(((await http('reader', 'GET', `/api/tables/${ids.orders}/rows?q=4217`)).json().rows as TableRow[]).length).toBe(0);
    // The reader cannot read the secret table itself.
    expect((await http('reader', 'GET', `/api/tables/${ids.secret}`)).status).toBeGreaterThanOrEqual(400);
  });

  it('A02_forbidden_deleted_and_never_existing_pages_look_the_same_to_a_reader', async () => {
    const doomed = await makeTable('Doomed', [col('sku', 'text'), col('cost', 'number')], [row('d0000001', { sku: 'A-17', cost: 555 })]);

    const probe = await makeTable(
      'Probe',
      [
        col('sku', 'text'),
        col('forbidden', 'formula', { formula: 'sheets.s.map(value.cost).sum()', sheets: { s: ids.secret } }),
        col('deleted', 'formula', { formula: 'sheets.s.map(value.cost).sum()', sheets: { s: doomed } }),
        col('missing', 'formula', { formula: 'sheets.s.map(value.cost).sum()', sheets: { s: '01J0NEVEREXISTED0000000000' } }),
      ],
      [row('x0000001', { sku: 'A-17' })],
    );

    expect(valuesOf(await readRows('reader', probe), 'deleted'), 'control: the reader can read the page before it is deleted').toEqual([555]);
    await storage.deletePage(doomed);
    const [seenByReader] = await readRows('reader', probe);
    expect([seenByReader!.values.forbidden, seenByReader!.values.deleted, seenByReader!.values.missing]).toEqual(['#NO_ACCESS', '#NO_ACCESS', '#NO_ACCESS']);
    // The owner may read the secret table, so only the deleted and the never-existing page are errors, and the same one.
    const [seenByOwner] = await readRows('owner', probe);
    expect(seenByOwner!.values.forbidden).toBe(13403);
    expect([seenByOwner!.values.deleted, seenByOwner!.values.missing]).toEqual(['#NO_ACCESS', '#NO_ACCESS']);
    const viaMcp = ok<{ rows: TableRow[] }>(await call(as(reader), 'sotai_table_query', { id: probe }));
    expect([viaMcp.rows[0]!.values.forbidden, viaMcp.rows[0]!.values.deleted, viaMcp.rows[0]!.values.missing]).toEqual(['#NO_ACCESS', '#NO_ACCESS', '#NO_ACCESS']);
  });

  it('A03_a_reader_cannot_reach_table_c_through_table_b_when_they_can_read_b_and_not_c', async () => {
    const tableB = await makeTable('Relay B', [col('sku', 'text'), col('leak', 'formula', { formula: 'sheets.secret.map(value.cost).sum()', sheets: { secret: ids.secret } })], [row('b0000001', { sku: 'A-17' })]);
    const tableA = await makeTable('Relay A', [col('sku', 'text'), col('via_b', 'formula', { formula: 'sheets.b.map(value.leak).sum()', sheets: { b: tableB } }), col('b_sku', 'formula', { formula: 'sheets.b.map(value.sku).join(",")', sheets: { b: tableB } })], [row('a0000001', { sku: 'A-17' })]);
    // The control: the owner reads C through B.
    expect(valuesOf(await readRows('owner', tableA), 'via_b')).toEqual([13403]);
    expect(valuesOf(await readRows('owner', tableB), 'leak')).toEqual([13403]);
    // The reader reads B and A, and gets no number built from C.
    expect(valuesOf(await readRows('reader', tableB), 'leak')).toEqual(['#NO_ACCESS']);
    const viaA = await http('reader', 'GET', `/api/tables/${tableA}`);
    expect(viaA.json().rows[0].values.via_b).toBe('#NO_ACCESS');
    expect(viaA.text).not.toContain('13403');
    expect(leaks(viaA.text)).toEqual([]);
    const mcp = resultText(await call(as(reader), 'sotai_table_query', { id: tableA }));
    expect(mcp).not.toContain('13403');
    expect(leaks(mcp)).toEqual([]);
  });

  it('A04_a_share_link_guest_and_an_anonymous_reader_get_no_data_from_another_sheet', async () => {
    const token = (await createShareLink(ids.orders, owner.id, 'view', 'http://sotai.test')).url.split('/share/')[1]!;
    const shared = await http('anonymous', 'GET', `/api/share/${token}`);
    expect(shared.status, shared.text.slice(0, 200)).toBe(200);
    expect(leaks(shared.text)).toEqual([]);
    const markdown = (shared.json() as { page?: { markdown?: string } }).page?.markdown ?? '';
    const parsed = parseTableFile(markdown);
    expect(isTableParseError(parsed), 'the guest receives the table file').toBe(false);

    if (!isTableParseError(parsed)) {
      expect(valuesOf(parsed.rows, 'line').map((v) => v ?? null)).toEqual([null, null]);
      expect(valuesOf(parsed.rows, 'cost').map((v) => v ?? null)).toEqual([null, null]);
    }

    // The table read routes need a session: the guest's token is not a credential for them.
    for (const url of [`/api/tables/${ids.orders}`, `/api/tables/${ids.orders}/rows`, `/api/tables/${ids.orders}/export?format=csv`]) {
      const res = await http('anonymous', 'GET', url);
      expect(res.status, url).toBeGreaterThanOrEqual(401);
      expect(leaks(res.text)).toEqual([]);
    }

    const withToken = await http('anonymous', 'GET', `/api/tables/${ids.orders}?share=${token}`);
    expect(withToken.status).toBeGreaterThanOrEqual(401);
  });

  it('A04b_a_public_site_visitor_gets_no_data_from_a_restricted_table_through_the_agent_tools', async () => {
    const pubSpace = (await storage.createSpace(`Workbook public ${stamp}`, owner.id)).slug;

    try {
      await storage.setMembership(pubSpace, owner.id, 'admin');
      const savedSpace = space;
      setSpace(pubSpace);
      let orders: string;
      let secret: string;

      try {
        secret = await makeTable('Pub secret', [col('sku', 'text'), col('cost', 'number')], [row('s0000001', { sku: 'A-17', cost: 4217 })]);
        await restrictToOwner(secret);
        orders = await makeTable('Pub orders', [col('sku', 'text'), col('cost', 'formula', { formula: 'sheets.secret.map(value.cost).sum()', sheets: { secret } })], [row('o0000001', { sku: 'A-17' })]);
      } finally {
        setSpace(savedSpace);
      }

      await storage.setSpaceVisibility(pubSpace, 'public');
      await setSpacePublicSettings(pubSpace, { subdomain: null, domain: null, allowDownload: false, allowAssistant: true });
      const visitor = (await storage.findUserById(storage.PUBLIC_VISITOR_USER_ID))!;
      const publicActor = { user: visitor, scopes: ['read' as const], tokenId: 'public-visitor', publicSpace: pubSpace };
      const queried = await call(publicActor, 'sotai_table_query', { id: orders });
      expect(queried.isError, resultText(queried)).toBeFalsy();
      expect(resultText(queried)).not.toContain('4217');
      expect((queried.structuredContent as { rows: TableRow[] }).rows[0]!.values.cost).toBe('#NO_ACCESS');
      const fetched = await call(publicActor, 'sotai_fetch', { id: orders });
      expect(resultText(fetched)).not.toContain('4217');
      // The control: the owner, signed in, does get the number.
      const asOwner = ok<{ rows: TableRow[] }>(await call(as(owner), 'sotai_table_query', { id: orders }));
      expect(asOwner.rows[0]!.values.cost).toBe(4217);
    } finally {
      await deleteTestSpace(pubSpace).catch(() => undefined);
    }
  });

  it('A05_an_agent_token_without_access_to_the_referenced_table_gets_no_data_over_rest_and_mcp', async () => {
    const viaRest = await http({ token: readerToken }, 'GET', `/api/tables/${ids.orders}`);
    expect(viaRest.status, viaRest.text.slice(0, 200)).toBe(200);
    expect(leaks(viaRest.text)).toEqual([]);
    expect(valuesOf(viaRest.json().rows, 'cost')).toEqual(['#NO_ACCESS', '#NO_ACCESS']);
    const csv = await http({ token: readerToken }, 'GET', `/api/tables/${ids.orders}/export?format=csv`);
    expect(leaks(csv.text)).toEqual([]);
    const viaMcp = await call({ user: reader, scopes: ['read'], tokenId: 'reader-agent' }, 'sotai_table_query', { id: ids.orders });
    expect(leaks(resultText(viaMcp))).toEqual([]);
    expect((viaMcp.structuredContent as { rows: TableRow[] }).rows.map((r) => r.values.cost)).toEqual(['#NO_ACCESS', '#NO_ACCESS']);
    // The reader's agent cannot ask for the secret table directly either.
    expect((await call(as(reader), 'sotai_table_query', { id: ids.secret })).isError).toBe(true);
  });

  it('A06_a_reference_to_a_page_that_is_not_a_table_shows_no_access', async () => {
    const id = await makeTable('Doc ref', [col('sku', 'text'), col('note', 'formula', { formula: 'sheets.d.map(value.sku).join(",")', sheets: { d: ids.doc } })], [row('n0000001', { sku: 'A-17' })]);
    expect(valuesOf(await readRows('owner', id), 'note')).toEqual(['#NO_ACCESS']);
    expect(valuesOf(await readRows('reader', id), 'note')).toEqual(['#NO_ACCESS']);
  });

  it('A07_a_caller_that_passes_no_reader_gets_no_access_and_no_sheet_data', async () => {
    const queried = await service.queryRows(ids.orders, {});
    expect(valuesOf(queried.rows, 'cost')).toEqual(['#NO_ACCESS', '#NO_ACCESS']);
    expect(valuesOf(queried.rows, 'line')).toEqual(['#NO_ACCESS', '#NO_ACCESS']);
    expect(queried.sheetsRead).toEqual([]);

    for (const format of ['csv', 'json', 'yaml'] as const) {
      const exported = await service.exportTable(ids.orders, { format });
      expect(exported.data, format).toContain('#NO_ACCESS');
      expect(leaks(exported.data), format).toEqual([]);
      expect(exported.sheetsRead).toEqual([]);
    }

    // The shell with an absent reader never even loads a sheet.
    let loaded = 0;
    const doc = await storage.readFreshTableDoc(ids.orders);

    const result = await withFormulaValues(ids.orders, doc, undefined, async () => {
      loaded += 1;
      throw new Error('must not load');
    });

    expect(loaded).toBe(0);
    expect(valuesOf(result.rows, 'cost')).toEqual(['#NO_ACCESS', '#NO_ACCESS']);
  });

  it('A08_the_content_read_audit_names_each_page_a_read_used_and_no_page_it_did_not_use', async () => {
    const auditedResources = async (since: number) =>
      (await query<{ meta: { resource: string } | string }>("SELECT meta FROM audit_log WHERE action = 'access.admin_read' AND id > $1 ORDER BY id", [since])).map((r) =>
        typeof r.meta === 'string' ? (JSON.parse(r.meta) as { resource: string }).resource : r.meta.resource,
      );

    const lastId = async () => Number((await query<{ id: string }>('SELECT COALESCE(MAX(id), 0) AS id FROM audit_log'))[0]!.id);

    // An instance admin with no role in the space opens the table: an admin read, which is audited.
    let since = await lastId();
    expect((await http('siteAdmin', 'GET', `/api/tables/${ids.orders}`)).status).toBe(200);
    const used = [...new Set(await auditedResources(since))].sort();
    expect(used).toEqual([ids.orders, ids.prices, ids.secret].sort());

    // A reader who is denied a sheet did not use it: the audit has nothing to say about a plain member.
    since = await lastId();
    await readRows('reader', ids.orders);
    expect(await auditedResources(since)).toEqual([]);
  });

  it('A08b_a_read_that_never_uses_a_declared_sheet_does_not_record_that_sheet_in_the_audit', async () => {
    const auditedResources = async (since: number) =>
      (await query<{ meta: { resource: string } | string }>("SELECT meta FROM audit_log WHERE action = 'access.admin_read' AND id > $1 ORDER BY id", [since])).map((r) =>
        typeof r.meta === 'string' ? (JSON.parse(r.meta) as { resource: string }).resource : r.meta.resource,
      );

    const lastId = async () => Number((await query<{ id: string }>('SELECT COALESCE(MAX(id), 0) AS id FROM audit_log'))[0]!.id);
    // A column may declare a sheet that its expression never names.
    const unusedSheet = await makeTable('Declares an unused sheet', [col('qty', 'number'), col('double', 'formula', { formula: 'qty * 2', sheets: { extra: ids.prices } })], [row('u0000001', { qty: 2 })]);
    const since = await lastId();
    expect((await http('siteAdmin', 'GET', `/api/tables/${unusedSheet}`)).status).toBe(200);
    expect([...new Set(await auditedResources(since))]).toEqual([unusedSheet]);
  });

  it('A09_access_revoked_after_a_read_gives_no_data_on_the_next_read', async () => {
    const guarded = await makeTable('Guarded costs', [col('sku', 'text'), col('cost', 'number')], [row('g0000001', { sku: 'A-17', cost: 4217 })]);
    const viewer = await makeTable('Guarded view', [col('sku', 'text'), col('cost', 'formula', { formula: 'sheets.g.map(value.cost).sum()', sheets: { g: guarded } })], [row('v0000001', { sku: 'A-17' })]);
    await restrictToOwner(guarded, [reader]);
    expect(valuesOf(await readRows('reader', viewer), 'cost'), 'granted').toEqual([4217]);
    const granted = ok<{ rows: TableRow[] }>(await call(as(reader), 'sotai_table_query', { id: viewer }));
    expect(valuesOf(granted.rows, 'cost')).toEqual([4217]);

    await restrictToOwner(guarded, []);
    expect(valuesOf(await readRows('reader', viewer), 'cost'), 'revoked, REST').toEqual(['#NO_ACCESS']);
    const revoked = ok<{ rows: TableRow[] }>(await call(as(reader), 'sotai_table_query', { id: viewer }));
    expect(valuesOf(revoked.rows, 'cost'), 'revoked, MCP').toEqual(['#NO_ACCESS']);
    expect((await http('reader', 'GET', `/api/tables/${viewer}/export?format=csv`)).text).not.toContain('4217');
  });
});

// ---------------------------------------------------------------------------
// R: references
// ---------------------------------------------------------------------------
