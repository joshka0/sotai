/**
 * Round 26 (DATA TABLES) — end-to-end smoke test for the eight new
 * sotai_table_* MCP tools (spec §9), plus sotai_create_page's/sotai_update_page's
 * table-aware extensions. There is no pre-existing MCP test harness in this
 * codebase (server/mcp.ts had zero test files before this round) — this
 * establishes one using the SDK's own InMemoryTransport (a linked
 * Client<->Server pair within one process, no HTTP/stdio involved), which
 * exercises the REAL tool registration (names, zod input schemas, JSON-RPC
 * envelope) rather than calling buildSotaiMcpServer's handler closures
 * directly. Everything below routes through server/tables/service.ts
 * underneath (already covered in depth by server/tables/service.test.ts) —
 * this file's job is proving the MCP WIRING (role checks, write-scope gate,
 * schema validation, tool naming) is correct, not re-testing service.ts's
 * own logic.
 */
import { expect, it } from "vitest";
import { admin, agentDocId, call, editor, marker, openDocId, outsider, ownSpace, parsed, privateDocId, restrictedDocId, stamp, tableId, viewer } from './fixture4.js';
import { resultText } from './common0.js';










export function cases4_0():void {


  it('search returns { results: [{ id, title, url }] } as structuredContent and as a JSON string in content', async () => {
    const r = await call(editor, 'sotai_search', { query: marker });
    expect(r.isError).toBeFalsy();
    const body = parsed(r);
    expect(Object.keys(body)).toEqual(['results']);
    expect(r.structuredContent).toEqual(body);
    const hit = body.results.find((x: { id: string }) => x.id === openDocId);
    expect(hit).toEqual({ id: openDocId, title: 'Open handbook', url: `https://sotai.example.com/s/${ownSpace}/p/${openDocId}` });
    expect((r.content as unknown[]).length).toBe(1);
  });


  it('search finds nothing for an empty query and for a word nobody wrote', async () => {
    expect(parsed(await call(editor, 'sotai_search', { query: '   ' }))).toEqual({ results: [] });
    expect(parsed(await call(editor, 'sotai_search', { query: `nothing${stamp}at-all` }))).toEqual({ results: [] });
  });


  it('url falls back to the request origin when PUBLIC_URL is unset', async () => {
    delete process.env.PUBLIC_URL;

    try {
      const body = parsed(await call(editor, 'sotai_search', { query: marker }, { origin: 'http://wiki.local:4871' }));
      expect(body.results.find((x: { id: string }) => x.id === openDocId).url).toBe(`http://wiki.local:4871/s/${ownSpace}/p/${openDocId}`);
    } finally {
      process.env.PUBLIC_URL = 'https://sotai.example.com';
    }
  });


  it('fetch returns { id, title, text, url, metadata } with the page as markdown', async () => {
    const r = await call(viewer, 'sotai_fetch', { id: openDocId });
    expect(r.isError).toBeFalsy();
    const body = parsed(r);
    expect(r.structuredContent).toEqual(body);
    expect(Object.keys(body).sort()).toEqual(['id', 'metadata', 'text', 'title', 'url']);
    expect(body).toMatchObject({ id: openDocId, title: 'Open handbook', url: `https://sotai.example.com/s/${ownSpace}/p/${openDocId}` });
    expect(body.text).toContain(`The ${marker} lives here.`);
    expect(body.metadata).toMatchObject({ space: ownSpace, kind: 'doc' });
    expect(body.metadata.path).toMatch(/\.md$/);
    expect(Number.isNaN(Date.parse(body.metadata.updatedAt))).toBe(false);
  });


  it('fetch renders a data table as a markdown table', async () => {
    const editorClient = await call(editor, 'sotai_fetch', { id: tableId });
    // Empty table: header and the row count line.
    expect(parsed(editorClient).text).toContain('| Species |');
    expect(parsed(editorClient).text).toContain('0 of 0 row(s) shown');
    expect(parsed(editorClient).metadata.kind).toBe('table');
  });


  it("someone else's private space is neither searched nor fetched, and fetch answers like for an id that does not exist", async () => {
    const found = parsed(await call(editor, 'sotai_search', { query: marker }));
    expect(found.results.map((x: { id: string }) => x.id)).not.toContain(privateDocId);
    const hidden = await call(editor, 'sotai_fetch', { id: privateDocId });
    const missing = await call(editor, 'sotai_fetch', { id: 'no-such-page-id' });
    expect(hidden.isError).toBe(true);
    expect(missing.isError).toBe(true);
    expect(resultText(hidden)).toBe('page not found');
    expect(resultText(hidden)).toBe(resultText(missing));
    // An outsider with no membership anywhere sees nothing at all.
    expect(parsed(await call(outsider, 'sotai_search', { query: marker }))).toEqual({ results: [] });
    expect(resultText(await call(outsider, 'sotai_fetch', { id: openDocId }))).toBe('page not found');
  });


  it('page-level access: a restricted page is searched and fetched only by those it is shared with', async () => {
    const forEditor = parsed(await call(editor, 'sotai_search', { query: marker })).results.map((x: { id: string }) => x.id);
    const forViewer = parsed(await call(viewer, 'sotai_search', { query: marker })).results.map((x: { id: string }) => x.id);
    expect(forEditor).toContain(restrictedDocId);
    expect(forViewer).not.toContain(restrictedDocId);
    expect(forViewer).toContain(openDocId);
    expect((await call(editor, 'sotai_fetch', { id: restrictedDocId })).isError).toBeFalsy();
    const denied = await call(viewer, 'sotai_fetch', { id: restrictedDocId });
    expect(denied.isError).toBe(true);
    expect(resultText(denied)).toBe('page not found');
  });


  it('.agent pages are visible to a space admin and invisible to an editor, in search and in fetch', async () => {
    const forAdmin = parsed(await call(admin, 'sotai_search', { query: marker })).results.map((x: { id: string }) => x.id);
    const forEditor = parsed(await call(editor, 'sotai_search', { query: marker })).results.map((x: { id: string }) => x.id);
    expect(forAdmin).toContain(agentDocId);
    expect(forEditor).not.toContain(agentDocId);
    expect(parsed(await call(admin, 'sotai_fetch', { id: agentDocId })).text).toContain('is a rule');
    const denied = await call(editor, 'sotai_fetch', { id: agentDocId });
    expect(denied.isError).toBe(true);
    expect(resultText(denied)).toBe('page not found');
  });


  it('every read tool answers with structuredContent that matches its outputSchema (the client validates it) and keeps the JSON text', async () => {
    const check = async (name: string, args: Record<string, unknown>) => {
      const r = await call(editor, name, args);
      expect(r.isError, `${name}: ${resultText(r)}`).toBeFalsy();
      expect(r.structuredContent, `${name} structuredContent`).toBeTruthy();
      expect(resultText(r), `${name} text`).toBeTruthy();

      return r.structuredContent as Record<string, any>;
    };

    const spaces = await check('sotai_list_spaces', {});
    expect(spaces.spaces.map((x: { slug: string }) => x.slug)).toContain(ownSpace);
    const tree = await check('sotai_list_tree', { space: ownSpace });
    expect(tree.tree.length).toBeGreaterThan(0);
    expect(await check('sotai_read_page', { id: openDocId })).toMatchObject({ id: openDocId, markdown: expect.stringContaining(marker) });
    expect((await check('sotai_search_pages', { query: marker })).hits.map((x: { id: string }) => x.id)).toContain(openDocId);
    expect((await check('sotai_get_backlinks', { id: openDocId })).backlinks).toEqual([]);
    expect(await check('sotai_get_page_metadata', { id: openDocId })).toMatchObject({ id: openDocId, headings: expect.any(Array), links: expect.any(Array), properties: expect.any(Object) });
    expect(await check('sotai_list_unresolved_links', { space: ownSpace })).toMatchObject({ links: expect.any(Array), total: expect.any(Number) });
    expect(await check('sotai_list_orphans', { space: ownSpace })).toMatchObject({ pages: expect.any(Array) });
    expect(await check('sotai_resolve_url', { url: `/s/${ownSpace}/p/${openDocId}` })).toMatchObject({ id: openDocId, parentPathForChildren: expect.any(String) });
    expect((await check('sotai_table_list', { space: ownSpace })).tables.map((x: { id: string }) => x.id)).toContain(tableId);
    expect(await check('sotai_table_schema', { id: tableId })).toMatchObject({ rowCount: 0, columns: [expect.objectContaining({ id: 'species' })] });
    expect(await check('sotai_table_query', { id: tableId })).toMatchObject({ total: 0, rows: [] });
    expect(await check('sotai_table_query', { id: tableId, format: 'markdown' })).toMatchObject({ total: 0, markdown: expect.stringContaining('Species') });
  });
}
