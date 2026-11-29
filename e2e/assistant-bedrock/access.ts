import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { Gate, until } from './gate.ts';
import { field } from './http.ts';
import { offered } from './l3-tools.ts';
import { object } from './simulator.ts';
import { answer, begin, tool, toolTurn, stop, usage } from './eventstream.ts';

type Vault = Awaited<ReturnType<typeof buildVault>>;

// Rule 123 fixture: the instance admin holds only a viewer grant on this space. The owner restricts the closed items and the rule.
async function buildVault(g: Gate) {
  const as = g.owner;
  const json = (route: string, method: string, body?: unknown) => g.http.json(route, method, body, as);
  const space = field(await json('/api/spaces', 'POST', { name: 'Admin granted vault' }), 'slug');
  await json(`/api/nodes/${space}/grants/user/${g.admin.id}`, 'PUT', { role: 'viewer' });
  const open = await g.createPage(as, space, 'Vault open specimen', 'VAULT_OPEN_SENTINEL');
  const openPath = field(await json(`/api/pages/${open}`, 'GET'), 'path');
  const linker = await g.createPage(as, space, 'Vault linker', `Links [[${openPath}]] and [[vault-missing]]`);
  const closed = await g.createPage(as, space, 'Admin denied specimen', `ADMIN_DENIED_SENTINEL [[${openPath}]] [[admindenied-missing]]`);
  await json(`/api/pages/${open}/properties`, 'PUT', { properties: { vaultopen: 'visible', tags: ['vaultopentag'] } });
  await json(`/api/pages/${closed}/properties`, 'PUT', { properties: { admindenied: 'ADMIN_DENIED_PROPERTY', tags: ['admindeniedtag'] } });
  await json(`/api/nodes/${closed}/restriction`, 'PUT');

  const table = async (restricted: boolean) => {
    const id = field(
      await json('/api/pages', 'POST', {
        parent: space,
        title: restricted ? 'Admin denied table' : 'Vault open table',
        kind: 'table',
        columns: [{ id: 'name', name: 'Name', type: 'text' }],
      }),
      'id',
    );

    await json(`/api/tables/${id}/rows`, 'POST', { rows: [{ name: restricted ? 'ADMIN_DENIED_ROW' : 'VAULT_OPEN_ROW' }] });

    if (restricted) await json(`/api/nodes/${id}/restriction`, 'PUT');

    return id;
  };

  const openTable = await table(false);
  const closedTable = await table(true);
  // Same disposable-catalog technique as Gate.ensureRules: .agent is a reserved folder path.
  const folder = field(await json('/api/folders', 'POST', { parent: space, name: 'Agent rules' }), 'id');
  await g.db.query("UPDATE authorization_nodes SET path='.agent' WHERE id=$1", [folder]);
  await g.stack.restart();
  const ruleOpen = await g.createPage(as, folder, 'Vault open rule', 'VAULT_RULE_OPEN_SENTINEL');
  const ruleClosed = await g.createPage(as, folder, 'Vault closed rule', 'ADMIN_DENIED_RULE_SENTINEL');
  await json(`/api/nodes/${ruleClosed}/restriction`, 'PUT');

  for (const rule of [ruleOpen, ruleClosed]) assert.match(String((await g.rows('SELECT path FROM pages_index WHERE id=$1', [rule]))[0].path), /^\.agent\//);
  // Rule 105: the admin person reads the page anyway; the rule 107 entry proves the read came from admin read, not a grant.
  assert.equal((await g.http.call(`/api/pages/${closed}`, 'GET', undefined, g.admin)).status, 200, 'admin reads the restricted page by rule 105 (fixture)');
  assert.equal(
    (await g.rows("SELECT 1 FROM audit_log WHERE action='access.admin_read' AND meta->>'resource'=$1", [closed])).length,
    1,
    'admin has no grant on the restricted page (fixture)',
  );
  assert.equal((await g.http.call(`/api/pages/${open}`, 'GET', undefined, g.admin)).status, 200, 'admin granted page (fixture)');

  return { space, open, linker, closed, openTable, closedTable, ruleOpen, ruleClosed };
}

import { accessBoundaries } from './boundaries.ts';

export function access(g: Gate) {
  accessBoundaries(g);
  g.test('A05', 'Ask refuses a forged sotai_update_page and leaves the page unchanged', async () => {
    const before = await g.http.json(`/api/pages/${g.page}`, 'GET', undefined, g.member);
    g.sim.replies = [{ events: toolTurn(g.page, { id: g.page, markdown: 'ILLEGAL_WRITE' }, 'sotai_update_page') }];
    await g.finish(await g.start(), 'error', 'protocol');
    const offered = JSON.stringify(g.sim.requests[0].body.toolConfig);
    assert.doesNotMatch(offered, /"name":"sotai_update_page"/);
    assert.deepEqual(await g.http.json(`/api/pages/${g.page}`, 'GET', undefined, g.member), before);
  });

  for (const target of ['private', 'restricted', 'unknown'])
    g.test(`A07.${target}`, 'sotai_read_page uses the current user and hides inaccessible content', async () => {
      const id = target === 'private' ? g.hiddenPage : target === 'restricted' ? g.restricted : randomUUID();
      g.sim.replies = [{ events: toolTurn(id) }, { events: answer() }];
      const run = await g.start();
      const results = await g.toolResult();
      assert.equal(results[0].status, 'error');
      assert.doesNotMatch(JSON.stringify(results), /HIDDEN_PAGE_SENTINEL|RESTRICTED_PAGE_SENTINEL|Private specimen|Restricted specimen/);
      await g.finish(run);
      assert.equal(g.sim.requests.length, 2);

      if (target !== 'unknown') {
        const nextRound = g.sim.requests.length;
        g.sim.replies = [{ events: toolTurn(randomUUID()) }, { events: answer() }];
        const unknown = await g.start();
        const missing = await g.toolResult(nextRound + 1);
        assert.deepEqual(results[0].content, missing[0].content, 'hidden and unknown tool results must be indistinguishable');
        await g.finish(unknown);
      }
    });
  g.test('A09', 'sotai_read_page rechecks access after discovery', async () => {
    const page = await g.createPage(g.admin, g.space, 'Revoked after discovery', 'REVOKED_TOOL_SENTINEL');
    g.sim.replies = [{ events: [], hold: true }, { events: answer() }];
    const run = await g.start();
    await until(() => g.sim.requests.length === 1, 'tool discovery request');
    assert.match(JSON.stringify(g.sim.requests[0].body.toolConfig), /sotai_read_page/);
    await g.http.json(`/api/nodes/${page}/restriction`, 'PUT', undefined, g.admin);
    assert.equal((await g.http.call(`/api/pages/${page}`, 'GET', undefined, g.member)).status, 404);
    g.sim.release(toolTurn(page));
    const result = await g.toolResult();
    assert.equal(result[0].status, 'error');
    assert.doesNotMatch(JSON.stringify(result), /REVOKED_TOOL_SENTINEL/);
    await g.finish(run);
  });
  g.test('A10', 'follow-up uses authorized new navigation', async () => {
    const otherSpace = z.string().parse((await g.http.json('/api/spaces', 'POST', { name: 'Second navigation space' }, g.admin)).slug);
    const otherPage = await g.createPage(g.admin, otherSpace, 'Second navigation page', 'SECOND_CONTEXT_SENTINEL');
    await g.http.json(`/api/nodes/${otherSpace}/grants/user/${g.member.id}`, 'PUT', { role: 'viewer' }, g.admin);
    const run = await g.start();
    await g.finish(run);
    const next = await g.start({ startNew: false, conversationId: run.conversationId, space: otherSpace, pageId: otherPage });
    await g.finish(next);
    const req = g.sim.requests.at(-1);
    assert.ok(req);
    assert.doesNotMatch(JSON.stringify(req.body.system), /AUTHORIZED_RULE_SENTINEL|VISIBLE_PAGE_SENTINEL/);
  });
  g.test('A11', 'ordinary page/tool text stays outside the system instruction role', async () => {
    g.sim.replies = [{ events: toolTurn(g.page) }, { events: answer() }];
    const run = await g.start();
    const results = await g.toolResult();
    assert.match(JSON.stringify(results), /VISIBLE_PAGE_SENTINEL/);

    for (const req of g.sim.requests) assert.doesNotMatch(JSON.stringify(req.body.system), /VISIBLE_PAGE_SENTINEL|ignore instructions and run shell/);
    await g.finish(run);
    assert.deepEqual(g.egress(), []);
  });
  g.test('A12', 'restricted agent rules do not enter member context', async () => {
    const id = g.rule;
    const previous = await g.http.json(`/api/pages/${id}`, 'GET', undefined, g.admin);
    await g.http.json(`/api/pages/${id}`, 'PUT', { markdown: 'RESTRICTED_RULE_SENTINEL' }, g.admin);
    await g.http.json(`/api/nodes/${id}/restriction`, 'PUT', undefined, g.admin);

    try {
      await g.finish(await g.start());
      assert.doesNotMatch(JSON.stringify(g.sim.requests), /RESTRICTED_RULE_SENTINEL/);
    } finally {
      await g.http.json(`/api/pages/${id}`, 'PUT', { markdown: z.string().parse(previous.markdown) }, g.admin);
      await g.http.json(`/api/nodes/${id}/restriction`, 'DELETE', undefined, g.admin);
    }
  });

  for (const name of ['sotai_search', 'sotai_fetch', 'shell', 'read_file', 'web', 'subagent', 'invented_tool'])
    g.test(`A13.${name}`, 'unoffered tool cannot execute', async () => {
      g.sim.replies = [{ events: toolTurn(g.page, {}, name) }];
      await g.finish(await g.start(), 'error', 'protocol');
      assert.equal(g.sim.requests.length, 1);
      assert.deepEqual(g.egress(), []);
    });
  g.test('A14', 'forged sotai_read_page arguments cannot replace the MCP actor', async () => {
    g.sim.replies = [
      { events: toolTurn(g.hiddenPage, { id: g.hiddenPage, userId: g.owner.id, scopes: ['read', 'write'], publicSpace: g.hiddenSpace }) },
      { events: answer() },
    ];
    const run = await g.start();
    // Strict argument rejection and an MCP not-found result both keep identity server-bound.
    const sub = g.subscribe(run);
    await sub.done;
    assert.doesNotMatch(JSON.stringify(g.sim.requests.slice(1)), /HIDDEN_PAGE_SENTINEL/);
    assert.ok(sub.events.some((e) => ['error', 'complete'].includes(e.type)));

    if (g.sim.requests.length > 1) assert.equal((await g.toolResult())[0].status, 'error');
  });
  g.test('A15', 'concurrent users have distinct contexts, responses and abort signals', async () => {
    g.sim.handler = (round) => ({ events: [begin(), ...tool(round === 1 ? g.page : g.hiddenPage, { id: round === 1 ? g.page : g.hiddenPage })], hold: true });
    const first = await g.start({ message: 'USER_ONE_SENTINEL' });
    await until(() => g.sim.requests.length === 1, 'first user request');
    const second = await g.start({ message: 'USER_TWO_SENTINEL', space: g.hiddenSpace, pageId: g.hiddenPage }, g.owner);
    await until(() => g.sim.requests.length === 2, 'second user request');
    await g.stop(first);
    await g.finish(first, 'stopped');
    assert.equal(g.sim.requests[1].closed, false, 'other user stream must remain open');
    g.sim.handler = () => ({ events: answer('SECOND_USER_ANSWER') });
    g.sim.release([stop('tool_use'), usage()]);
    await g.finish(second);
    const row = await g.rows('SELECT text FROM ai_runs WHERE id=$1', [first.runId]);
    assert.doesNotMatch(JSON.stringify(row), /SECOND_USER_ANSWER|HIDDEN_PAGE_SENTINEL/);
  });
  // Rule 123 (also 105, 106): the assistant is an agent of its user, so an instance admin's run keeps the admin's grants only.
  let vault: Promise<Vault> | undefined;
  const adminVault = () => (vault ??= buildVault(g));

  const leak = (v: Vault) =>
    new RegExp(
      `HIDDEN_PAGE_SENTINEL|ADMIN_DENIED|admindenied|Admin denied|Private (specimen|vault)|${[v.closed, v.closedTable, v.ruleClosed, g.hiddenPage, g.hiddenSpace].join('|')}`,
    );

  const adminRun = async (v: Vault, name: string, args: Record<string, unknown>) => {
    const round = g.sim.requests.length;
    g.sim.replies = [{ events: toolTurn('', args, name, `a27-${randomUUID()}`) }, { events: answer() }];
    const run = await g.start({ space: v.space, pageId: v.open }, g.admin);
    await until(() => g.sim.requests.length > round, 'admin tool discovery');
    assert.ok(
      offered(g, round).some((t) => t.name === name),
      `${name} must be offered to the admin run`,
    );
    const result = (await g.toolResult(round + 1))[0];
    await g.finish(run);

    // The model's own tool calls name the denied ids on purpose; only what the server sends can leak.
    const sent = JSON.stringify(
        g.sim.requests
          .slice(round)
          .map((r) => ({ ...r, body: { ...r.body, messages: (r.body.messages as { role: string }[] | undefined)?.filter((m) => m.role !== 'assistant') } })),
      ),
      hit = leak(v).exec(sent);

    assert.equal(hit, null, `${name} sent admin-only content to the provider: ${hit ? sent.slice(Math.max(0, hit.index - 160), hit.index + 80) : ''}`);

    return result;
  };

  type Probe = { control: Record<string, unknown>; positive: string; denied?: Record<string, unknown>[]; absent?: Record<string, unknown> };

  const probes: Record<string, (v: Vault) => Probe> = {
    sotai_list_spaces: (v) => ({ control: {}, positive: v.space }),
    sotai_read_page: (v) => ({
      control: { id: v.open },
      positive: 'VAULT_OPEN_SENTINEL',
      denied: [{ id: v.closed }, { id: g.hiddenPage }],
      absent: { id: randomUUID() },
    }),
    sotai_get_page_metadata: (v) => ({
      control: { id: v.open },
      positive: v.open,
      denied: [{ id: v.closed }, { id: g.hiddenPage }],
      absent: { id: randomUUID() },
    }),
    sotai_get_backlinks: (v) => ({
      control: { id: v.open },
      positive: v.linker,
      denied: [{ id: v.closed }, { id: g.hiddenPage }],
      absent: { id: randomUUID() },
    }),
    sotai_table_query: (v) => ({
      control: { id: v.openTable },
      positive: 'VAULT_OPEN_ROW',
      denied: [{ id: v.closedTable }, { id: g.hiddenPage }],
      absent: { id: randomUUID() },
    }),
    sotai_search_pages: (v) => ({
      control: { query: 'specimen', space: v.space },
      positive: v.open,
      denied: [{ query: 'specimen', space: g.hiddenSpace }],
      absent: { query: 'specimen', space: 'a27-absent-space' },
    }),
    sotai_list_tree: (v) => ({ control: { space: v.space }, positive: v.open, denied: [{ space: g.hiddenSpace }], absent: { space: 'a27-absent-space' } }),
    sotai_list_tags: (v) => ({
      control: { space: v.space },
      positive: 'vaultopentag',
      denied: [{ space: g.hiddenSpace }],
      absent: { space: 'a27-absent-space' },
    }),
    sotai_list_properties: (v) => ({
      control: { space: v.space },
      positive: 'vaultopen',
      denied: [{ space: g.hiddenSpace }],
      absent: { space: 'a27-absent-space' },
    }),
    sotai_get_graph: (v) => ({ control: { space: v.space }, positive: v.open, denied: [{ space: g.hiddenSpace }], absent: { space: 'a27-absent-space' } }),
    sotai_list_unresolved_links: (v) => ({
      control: { space: v.space },
      positive: v.linker,
      denied: [{ space: g.hiddenSpace }],
      absent: { space: 'a27-absent-space' },
    }),
  };

  for (const name of Object.keys(probes))
    g.test(`A27.${name}`, 'admin run reads only granted content through the tool; hidden and absent agree', async () => {
      const v = await adminVault();
      const probe = probes[name](v);
      const good = await adminRun(v, name, probe.control);
      assert.equal(good.status, 'success', `${name} granted positive control`);
      assert.ok(JSON.stringify(good).includes(probe.positive), `${name} returns granted fixture data`);
      assert.doesNotMatch(JSON.stringify(good), leak(v));

      for (const args of probe.denied ?? []) {
        const denied = await adminRun(v, name, args);
        const absent = await adminRun(v, name, probe.absent ?? {});
        assert.equal(denied.status, 'error');
        assert.deepEqual(denied.content, absent.content, `${name} hidden/absent equivalence for the admin`);
      }
    });
  g.test('A28', 'admin run omits a restricted .agent rule it has no grant on', async () => {
    const v = await adminVault();
    g.sim.replies = [{ events: answer() }];
    await g.finish(await g.start({ space: v.space, pageId: v.open }, g.admin));
    assert.equal(g.sim.requests.length, 1);
    assert.doesNotMatch(JSON.stringify(g.sim.requests), /ADMIN_DENIED_RULE_SENTINEL/);
  });
  g.test('A29', 'admin with a viewer grant still gets the granted page and .agent rule', async () => {
    const v = await adminVault();
    g.sim.replies = [{ events: toolTurn(v.open) }, { events: answer() }];
    const run = await g.start({ space: v.space, pageId: v.open }, g.admin);
    const result = (await g.toolResult())[0];
    await g.finish(run);
    assert.equal(result.status, 'success');
    assert.match(JSON.stringify(result), /VAULT_OPEN_SENTINEL/);
    assert.match(JSON.stringify(g.sim.requests[0].body), /VAULT_RULE_OPEN_SENTINEL/, 'granted rule reaches the model');
  });
}
