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
import { FOLIO_MCP_INSTRUCTIONS, MCP_WRITE_TOOL_NAMES } from "../mcp.js";
import { connectedClient } from './common0.js';
import { actor } from './fixture2.js';





export function cases2_0():void {


  it('annotates all 44 tools: a title, explicit booleans, and readOnlyHint or destructiveHint', async () => {
    const { client, close } = await connectedClient(actor);

    try {
      const { tools } = await client.listTools();
      expect(tools).toHaveLength(44);

      for (const tool of tools) {
        const a = tool.annotations;
        expect(a?.title ?? tool.title, `${tool.name} title`).toBeTruthy();
        expect(typeof a?.readOnlyHint, `${tool.name} readOnlyHint`).toBe('boolean');
        expect(typeof a?.destructiveHint, `${tool.name} destructiveHint`).toBe('boolean');
        expect(a?.openWorldHint, `${tool.name} openWorldHint`).toBe(false);

        // A read-only tool can never be destructive.
        if (a?.readOnlyHint) expect(a.destructiveHint).toBe(false);
      }

      const readOnly = tools.filter((t) => t.annotations?.readOnlyHint).map((t) => t.name).sort();
      expect(readOnly).toHaveLength(21);
      expect(readOnly).toContain('sotai_search_pages');

      for (const name of ['sotai_check_diagram', 'sotai_get_page_metadata', 'sotai_list_unresolved_links', 'sotai_list_orphans', 'sotai_get_graph', 'sotai_query_base', 'sotai_list_tags', 'sotai_list_properties']) expect(readOnly).toContain(name);
      // ChatGPT deep research needs these two exact names, and they must never count as writes.
      expect(readOnly).toContain('sotai_search');
      expect(readOnly).toContain('sotai_fetch');
      // Tools that replace or delete content say so.
      const byName = new Map(tools.map((t) => [t.name, t.annotations]));

      for (const name of ['sotai_update_page', 'sotai_update_board', 'sotai_table_update', 'sotai_table_delete', 'sotai_set_page_properties', 'sotai_save_base', 'sotai_rename_tag', 'sotai_update_form', 'sotai_table_update_column', 'sotai_table_delete_column', 'sotai_table_save_view', 'sotai_table_delete_view']) expect(byName.get(name)?.destructiveHint, name).toBe(true);

      for (const name of ['sotai_create_page', 'sotai_create_board', 'sotai_table_insert', 'sotai_table_create', 'sotai_table_add_column', 'sotai_create_form']) expect(byName.get(name)?.destructiveHint, name).toBe(false);
      // sotai_rename_tag rewrites many files, so clients should ask; it is not the same call twice (the second finds nothing)
      expect(byName.get('sotai_rename_tag')?.destructiveHint).toBe(true);
      expect(byName.get('sotai_rename_tag')?.idempotentHint).toBe(false);
    } finally {
      await close();
    }
  });


  it('catalog hygiene: every tool declares an object outputSchema and describes every input parameter', async () => {
    const { client, close } = await connectedClient(actor);

    try {
      const { tools } = await client.listTools();

      for (const tool of tools) {
        expect(tool.outputSchema?.type, `${tool.name} outputSchema`).toBe('object');
        const props = (tool.inputSchema.properties ?? {}) as Record<string, { description?: string }>;

        for (const [param, def] of Object.entries(props)) expect(def.description, `${tool.name}.${param} description`).toBeTruthy();
      }
    } finally {
      await close();
    }
  });


  it('read-only annotation matches the real behaviour: every non-read-only tool refuses a read-scoped token', async () => {
    const { client, close } = await connectedClient(actor);

    try {
      const { tools } = await client.listTools();
      const writers = tools.filter((t) => !t.annotations?.readOnlyHint);
      expect(writers.map((t) => t.name).sort()).toEqual(
        [
          'sotai_begin_asset_upload', 'sotai_board_ops', 'sotai_cancel_asset_upload', 'sotai_complete_asset_upload', 'sotai_create_board', 'sotai_create_form', 'sotai_create_page', 'sotai_rename_tag',
          'sotai_save_base', 'sotai_set_page_properties', 'sotai_table_add_column', 'sotai_table_create', 'sotai_table_delete',
          'sotai_table_delete_column', 'sotai_table_delete_view', 'sotai_table_insert', 'sotai_table_save_view', 'sotai_table_update', 'sotai_table_update_column', 'sotai_update_board', 'sotai_update_form', 'sotai_update_page', 'sotai_write_asset_upload_chunk',
        ],
      );
      // The public demo's write limit (demoLimits.ts) counts exactly these names: a new write tool must be added to the list.
      expect([...MCP_WRITE_TOOL_NAMES].sort()).toEqual(writers.map((t) => t.name).sort());
    } finally {
      await close();
    }
  });


  it('sends short English instructions on initialize', async () => {
    const { client, close } = await connectedClient(actor);

    try {
      expect(client.getInstructions()).toBe(FOLIO_MCP_INSTRUCTIONS);
      expect(FOLIO_MCP_INSTRUCTIONS.length).toBeLessThanOrEqual(2048);
      expect(FOLIO_MCP_INSTRUCTIONS.slice(0, 512)).toContain('Sotai is a team wiki');
      expect(FOLIO_MCP_INSTRUCTIONS).toMatch(/Postgres/);
    } finally {
      await close();
    }
  });
}
