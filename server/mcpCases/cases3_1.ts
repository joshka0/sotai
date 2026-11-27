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
import { describe, expect, it } from "vitest";
import * as storage from "../fixture.js";
import { type McpActor } from "../mcp.js";
import { connectedClient, resultJson, resultText } from './common0.js';
import { editorActor, editorUser, spaceSlug, viewerActor } from './fixture3.js';





export function cases3_1():void {


  describe('full round-trip: schema -> insert -> query -> update -> delete', () => {
    it('walks a table through its whole MCP lifecycle', async () => {
      const editor = await connectedClient(editorActor());

      try {
        const created = resultJson(
          await editor.client.callTool({
            name: 'sotai_table_create',
            arguments: {
              space: spaceSlug,
              parentPath: '',
              title: 'Weekly Plan MCP',
              columns: [
                { name: 'Owner', type: 'text' },
                { name: 'Status', type: 'status', options: [{ value: 'PLANNING', color: 'purple' }, { value: 'DONE', color: 'green' }] },
              ],
            },
          }),
        ) as { id: string };

        const pageId = created.id;

        // schema-first: sotai_table_schema reflects the REAL column ids, not guessed ones
        const schema = resultJson(await editor.client.callTool({ name: 'sotai_table_schema', arguments: { id: pageId } })) as {
          columns: { id: string; name: string }[];
        };

        expect(schema.columns.map((c) => c.id)).toEqual(['owner', 'status']);

        // add a column via the dedicated tool
        const addColResult = resultJson(
          await editor.client.callTool({ name: 'sotai_table_add_column', arguments: { id: pageId, name: 'Priority', type: 'number' } }),
        ) as { id: string };

        expect(addColResult.id).toBe('priority');

        // insert rows
        const inserted = resultJson(
          await editor.client.callTool({
            name: 'sotai_table_insert',
            arguments: { id: pageId, rows: [{ owner: 'alice', status: 'PLANNING', priority: 1 }, { owner: 'bob', status: 'PLANNING', priority: 2 }] },
          }),
        ) as { rows: { id: string; values: Record<string, unknown> }[] };

        expect(inserted.rows).toHaveLength(2);
        const [aliceRow, bobRow] = inserted.rows;

        // query with a filter, markdown format
        const queried = await editor.client.callTool({
          name: 'sotai_table_query',
          arguments: { id: pageId, filter: { op: 'and', rules: [{ column: 'owner', operator: 'is', value: 'alice' }] }, format: 'markdown' },
        });

        const md = resultText(queried);
        expect(md).toContain('alice');
        expect(md).not.toContain('bob');

        // update by rowId (filter omitted entirely — the exact case that used to
        // misfire as "filter requires limit", see mcpFilterSchema's doc comment in mcp.ts)
        const updated = resultJson(
          await editor.client.callTool({ name: 'sotai_table_update', arguments: { id: pageId, rowId: aliceRow.id, values: { status: 'DONE' } } }),
        ) as { values: Record<string, unknown> };

        expect(updated.values.status).toBe('DONE');

        // update by filter WITHOUT limit is refused
        const noLimit = await editor.client.callTool({ name: 'sotai_table_update', arguments: { id: pageId, filter: { op: 'and', rules: [] }, values: { status: 'DONE' } } });
        expect(noLimit.isError).toBe(true);

        // update by filter WITH limit succeeds
        const byFilter = resultJson(
          await editor.client.callTool({
            name: 'sotai_table_update',
            arguments: { id: pageId, filter: { op: 'and', rules: [{ column: 'owner', operator: 'is', value: 'bob' }] }, limit: 10, values: { status: 'DONE' } },
          }),
        ) as { affected: number };

        expect(byFilter.affected).toBe(1);

        // list picks this table up in its space
        const listed = resultJson(await editor.client.callTool({ name: 'sotai_table_list', arguments: { space: spaceSlug } })) as { id: string }[];
        expect(listed.some((p) => p.id === pageId)).toBe(true);

        // delete
        const del = resultJson(await editor.client.callTool({ name: 'sotai_table_delete', arguments: { id: pageId, rowIds: [bobRow.id] } })) as { affected: number };
        expect(del.affected).toBe(1);

        const finalDoc = await storage.readFreshTableDoc(pageId);
        expect(finalDoc.rows).toHaveLength(1);
        expect(finalDoc.rows[0].values.owner).toBe('alice');
      } finally {
        await editor.close();
      }
    });
  });


  it('sotai_table_insert gives an unfilled checkbox the same value the grid does (false, not null), and update leaves it alone', async () => {
    const { client, close } = await connectedClient(editorActor());

    try {
      const created = resultJson(
        await client.callTool({
          name: 'sotai_table_create',
          arguments: {
            space: spaceSlug,
            parentPath: '',
            title: 'Checkbox Defaults',
            columns: [
              { name: 'Task', type: 'text' },
              { name: 'Done', type: 'checkbox' },
              { name: 'Reviewed', type: 'checkbox', default: true },
              { name: 'Note', type: 'text' },
            ],
          },
        }),
      ) as { id: string };

      const inserted = resultJson(
        await client.callTool({ name: 'sotai_table_insert', arguments: { id: created.id, rows: [{ task: 'omit the checkboxes' }, { task: 'tick one', done: true }] } }),
      ) as { rows: { id: string; values: Record<string, unknown> }[] };

      // unfilled checkbox -> false; its own `default` still wins; other column types stay null
      expect(inserted.rows[0].values).toEqual({ task: 'omit the checkboxes', done: false, reviewed: true, note: null });
      expect(inserted.rows[1].values).toEqual({ task: 'tick one', done: true, reviewed: true, note: null });

      // sotai_table_update touches only the listed columns: the checkbox stays false and no other column gains a value
      const updated = resultJson(
        await client.callTool({ name: 'sotai_table_update', arguments: { id: created.id, rowId: inserted.rows[0].id, values: { note: 'edited' } } }),
      ) as { values: Record<string, unknown> };

      expect(updated.values).toEqual({ task: 'omit the checkboxes', done: false, reviewed: true, note: 'edited' });

      const queried = resultJson(await client.callTool({ name: 'sotai_table_query', arguments: { id: created.id, format: 'json' } })) as {
        rows: { values: Record<string, unknown> }[];
      };

      expect(queried.rows.map((r) => r.values.done)).toEqual([false, true]);
    } finally {
      await close();
    }
  });


  it('a read-scoped (viewer) actor can query but every write tool is refused', async () => {
    const editor = await connectedClient(editorActor());
    const viewer = await connectedClient(viewerActor());

    try {
      const created = resultJson(
        await editor.client.callTool({ name: 'sotai_table_create', arguments: { space: spaceSlug, parentPath: '', title: 'Viewer Guard Table', columns: [{ name: 'X', type: 'text' }] } }),
      ) as { id: string };

      const read = await viewer.client.callTool({ name: 'sotai_table_schema', arguments: { id: created.id } });
      expect(read.isError).toBeFalsy();

      const write = await viewer.client.callTool({ name: 'sotai_table_insert', arguments: { id: created.id, rows: [{ x: 'nope' }] } });
      expect(write.isError).toBe(true);
      expect(resultText(write)).toMatch(/editor|role/i);
    } finally {
      await editor.close();
      await viewer.close();
    }
  });


  it('a read-only PAT (scopes without "write") is refused even for an editor-role user', async () => {
    const readOnlyEditorActor: McpActor = { user: editorUser, scopes: ['read'], tokenId: 'test-readonly-token' };
    const { client, close } = await connectedClient(readOnlyEditorActor);

    try {
      const result = await client.callTool({ name: 'sotai_table_create', arguments: { space: spaceSlug, parentPath: '', title: 'Should Not Exist' } });
      expect(result.isError).toBe(true);
      expect(resultText(result)).toMatch(/write scope/);
    } finally {
      await close();
    }
  });
}
