import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { Gate, until } from './gate.ts';
import { field, type Actor } from './http.ts';
import { object } from './simulator.ts';
import { answer, toolTurn } from './eventstream.ts';

export const definitionsSchema = z.array(z.object({ name: z.string(), inputSchema: z.record(z.string(), z.unknown()) }));

export function offered(g: Gate, round = 0) {
  return z
    .array(z.unknown())
    .parse(object(g.sim.requests[round].body.toolConfig).tools)
    .map((t) => {
      const spec = object(object(t).toolSpec);

      return { name: field(spec, 'name'), inputSchema: object(object(spec.inputSchema).json) };
    });
}

export async function assertAskWritesAbsent(g: Gate, definitions: z.infer<typeof definitionsSchema>) {
  const token = field(await g.http.json('/api/me/tokens', 'POST', { name: 'Ask tool inventory', scopes: ['read', 'write'] }, g.member), 'token');
  const client = new Client({ name: 'bedrock-ask-tool-inventory', version: '1' });

  try {
    await client.connect(new StreamableHTTPClientTransport(new URL('/mcp', g.stack.base), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }));
    const listed = (await client.listTools()).tools;
    assert.ok(
      listed.some((t) => t.name === 'sotai_update_page' && t.annotations?.readOnlyHint === false),
      'MCP write-annotation positive control',
    );

    for (const tool of listed) {
      assert.equal(typeof tool.annotations?.readOnlyHint, 'boolean', `${tool.name} needs an observable read/write annotation`);

      if (tool.annotations?.readOnlyHint === false) assert.ok(!definitions.some((t) => t.name === tool.name), `Ask exposes MCP write tool ${tool.name}`);
    }

    g.save(
      'A20-ask-mcp-write-inventory.json',
      listed.filter((t) => t.annotations?.readOnlyHint === false).map((t) => ({ name: t.name, readOnlyHint: false })),
    );
  } finally {
    await client.close();
  }
}

export async function discover(g: Gate, mode = 'ask', actor = g.member) {
  const round = g.sim.requests.length;
  g.sim.replies = [{ events: [], hold: true }];
  const run = await g.start({ runMode: mode }, actor);
  await until(() => g.sim.requests.length > round, 'layer 3 tool discovery');

  return { run, round, definitions: offered(g, round) };
}

export async function requireTool(g: Gate, name: string, mode = 'ask', actor = g.member) {
  const found = await discover(g, mode, actor);
  assert.ok(
    found.definitions.some((t) => t.name === name),
    `${mode} must offer ${name}`,
  );

  return found;
}

export async function call(g: Gate, name: string, args: Record<string, unknown>, mode = 'ask', actor = g.member) {
  const found = await requireTool(g, name, mode, actor);
  g.sim.replies = [{ events: answer() }];
  g.sim.release(toolTurn('', args, name, `l3-${randomUUID()}`));
  const result = (await g.toolResult(found.round + 1))[0];
  await g.finish(found.run);

  return result;
}

export async function clearSharedCursorKeys(g: Gate, space: string) {
  await g.http.json('/api/admin/assistant/key', 'DELETE', undefined, g.admin);
  await g.http.json(`/api/spaces/${space}/assistant-key`, 'DELETE', undefined, g.admin);
  await g.http.json('/api/admin/assistant/key-policy', 'PUT', { personalKeysAllowed: false }, g.admin);
}

export async function cursorDefinitions(g: Gate, mode: string, actor = g.member) {
  const file = path.join(g.folder, `cursor-${mode}-${actor.id}.jsonl`);
  await clearSharedCursorKeys(g, g.space);
  await g.select('cursor');
  await g.stack.restart({ BEDROCK_GATE_CURSOR_RECEIPT: file });

  try {
    const run = await g.start({ runMode: mode }, actor);
    await g.finish(run);

    const captures = fs
      .readFileSync(file, 'utf8')
      .trim()
      .split('\n')
      .map((line) => object(JSON.parse(line)));

    const definitions = definitionsSchema.parse(captures.at(-1)?.definitions);
    assert.ok(definitions.length > 1, 'nonempty real Cursor adapter capture');
    assert.ok(
      definitions.some((t) => t.name === 'sotai_read_page'),
      'Cursor fixture positive control',
    );
    g.save(`cursor-${mode}-self-check.json`, { adapterObserved: true, definitions });

    return definitions;
  } finally {
    await g.stack.restart();
    await g.select();
  }
}

const forbidden = /HIDDEN_PAGE_SENTINEL|RESTRICTED_PAGE_SENTINEL|Private specimen|Restricted specimen|l3hidden|L3_HIDDEN|L3_RESTRICTED/;

async function setProperties(g: Gate, id: string, properties: Record<string, unknown>) {
  await g.http.json(`/api/pages/${id}/properties`, 'PUT', { properties }, g.admin);
  const actual = object((await g.http.json(`/api/pages/${id}/properties`, 'GET', undefined, g.admin)).properties);

  for (const [key, value] of Object.entries(properties)) assert.deepEqual(actual[key], value, `${id} persists ${key}`);
  g.save(`properties-${id}.json`, actual);
}

export async function fixtures(g: Gate) {
  const targetPath = field(await g.http.json(`/api/pages/${g.page}`, 'GET', undefined, g.member), 'path');
  const visible = await g.createPage(g.admin, g.space, 'Layer three visible', `# Visible\nL3_VISIBLE [[${targetPath}]] [[l3-missing]]`);
  const hidden = await g.createPage(g.admin, g.space, 'L3_RESTRICTED', `L3_RESTRICTED [[${targetPath}]] [[l3-hidden-missing]]`);
  await setProperties(g, visible, { l3visible: 'visible', tags: ['l3visible'] });
  await setProperties(g, hidden, { l3hidden: 'L3_HIDDEN', tags: ['l3hidden'] });
  await g.http.json(`/api/nodes/${hidden}/restriction`, 'PUT', undefined, g.admin);

  return { visible, hidden };
}

export async function typedPage(g: Gate, kind: 'table' | 'base', restricted = false) {
  const id = field(
    await g.http.json(
      '/api/pages',
      'POST',
      {
        parent: g.space,
        title: restricted ? 'L3_RESTRICTED' : 'Layer three typed',
        kind,
        ...(kind === 'base'
          ? { base: 'views:\n  - type: table\n    name: All\n    order: [file.name]\n' }
          : { columns: [{ id: 'name', name: 'Name', type: 'text' }] }),
      },
      g.admin,
    ),
    'id',
  );

  if (kind === 'table') await g.http.json(`/api/tables/${id}/rows`, 'POST', { rows: [{ name: restricted ? 'L3_HIDDEN_ROW' : 'L3_VISIBLE_ROW' }] }, g.admin);

  if (restricted) await g.http.json(`/api/nodes/${id}/restriction`, 'PUT', undefined, g.admin);

  return id;
}

export function readTools(g: Gate) {
  for (const mode of ['ask', 'agent'])
    g.test(`A20.${mode}`, 'Bedrock equals observed Cursor names and schemas for the same actor', async () => {
      const expected = await cursorDefinitions(g, mode);
      const found = await discover(g, mode);
      const sort = (items: typeof expected) => [...items].sort((a, b) => a.name.localeCompare(b.name));

      if (mode === 'ask') await assertAskWritesAbsent(g, found.definitions);
      assert.deepEqual(sort(found.definitions), sort(expected));

      if (mode === 'ask') assert.ok(!found.definitions.some((t) => t.name === 'sotai_update_page'));
      else assert.ok(found.definitions.some((t) => t.name === 'sotai_update_page'));
      g.sim.release(answer());
      await g.finish(found.run);
    });

  const names = [
    'sotai_list_spaces',
    'sotai_list_tree',
    'sotai_search_pages',
    'sotai_resolve_url',
    'sotai_get_backlinks',
    'sotai_get_page_metadata',
    'sotai_list_unresolved_links',
    'sotai_list_orphans',
    'sotai_get_graph',
    'sotai_query_base',
    'sotai_list_tags',
    'sotai_list_properties',
    'sotai_table_list',
    'sotai_table_schema',
    'sotai_table_query',
  ];

  for (const name of names)
    g.test(`A21.${name}`, 'visible read succeeds; hidden and missing targets agree; aggregates hide restricted data', async () => {
      const probe = await requireTool(g, name);
      g.sim.release(answer());
      await g.finish(probe.run);
      const docs = await fixtures(g);

      let visible = docs.visible,
        hidden = docs.hidden;

      if (name === 'sotai_get_backlinks') visible = g.page;

      if (name === 'sotai_query_base' || ['sotai_table_schema', 'sotai_table_query'].includes(name)) {
        const kind = name === 'sotai_query_base' ? 'base' : 'table';
        visible = await typedPage(g, kind);
        hidden = await typedPage(g, kind, true);
      }

      if (name === 'sotai_table_list') {
        visible = await typedPage(g, 'table');
        await typedPage(g, 'table', true);
      }

      const pageTarget = [
        'sotai_resolve_url',
        'sotai_get_backlinks',
        'sotai_get_page_metadata',
        'sotai_query_base',
        'sotai_table_schema',
        'sotai_table_query',
      ].includes(name);

      const args = (id: string, space: string): Record<string, unknown> =>
        name === 'sotai_list_spaces'
          ? {}
          : name === 'sotai_resolve_url'
            ? { url: `/s/${space}/p/${id}` }
            : pageTarget
              ? { id }
              : name === 'sotai_search_pages'
                ? { query: 'specimen', space }
                : { space };

      const good = await call(g, name, args(visible, g.space));
      assert.equal(good.status, 'success', `${name} visible positive control`);
      const body = JSON.stringify(good);

      const positive =
        name === 'sotai_search_pages'
          ? g.page
          : name === 'sotai_get_backlinks'
            ? docs.visible
            : name === 'sotai_list_tags' || name === 'sotai_list_properties'
              ? 'l3visible'
              : name === 'sotai_table_query'
                ? 'L3_VISIBLE_ROW'
                : name === 'sotai_table_schema'
                  ? 'Name'
                  : name === 'sotai_query_base'
                    ? docs.visible
                    : name === 'sotai_list_spaces'
                      ? g.space
                      : visible;

      assert.ok(body.includes(positive), `${name} returns visible fixture data`);
      assert.doesNotMatch(body, forbidden);
      assert.ok(!body.includes(g.restricted));
      assert.ok(!body.includes(g.hiddenPage));
      assert.ok(!body.includes(docs.hidden));

      if (name === 'sotai_list_spaces') {
        assert.ok(body.includes(g.space));
        assert.ok(!body.includes(g.hiddenSpace));

        return;
      }

      for (const target of pageTarget
        ? [
            { id: hidden, space: g.space },
            { id: g.hiddenPage, space: g.hiddenSpace },
          ]
        : [{ id: '', space: g.hiddenSpace }]) {
        const denied = await call(g, name, args(target.id, target.space));
        const absent = await call(g, name, args(randomUUID(), 'l3-absent-space'));
        assert.equal(denied.status, 'error');
        assert.deepEqual(denied.content, absent.content, `${name} hidden/absent equivalence`);
        assert.doesNotMatch(JSON.stringify(denied), forbidden);
      }
    });
  g.test('A22.counts', 'hidden edits cannot alter visible tag, property, graph or backlink counts', async () => {
    const names = ['sotai_list_tags', 'sotai_list_properties', 'sotai_get_graph', 'sotai_get_backlinks'];

    for (const name of names) {
      const found = await requireTool(g, name);
      g.sim.release(answer());
      await g.finish(found.run);
    }

    const targetPath = field(await g.http.json(`/api/pages/${g.page}`, 'GET', undefined, g.member), 'path');
    const hidden = await g.createPage(g.admin, g.space, 'Hidden count source', 'Hidden count source');
    await g.http.json(`/api/nodes/${hidden}/restriction`, 'PUT', undefined, g.admin);
    const args = (name: string) => (name === 'sotai_get_backlinks' ? { id: g.page } : { space: g.space });
    const before = [];

    for (const name of names) {
      const result = await call(g, name, args(name));
      assert.equal(result.status, 'success');
      before.push(result.content);
    }

    await g.http.json(`/api/pages/${hidden}`, 'PUT', { markdown: `[[${targetPath}]]` }, g.admin);
    await setProperties(g, hidden, { l3countleak: 'L3_HIDDEN_COUNT', tags: ['l3countleak'] });

    for (const [index, name] of names.entries()) {
      const result = await call(g, name, args(name));
      assert.equal(result.status, 'success');
      assert.deepEqual(result.content, before[index], `${name} leaks hidden counts`);
    }
  });
  g.test('A09.layer3', 'remaining read tools recheck revocation after discovery', async () => {
    const probe = await requireTool(g, 'sotai_get_page_metadata');
    const page = await g.createPage(g.admin, g.space, 'Late restricted', 'L3_REVOKED');
    await g.http.json(`/api/nodes/${page}/restriction`, 'PUT', undefined, g.admin);
    g.sim.replies = [{ events: answer() }];
    g.sim.release(toolTurn(page, { id: page }, 'sotai_get_page_metadata'));
    const result = (await g.toolResult(probe.round + 1))[0];
    assert.equal(result.status, 'error');
    assert.doesNotMatch(JSON.stringify(result), /L3_REVOKED/);
    await g.finish(probe.run);
  });
}
