import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { AgentGate, field, until, object } from './gate.ts';
import { complete } from './fake.ts';
import { definitionsSchema } from '../assistant-bedrock/l3-tools.ts';

export function extendedParity(g: AgentGate) {
  for (const mode of ['ask', 'agent', 'public'])
    g.test(`A20.${mode}`, 'grant discovery equals captured real assistant names and schemas', async () => {
      const contract = z
        .object({ source: z.string(), ask: definitionsSchema, agent: definitionsSchema, public: definitionsSchema })
        .passthrough()
        .parse(JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'tool-contract.json'), 'utf8')));

      let tools;

      if (mode === 'public') {
        const pub = await g.site();
        g.agent.hold();
        const index = g.requestCount();
        const run = await g.publicStart(pub.slug);
        tools = (await g.capture(index)).tools;
        g.agent.release();
        await g.publicFinish(pub.slug, run);
      } else {
        const { cap, run } = await g.active({ runMode: mode });
        tools = cap.tools;
        g.agent.release();
        await g.finish(run);
      }

      const sort = (items: z.infer<typeof definitionsSchema>) =>
        [...items].map(({ name, inputSchema }) => ({ name, inputSchema })).sort((a, b) => a.name.localeCompare(b.name));

      const expected = mode === 'ask' ? contract.ask : mode === 'agent' ? contract.agent : contract.public;
      assert.ok(expected.length > 1 && expected.some((t) => t.name === 'sotai_read_page'));
      assert.deepEqual(sort(tools), sort(expected));
    });
  g.test('A22', 'hidden edits cannot change visible tags properties graph or backlink counts', async () => {
    const pagePath = field(await g.http.json(`/api/pages/${g.page}`, 'GET', undefined, g.member), 'path');
    const page = await g.createPage(g.admin, g.space, 'Hidden count source', 'Hidden source');
    await g.http.json(`/api/nodes/${page}/restriction`, 'PUT', undefined, g.admin);
    const { cap, run } = await g.active();
    const names = ['sotai_list_tags', 'sotai_list_properties', 'sotai_get_graph', 'sotai_get_backlinks'];
    const args = (name: string) => (name === 'sotai_get_backlinks' ? { id: g.page } : { space: g.space });
    const before = [];

    for (const name of names) {
      const result = await g.mcp(cap.grant, name, args(name));
      assert.equal(result.isError, false);
      before.push(result.content);
    }

    await g.http.json(`/api/pages/${page}`, 'PUT', { markdown: `[[${pagePath}]] HIDDEN_COUNT` }, g.admin);
    await g.http.json(`/api/pages/${page}/properties`, 'PUT', { properties: { hiddencount: 'HIDDEN_COUNT', tags: ['hiddencount'] } }, g.admin);

    for (const [i, name] of names.entries()) {
      const result = await g.mcp(cap.grant, name, args(name));
      assert.equal(result.isError, false);
      assert.deepEqual(result.content, before[i], `${name} hidden count`);
    }

    g.agent.release();
    await g.finish(run);
  });

  for (const cancellation of ['Stop', 'Off', 'removal'])
    g.test(`A23.${cancellation}`, 'cancellation during blocked grant write prevents late commit and revokes the grant', async () => {
      const user = await g.http.invite(g.admin, `blocked-${cancellation.toLowerCase()}-${Date.now()}`);
      await g.http.json(`/api/nodes/${g.space}/grants/user/${user.id}`, 'PUT', { role: 'editor' }, g.admin);
      const page = await g.createPage(g.admin, g.space, 'Blocked edit', 'BEFORE_BLOCKED');
      const before = await g.http.json(`/api/pages/${page}`, 'GET', undefined, g.admin);
      const { cap, run } = await g.active({ runMode: 'agent' }, user);
      await g.db.query('BEGIN');
      await g.db.query('LOCK TABLE page_content IN ACCESS EXCLUSIVE MODE');
      let pending: Promise<unknown> | undefined;

      try {
        pending = g.mcp(cap.grant, 'sotai_update_page', { id: page, markdown: 'FORBIDDEN_LATE_WRITE' }).catch((error) => ({ error: String(error) }));
        await until(async () => {
          await g.db.query('SELECT pg_stat_clear_snapshot()');

          return (
            (await g.rows("SELECT pid FROM pg_stat_activity WHERE wait_event_type='Lock' AND query ILIKE '%page_content%' AND pid<>pg_backend_pid()")).length >
            0
          );
        }, 'real grant write waits on database lock');
        g.save(
          `A23-${cancellation}-blocked.json`,
          await g.rows("SELECT pid FROM pg_stat_activity WHERE wait_event_type='Lock' AND query ILIKE '%page_content%' AND pid<>pg_backend_pid()"),
        );
        const started = Date.now();

        const response =
          cancellation === 'Stop'
            ? await g.http.call(`/api/assistant/runs/${run.runId}/stop`, 'POST', undefined, user)
            : cancellation === 'Off'
              ? await g.http.call('/api/admin/assistant/runtime', 'PUT', { runtime: 'off' }, g.admin)
              : await g.http.call(`/api/users/${user.id}`, 'DELETE', {}, g.admin);

        assert.ok((cancellation === 'removal' ? [204] : cancellation === 'Off' ? [200, 503] : [202, 503]).includes(response.status));
        assert.ok(Date.now() - started < 10_000, 'bounded cancellation acknowledgement');
      } finally {
        await g.db.query('ROLLBACK');
      }

      if (pending) await pending;
      await g.refused(cap.grant);

      if (cancellation === 'removal')
        assert.equal((await g.http.call(`/api/admin/assistant/conversations/${run.conversationId}`, 'GET', undefined, g.admin)).status, 404);
      else await g.finish(run, 'stopped');
      assert.deepEqual(await g.http.json(`/api/pages/${page}`, 'GET', undefined, g.admin), before);
    });
  g.test('A24', 'a retained grant cannot write or report after terminal completion', async () => {
    const page = await g.createPage(g.admin, g.space, 'Terminal protected', 'BEFORE_TERMINAL');
    const { cap, run } = await g.active({ runMode: 'agent' }, g.spaceAdmin);
    g.agent.release();
    await g.finish(run);
    await g.refused(cap.grant);
    const reports = await g.http.json('/api/admin/assistant/unanswered', 'GET', undefined, g.admin);

    for (const [name, args] of [
      ['sotai_update_page', { id: page, markdown: 'FORBIDDEN_TERMINAL' }],
      ['report_unanswered_question', { question: 'Forbidden terminal report', reason: 'no_answer' }],
    ] satisfies [string, Record<string, unknown>][]) {
      let refused = false;

      try {
        refused = (await g.mcp(cap.grant, name, args)).isError === true;
      } catch {
        refused = true;
      }

      assert.ok(refused);
    }

    assert.match(field(await g.http.json(`/api/pages/${page}`, 'GET', undefined, g.admin), 'markdown'), /BEFORE_TERMINAL/);
    assert.deepEqual(await g.http.json('/api/admin/assistant/unanswered', 'GET', undefined, g.admin), reports);
  });
  g.test('A28', 'admin context omits rules without a grant and includes granted rules', async () => {
    const space = field(await g.http.json('/api/spaces', 'POST', { name: 'Admin rule vault' }, g.owner), 'slug');
    await g.http.json(`/api/nodes/${space}/grants/user/${g.admin.id}`, 'PUT', { role: 'viewer' }, g.owner);
    const page = await g.createPage(g.owner, space, 'Granted guide', 'GRANTED_GUIDE');
    const folder = field(await g.http.json('/api/folders', 'POST', { parent: space, name: 'Agent rules' }, g.owner), 'id');
    await g.db.query("UPDATE authorization_nodes SET path='.agent' WHERE id=$1", [folder]);
    await g.stack.restart();
    await g.select();
    const open = await g.createPage(g.owner, folder, 'Granted rule', 'ADMIN_GRANTED_RULE');
    const closed = await g.createPage(g.owner, folder, 'Closed rule', 'ADMIN_DENIED_RULE');
    await g.http.json(`/api/nodes/${closed}/restriction`, 'PUT', undefined, g.owner);
    assert.equal((await g.http.call(`/api/pages/${closed}`, 'GET', undefined, g.admin)).status, 200, 'person admin-read control');

    const { cap } = await g.scripted(
      [
        { kind: 'tool', name: 'sotai_read_page', args: { id: page } },
        { kind: 'events', events: [{ type: 'text', delta: 'Granted answer.' }, complete] },
      ],
      { space, pageId: page },
      g.admin,
    );

    assert.match(JSON.stringify(cap.calls[0].result), /GRANTED_GUIDE/);
    assert.match(JSON.stringify(cap.body), /ADMIN_GRANTED_RULE/);
    assert.doesNotMatch(JSON.stringify(cap.body), /ADMIN_DENIED_RULE/);
  });
  g.test('A27', 'admin grant reads only granted content through every previously gated admin read', async () => {
    const space = field(await g.http.json('/api/spaces', 'POST', { name: 'Admin grant vault' }, g.owner), 'slug');
    await g.http.json(`/api/nodes/${space}/grants/user/${g.admin.id}`, 'PUT', { role: 'viewer' }, g.owner);
    const open = await g.createPage(g.owner, space, 'Granted specimen', 'ADMIN_GRANTED_BODY');
    const openPath = field(await g.http.json(`/api/pages/${open}`, 'GET', undefined, g.owner), 'path');
    const linker = await g.createPage(g.owner, space, 'Granted linker', `[[${openPath}]] [[granted-missing]]`);
    const closed = await g.createPage(g.owner, space, 'Closed specimen', `ADMIN_DENIED_BODY [[${openPath}]] [[admindenied-missing]]`);
    await g.http.json(`/api/pages/${open}/properties`, 'PUT', { properties: { grantedprop: 'visible', tags: ['grantedtag'] } }, g.owner);
    await g.http.json(
      `/api/pages/${closed}/properties`,
      'PUT',
      { properties: { admindeniedprop: 'ADMIN_DENIED_PROPERTY', tags: ['admindeniedtag'] } },
      g.owner,
    );
    await g.http.json(`/api/nodes/${closed}/restriction`, 'PUT', undefined, g.owner);

    const table = async (restricted: boolean) => {
      const id = field(
        await g.http.json(
          '/api/pages',
          'POST',
          { parent: space, title: restricted ? 'Denied table' : 'Granted table', kind: 'table', columns: [{ id: 'name', name: 'Name', type: 'text' }] },
          g.owner,
        ),
        'id',
      );

      await g.http.json(`/api/tables/${id}/rows`, 'POST', { rows: [{ name: restricted ? 'ADMIN_DENIED_ROW' : 'ADMIN_GRANTED_ROW' }] }, g.owner);

      if (restricted) await g.http.json(`/api/nodes/${id}/restriction`, 'PUT', undefined, g.owner);

      return id;
    };

    const openTable = await table(false),
      closedTable = await table(true);

    assert.equal((await g.http.call(`/api/pages/${closed}`, 'GET', undefined, g.admin)).status, 200, 'person admin-read control');
    const { cap, run } = await g.active({ space, pageId: open }, g.admin);

    const probes: { name: string; args: Record<string, unknown>; positive: string; denied?: Record<string, unknown>[]; absent?: Record<string, unknown> }[] = [
      { name: 'sotai_list_spaces', args: {}, positive: space },
      {
        name: 'sotai_read_page',
        args: { id: open },
        positive: 'ADMIN_GRANTED_BODY',
        denied: [{ id: closed }, { id: g.hiddenPage }],
        absent: { id: '00000000-0000-4000-8000-000000000000' },
      },
      {
        name: 'sotai_get_page_metadata',
        args: { id: open },
        positive: open,
        denied: [{ id: closed }, { id: g.hiddenPage }],
        absent: { id: '00000000-0000-4000-8000-000000000000' },
      },
      {
        name: 'sotai_get_backlinks',
        args: { id: open },
        positive: linker,
        denied: [{ id: closed }, { id: g.hiddenPage }],
        absent: { id: '00000000-0000-4000-8000-000000000000' },
      },
      {
        name: 'sotai_table_query',
        args: { id: openTable },
        positive: 'ADMIN_GRANTED_ROW',
        denied: [{ id: closedTable }, { id: g.hiddenPage }],
        absent: { id: '00000000-0000-4000-8000-000000000000' },
      },
      {
        name: 'sotai_search_pages',
        args: { query: 'specimen', space },
        positive: open,
        denied: [{ query: 'specimen', space: g.hiddenSpace }],
        absent: { query: 'specimen', space: 'absent-admin-vault' },
      },
      ...['sotai_list_tree', 'sotai_list_tags', 'sotai_list_properties', 'sotai_get_graph', 'sotai_list_unresolved_links'].map((name) => ({
        name,
        args: { space },
        positive:
          name === 'sotai_list_tags' ? 'grantedtag' : name === 'sotai_list_properties' ? 'grantedprop' : name === 'sotai_list_unresolved_links' ? linker : open,
        denied: [{ space: g.hiddenSpace }],
        absent: { space: 'absent-admin-vault' },
      })),
    ];

    for (const probe of probes) {
      assert.ok(
        cap.tools.some((t) => t.name === probe.name),
        `${probe.name} offered to admin grant`,
      );
      const good = await g.mcp(cap.grant, probe.name, probe.args);
      const sent = JSON.stringify(good);
      assert.equal(good.isError, false);
      assert.ok(sent.includes(probe.positive), `${probe.name} granted positive control`);
      assert.doesNotMatch(sent, /ADMIN_DENIED|admindenied|Closed specimen|Denied table|HIDDEN_PAGE_SENTINEL/);

      for (const id of [closed, closedTable, g.hiddenPage, g.hiddenSpace]) assert.ok(!sent.includes(id), `${probe.name} leaked denied identifier`);

      for (const args of probe.denied ?? []) {
        const denied = await g.mcp(cap.grant, probe.name, args);
        const absent = await g.mcp(cap.grant, probe.name, probe.absent ?? {});
        assert.equal(denied.isError, true);
        assert.deepEqual(denied.content, absent.content, `${probe.name} admin hidden/absent equivalence`);
      }
    }

    g.agent.release();
    await g.finish(run);
  });
}
