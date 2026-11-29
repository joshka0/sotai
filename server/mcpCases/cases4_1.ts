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
import { type McpActor } from "../mcp.js";
import type { User } from "../../shared/contracts.js";
import { admin, call, editor, marker, openDocId, ownSpace, parsed } from './fixture4.js';
import { connectedClient, resultText } from './common0.js';



export function cases4_1():void {


  it('write tools return the changed page as structuredContent too (docs, boards, sotai_board_ops, tables)', async () => {
    const writer: McpActor = { user: admin, scopes: ['read', 'write'], tokenId: 'test-sf-writer' };
    const { client, close } = await connectedClient(writer);

    const run = async (name: string, args: Record<string, unknown>) => {
      const r = await client.callTool({ name, arguments: args });
      expect(r.isError, `${name}: ${resultText(r)}`).toBeFalsy();
      expect(r.structuredContent, `${name} structuredContent`).toBeTruthy();

      return r.structuredContent as Record<string, any>;
    };

    try {
      await client.listTools(); // the client validates every later result against the cached outputSchema
      const doc = await run('sotai_create_page', { space: ownSpace, parentPath: '', title: 'Structured doc', markdown: '# Structured doc\n\nBody.\n' });
      expect(doc).toMatchObject({ kind: 'doc', title: 'Structured doc' });
      expect(await run('sotai_update_page', { id: doc.id, markdown: '# Structured doc\n\nChanged.\n' })).toMatchObject({ id: doc.id });
      const board = await run('sotai_create_board', { space: ownSpace, parentPath: '', title: 'Structured board', sketch: { nodes: [{ id: 'a', type: 'rectangle', label: 'A', x: 0, y: 0 }, { id: 'b', type: 'rectangle', label: 'B', x: 300, y: 40 }], edges: [{ from: 'a', to: 'b' }] } });
      expect(board).toMatchObject({ kind: 'board' });
      expect(await run('sotai_update_board', { id: board.id, sketch: { nodes: [{ id: 'a', type: 'rectangle', label: 'A', x: 0, y: 0 }], edges: [] } })).toMatchObject({ id: board.id });
      const shapeId = (await run('sotai_read_page', { id: board.id })).scene.shapes[0].id as string;
      expect(await run('sotai_board_ops', { id: board.id, ops: [{ op: 'move', ids: [shapeId], dx: 20, dy: 0 }] })).toHaveProperty('summary');
      const table = await run('sotai_table_create', { space: ownSpace, parentPath: '', title: 'Structured table', columns: [{ name: 'Name', type: 'text' }] });
      const added = await run('sotai_table_add_column', { id: table.id, name: 'Count', type: 'number' });
      expect(added).toMatchObject({ name: 'Count', type: 'number' });
      const inserted = await run('sotai_table_insert', { id: table.id, rows: [{ name: 'x', count: 1 }] });
      expect(inserted.rows).toHaveLength(1);
      expect(await run('sotai_table_update', { id: table.id, rowId: inserted.rows[0].id, values: { count: 2 } })).toMatchObject({ id: inserted.rows[0].id });
      expect(await run('sotai_table_update', { id: table.id, filter: { op: 'and', rules: [] }, limit: 10, values: { count: 3 } })).toMatchObject({ affected: 1 });
      expect(await run('sotai_table_delete', { id: table.id, rowIds: [inserted.rows[0].id] })).toMatchObject({ affected: 1 });
    } finally {
      await close();
    }
  });


  it('a disabled user searches and fetches nothing', async () => {
    const disabled = { ...editor, disabled: true } as User;
    expect(parsed(await call(disabled, 'sotai_search', { query: marker }))).toEqual({ results: [] });
    expect((await call(disabled, 'sotai_fetch', { id: openDocId })).isError).toBe(true);
  });
}
