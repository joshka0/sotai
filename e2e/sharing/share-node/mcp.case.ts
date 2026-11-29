// MCP, tool surface and both builds (A39-A44).
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { ALL_ROLES, body, kit, named, newPage, person, world } from './fixture.ts';

const strip = (value: unknown, ids: string[]) => JSON.parse(ids.reduce((text, id, i) => text.replaceAll(id, `<node${i}>`), JSON.stringify(value) ?? 'null'));

describe('A39 REST and MCP share the same semantics', () => {
  it('A39_equivalent_authority_and_input_give_the_same_ordered_structured_result_and_access_changes', async () => {
    const k = await kit(); const { w } = k;
    const viaRest = await newPage(k, 'ParityRest'); const viaMcp = await newPage(k, 'ParityMcp');
    const a = await w.person('Alpha'); const b = await w.person('Bravo');
    const ghost = `ghost${w.unique('')}`.toLowerCase();
    const people = [person(a.email), person(`${ghost}@example.com`), named(b.username), named(a.username), named(ghost)];
    const token = await w.pat(k.mgr);
    const rest = await w.share(w.as(k.mgr), body({ id: viaRest.id }, people, 'editor'));
    const mcp = await w.shareMcp(token.token, body({ id: viaMcp.id }, people, 'editor'));
    expect(rest.status, rest.text).toBe(200); expect(mcp.isError, mcp.text).toBe(false);
    expect(mcp.structured, 'the MCP result is structured').toBeDefined();
    expect(strip(mcp.structured, [viaMcp.id])).toEqual(strip(rest.body, [viaRest.id]));
    expect(rest.body.results.map((r: { status: string }) => r.status)).toEqual(['granted', 'error', 'granted', 'granted', 'error']);

    for (const who of [a, b]) expect(await w.access(who, viaRest.id)).toEqual(await w.access(who, viaMcp.id));
    // Refusals keep each transport's own format.
    const viewer = await w.member(k.space, 'viewer'); const viewerToken = await w.pat(viewer);
    const restRefusal = await w.share(w.as(viewer), body({ id: viaRest.id }, [person(a.email)], 'none'));
    const mcpRefusal = await w.shareMcp(viewerToken.token, body({ id: viaMcp.id }, [person(a.email)], 'none'));
    expect(restRefusal.status).toBe(403); expect(restRefusal.body.error).toMatch(/forbidden/i);
    expect(mcpRefusal.isError).toBe(true); expect(mcpRefusal.text).toMatch(/forbidden/i);
    const restMissing = await w.share(w.as(k.mgr), body({ id: '01M70ZZZZZZZZZZZZZZZZZZZZZ' }, [person(a.email)], 'none'));
    const mcpMissing = await w.shareMcp(token.token, body({ id: '01M70ZZZZZZZZZZZZZZZZZZZZZ' }, [person(a.email)], 'none'));
    expect(restMissing.status).toBe(404); expect(mcpMissing.isError).toBe(true); expect(mcpMissing.text).toMatch(/not.?found/i);
  });
});

describe('A40 the tool has a usable schema and is a write tool', () => {
  it('A40_tools_list_describes_share_node_with_typed_selectors_five_roles_structured_output_and_write_annotations', async () => {
    const k = await kit(); const { w } = k;
    const token = await w.pat(k.mgr);
    const client = await w.mcpClient(token.token);
    const tool = (await client.listTools()).tools.find((t) => t.name === 'sotai_share_node');
    expect(tool, 'sotai_share_node is listed').toBeDefined();
    const input = tool!.inputSchema as any; const text = JSON.stringify(input);
    expect(Object.keys(input.properties).sort()).toEqual(['node', 'people', 'role']);

    for (const key of ['"id"', '"space"', '"path"', '"email"', '"username"']) expect(text, `input schema names ${key}`).toContain(key);
    expect(input.properties.people.type).toBe('array');
    expect(input.properties.people.minItems).toBe(1); expect(input.properties.people.maxItems).toBe(100);
    const roles = input.properties.role.enum ?? input.properties.role.anyOf?.flatMap((s: any) => s.enum ?? [s.const]);
    expect([...roles].sort()).toEqual([...ALL_ROLES, 'none'].sort());
    const output = tool!.outputSchema as any;
    expect(output, 'a structured output schema').toBeDefined();
    // ADR 0042 H23 adds an optional `notice` for an instance admin; it must never be required.
    expect(Object.keys(output.properties).filter((key) => key !== 'notice').sort()).toEqual(['nodeId', 'results', 'role']);
    expect(output.required ?? [], 'notice is optional').not.toContain('notice');
    expect(tool!.annotations?.readOnlyHint, 'a write tool, not read-only').toBe(false);
    const { MCP_WRITE_TOOL_NAMES } = await import('../../../server/mcp/metadata.ts');
    expect(MCP_WRITE_TOOL_NAMES.has('sotai_share_node'), 'the write-tool registry names it').toBe(true);
    const readOnly = await w.pat(k.mgr, ['read']);
    const names = (await (await w.mcpClient(readOnly.token)).listTools()).tools.map((t) => t.name);
    expect(names.includes('sotai_share_node'), 'a read-only token is not offered a write tool the others see').toBe(false);
  });
});

describe('A41 assistants and public callers get no access-management tool', () => {
  it('A41_the_in_process_and_public_assistant_tool_sets_exclude_share_node_while_a_token_client_sees_it', async () => {
    const k = await kit(); const { w } = k;
    const token = await w.pat(k.mgr);
    const external = (await (await w.mcpClient(token.token)).listTools()).tools.map((t) => t.name);
    expect(external, 'control: the external registry offers it').toContain('sotai_share_node');
    const { openAssistantTools } = await import('../../../server/assistant/tools.ts');
    const { RunWrites } = await import('../../../server/db/runWrites.ts');
    const user = { id: k.mgr.id, email: k.mgr.email, name: k.mgr.name, isAdmin: false, disabled: false, createdAt: new Date().toISOString() };
    const context = (publicSpace: string | null) => ({ runId: 'r', conversationId: 'c', space: k.space, pageId: null, publicSpace, signal: new AbortController().signal, writes: new RunWrites() });
    const page = await newPage(k, 'Assistant'); const grantee = await w.person('Grantee');
    const sequence = await w.logSequence();

    for (const mode of ['agent', 'ask'] as const) {
      const handle = await openAssistantTools(user, mode, context(null));

      try {
        const names = handle.definitions.map((d) => d.name);
        expect(names.length, `${mode}: the tool set is not empty`).toBeGreaterThan(5);
        expect(names, mode).not.toContain('sotai_share_node');
        const called = await handle.call('sotai_share_node', body({ id: page.id }, [person(grantee.email)], 'viewer'));
        expect(called.isError, `${mode}: ${called.text}`).toBe(true);
      } finally { await handle.close(); }
    }

    const visitor = { ...user, id: '00000000-0000-4000-8000-0000000f0110', email: 'public-visitor@sotai.local', isSystem: true };
    const publicHandle = await openAssistantTools(visitor, 'ask', context(k.space));

    try { expect(publicHandle.definitions.map((d) => d.name)).not.toContain('sotai_share_node'); } finally { await publicHandle.close(); }

    expect(await w.events(sequence)).toEqual([]);
  }, 240_000);
});

describe('A42 tokens gain no access to the user directory', () => {
  it('A42_users_route_stays_cookie_only_and_instance_admin_only', async () => {
    const k = await kit(); const { w } = k;
    const admin = await w.person('Directoryadmin', { admin: true });
    const adminToken = await w.pat(admin);
    expect((await w.http('/api/users', 'GET', undefined, w.as(admin))).status, 'instance admin cookie').toBe(200);
    expect((await w.http('/api/users', 'GET', undefined, w.as(k.mgr))).status, 'a space manager cookie').toBe(403);
    expect([401, 403], 'a bearer identity, even an administrator\'s').toContain((await w.http('/api/users', 'GET', undefined, w.bearer(adminToken.token))).status);
    expect((await w.http('/api/users', 'GET')).status).toBe(401);
    const probe = await w.share(w.as(k.mgr), body({ id: (await newPage(k, 'Directory')).id }, [person(admin.email)], 'viewer'));
    expect(probe.status, 'the sharing route is not a directory either').toBe(200);
    expect(JSON.stringify(probe.body)).not.toContain(admin.id);
  });
});

describe('A43 both builds ship one API', () => {
  it('A43_the_contract_surface_matches_the_decision_record_and_is_written_as_a_digest_for_cross_build_comparison', async () => {
    const k = await kit(); const { w } = k;
    const token = await w.pat(k.mgr);
    const restPage = await newPage(k, 'DigestRest'); const mcpPage = await newPage(k, 'DigestMcp');
    const alex = await w.person('Alex'); const ghost = `ghost.${w.unique('')}@example.com`;
    const people = [person(alex.email), person(ghost)];
    const rest = await w.share(w.as(k.mgr), body({ id: restPage.id }, people, 'viewer'));
    const mcp = await w.shareMcp(token.token, body({ id: mcpPage.id }, people, 'viewer'));
    const tool = (await (await w.mcpClient(token.token)).listTools()).tools.find((t) => t.name === 'sotai_share_node');
    const refusals = [] as Array<[string, number]>;

    for (const [label, node] of [['empty path', { space: k.space, path: '' }], ['both selectors', { id: restPage.id, space: k.space, path: restPage.path }]] as const) refusals.push([label, (await w.share(w.as(k.mgr), body(node, people, 'viewer'))).status]);
    const events = (await w.events(0)).filter((e) => [restPage.id, mcpPage.id].includes(e.command.resourceId));

    const digest = {
      build: process.env.SHARE_NODE_BUILD ?? 'default',
      restKeys: Object.keys(rest.body ?? {}).sort(), mcpKeys: Object.keys(mcp.structured ?? {}).sort(),
      results: strip(rest.body?.results, []), refusals,
      tool: tool && { inputSchema: tool.inputSchema, outputSchema: tool.outputSchema, annotations: tool.annotations },
      commands: events.map((e) => ({ actor: e.actor.$, command: e.command.$, role: e.command.role })),
    };

    fs.mkdirSync(path.join(import.meta.dirname, 'artifacts'), { recursive: true });
    fs.writeFileSync(path.join(import.meta.dirname, 'artifacts', `contract-digest-${digest.build}.json`), JSON.stringify({ sha256: createHash('sha256').update(JSON.stringify(digest)).digest('hex'), ...digest }, null, 2));
    expect(digest.restKeys).toEqual(['nodeId', 'results', 'role']);
    expect(digest.mcpKeys).toEqual(digest.restKeys);
    expect(digest.results).toEqual([{ person: { email: alex.email }, status: 'granted' }, { person: { email: ghost }, status: 'error', error: 'no such user' }]);
    expect(digest.refusals).toEqual([['empty path', 400], ['both selectors', 400]]);
    expect(digest.commands).toEqual([{ actor: 'Person', command: 'Grant', role: 1 }, { actor: 'Token', command: 'Grant', role: 1 }]);
  });
});

describe('A44 the Bend differential gate agrees with the amended kernel', () => {
  it.todo('A44_not_testable_through_the_server: the reviewed amended Bend oracle does not exist yet (see the report)');
});
