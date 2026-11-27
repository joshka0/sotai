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
import { connectedClient, resultJson, resultText } from './common0.js';
import { editorActor, spaceSlug } from './fixture3.js';






export function cases3_0():void {


  it('sotai_table_create makes a table page with the given column schema', async () => {
    const { client, close } = await connectedClient(editorActor());

    try {
      const result = await client.callTool({
        name: 'sotai_table_create',
        arguments: {
          space: spaceSlug,
          parentPath: '',
          title: 'Sprint Board',
          columns: [
            { name: 'Owner', type: 'text' },
            { name: 'Status', type: 'status', options: [{ value: 'DONE', color: 'green' }, { value: 'IN PROG', color: 'blue' }] },
          ],
        },
      });

      const meta = resultJson(result) as { id: string; kind: string; title: string };
      expect(meta.kind).toBe('table');
      expect(meta.title).toBe('Sprint Board');

      const doc = await storage.readFreshTableDoc(meta.id);
      expect(doc.columns.map((c) => c.id)).toEqual(['owner', 'status']);
    } finally {
      await close();
    }
  });


  it('sotai_create_page(kind: "table") creates a table via the generic tool too', async () => {
    const { client, close } = await connectedClient(editorActor());

    try {
      const result = await client.callTool({
        name: 'sotai_create_page',
        arguments: { space: spaceSlug, parentPath: '', title: 'Via Create Page', kind: 'table', columns: [{ name: 'Note', type: 'text' }] },
      });

      const meta = resultJson(result) as { kind: string };
      expect(meta.kind).toBe('table');
    } finally {
      await close();
    }
  });


  it('sotai_create_page writes the optional markdown into a document and ignores it for a table', async () => {
    const { client, close } = await connectedClient(editorActor());

    try {
      const doc = resultJson(
        await client.callTool({ name: 'sotai_create_page', arguments: { space: spaceSlug, parentPath: '', title: 'Ready Text', markdown: '# Ready Text\n\nBody from sotai_create_page.\n' } }),
      ) as { id: string; kind: string };

      expect(doc.kind).toBe('doc');
      expect(await storage.readFreshDocBody(doc.id)).toContain('Body from sotai_create_page.');

      const table = resultJson(
        await client.callTool({ name: 'sotai_create_page', arguments: { space: spaceSlug, parentPath: '', title: 'Table Ignores Text', kind: 'table', markdown: 'ignored text' } }),
      ) as { id: string; kind: string };

      expect(table.kind).toBe('table');
      expect(JSON.stringify(await storage.readFreshTableDoc(table.id))).not.toContain('ignored text');
    } finally {
      await close();
    }
  });


  describe('sotai_create_page: the requested title always names the page', () => {
    async function createDoc(arguments_: { title: string; markdown?: string }): Promise<{ meta: { id: string; title: string; path: string; kind: string }; body: string }> {
      const { client, close } = await connectedClient(editorActor());

      try {
        const meta = resultJson(await client.callTool({ name: 'sotai_create_page', arguments: { space: spaceSlug, parentPath: '', ...arguments_ } })) as {
          id: string;
          title: string;
          path: string;
          kind: string;
        };

        return { meta, body: await storage.readFreshDocBody(meta.id) };
      } finally {
        await close();
      }
    }

    const h1Lines = (body: string): string[] => body.split('\n').filter((line) => /^# /.test(line));

    it('markdown without an H1 is given the requested title as its first heading (the observed agent call)', async () => {
      const { meta, body } = await createDoc({
        title: 'Release notes',
        markdown: 'A short summary of what shipped this week.\n\n## Done\n\n- one\n- two\n',
      });

      expect(meta.title).toBe('Release notes');
      expect(meta.path).toMatch(/release-notes(-\d+)?\.md$/);
      expect(body.startsWith('# Release notes\n\nA short summary of what shipped this week.\n')).toBe(true);
      expect(body).toContain('## Done');
      // the stored index agrees with the response, not just the tool's reply
      expect((await storage.requireEntry(meta.id)).title).toBe('Release notes');
    });

    it('does not double the heading when the markdown already opens with the same H1, with or without leading blank lines', async () => {
      const plain = await createDoc({ title: 'Same H1 plain', markdown: '# Same H1 plain\n\nBody.\n' });
      expect(plain.meta.title).toBe('Same H1 plain');
      expect(h1Lines(plain.body)).toEqual(['# Same H1 plain']);

      const padded = await createDoc({ title: 'Same H1 padded', markdown: '\n\n# Same H1 padded\n\nBody.\n' });
      expect(padded.meta.title).toBe('Same H1 padded');
      expect(h1Lines(padded.body)).toEqual(['# Same H1 padded']);
    });

    it('keeps a different leading H1 as the page title and says so in the reply (the H1 is the title, the `title` argument only names the file)', async () => {
      const { meta, body } = await createDoc({ title: 'File name only', markdown: '# Heading the author chose\n\nBody.\n' });
      expect(meta.title).toBe('Heading the author chose');
      expect(meta.path).toMatch(/file-name-only(-\d+)?\.md$/);
      expect(h1Lines(body)).toEqual(['# Heading the author chose']);
    });

    it('treats a front matter block as metadata, not as content: icon and cover are applied, the heading goes below it', async () => {
      const withoutH1 = await createDoc({ title: 'Front matter no H1', markdown: '---\nicon: "\u{1F4DD}"\n---\nJust a paragraph.\n' });
      expect(withoutH1.meta.title).toBe('Front matter no H1');
      expect(withoutH1.body.startsWith('# Front matter no H1\n\nJust a paragraph.\n')).toBe(true);
      expect(withoutH1.body).not.toContain('---');
      expect((await storage.requireEntry(withoutH1.meta.id)).icon).toBe('\u{1F4DD}');

      const withH1 = await createDoc({ title: 'Front matter with H1', markdown: '---\nicon: "\u{1F4DD}"\n---\n\n# Front matter with H1\n\nBody.\n' });
      expect(withH1.meta.title).toBe('Front matter with H1');
      expect(h1Lines(withH1.body)).toEqual(['# Front matter with H1']);
      expect(withH1.body).not.toContain('---');
    });

    it('works for a non-ASCII title (the file name is transliterated, the title is not)', async () => {
      const title = '\u041D\u043E\u0442\u0430\u0442\u043A\u0438 \u0440\u0435\u043B\u0456\u0437\u0443';
      const { meta, body } = await createDoc({ title, markdown: 'Short summary without a heading.\n' });
      expect(meta.title).toBe(title);
      expect(body.startsWith(`# ${title}\n\nShort summary without a heading.\n`)).toBe(true);
      expect(meta.path).toMatch(/\.md$/);
    });

    it('a fenced code block that opens the markdown is not mistaken for a heading, even if a line inside starts with "#"', async () => {
      const { meta, body } = await createDoc({ title: 'Install guide', markdown: '```bash\n# install deps\nnpm ci\n```\n' });
      expect(meta.title).toBe('Install guide');
      expect(body.startsWith('# Install guide\n\n```bash\n')).toBe(true);
    });

    it('empty markdown gives the same blank starter page as omitting it', async () => {
      const { meta, body } = await createDoc({ title: 'Empty markdown', markdown: '' });
      expect(meta.title).toBe('Empty markdown');
      expect(body).toBe('# Empty markdown\n');
    });

    it('omitting markdown is unchanged: the blank starter page is just the title as an H1', async () => {
      const { meta, body } = await createDoc({ title: 'No markdown at all' });
      expect(meta.title).toBe('No markdown at all');
      expect(body).toBe('# No markdown at all\n');
    });
  });


  it('sotai_update_page refuses a table page with a clear pointer to the dedicated tools, instead of a generic "not doc" error', async () => {
    const { client, close } = await connectedClient(editorActor());

    try {
      const created = resultJson(
        await client.callTool({ name: 'sotai_table_create', arguments: { space: spaceSlug, parentPath: '', title: 'Update Page Guard' } }),
      ) as { id: string };

      const result = await client.callTool({ name: 'sotai_update_page', arguments: { id: created.id, markdown: '# nope\n' } });
      expect(result.isError).toBe(true);
      expect(resultText(result)).toMatch(/sotai_table_insert|sotai_table_update/);
    } finally {
      await close();
    }
  });
}
