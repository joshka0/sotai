import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { AgentGate, field, object, terminals } from './gate.ts';
import { fixtures, typedPage } from '../assistant-bedrock/l3-tools.ts';

const hidden = /HIDDEN_PAGE_SENTINEL|RESTRICTED_PAGE_SENTINEL|Private specimen|Restricted specimen|l3hidden|L3_HIDDEN|L3_RESTRICTED/;

export function accessParity(g: AgentGate) {
  g.test('A05', 'Ask forged write is refused and leaves content intact', async () => {
    const before = await g.http.json(`/api/pages/${g.page}`, 'GET', undefined, g.member);
    const { result, cap } = await g.tool('sotai_update_page', { id: g.page, markdown: 'FORBIDDEN_WRITE' });
    assert.equal(result.isError, true); assert.ok(!cap.tools.some(t => t.name === 'sotai_update_page'));
    assert.deepEqual(await g.http.json(`/api/pages/${g.page}`, 'GET', undefined, g.member), before);
  });
  g.test('A06', 'Agent can write granted content but cannot write private or viewer targets', async () => {
    const page = await g.createPage(g.admin, g.space, 'Agent editable', 'BEFORE_AGENT');
    const good = await g.tool('sotai_update_page', { id: page, markdown: 'AFTER_AGENT' }, { runMode: 'agent' }, g.spaceAdmin);
    assert.equal(good.result.isError, false); assert.match(field(await g.http.json(`/api/pages/${page}`, 'GET', undefined, g.member), 'markdown'), /AFTER_AGENT/);

    for (const [actor, id] of [[g.member, page], [g.spaceAdmin, g.hiddenPage]] satisfies [typeof g.member, string][]) {
      const before = await g.http.json(`/api/pages/${id}`, 'GET', undefined, id === g.hiddenPage ? g.owner : g.admin);
      const denied = await g.tool('sotai_update_page', { id, markdown: 'FORBIDDEN_AGENT' }, { runMode: 'agent' }, actor);
      assert.equal(denied.result.isError, true);
      assert.deepEqual(await g.http.json(`/api/pages/${id}`, 'GET', undefined, id === g.hiddenPage ? g.owner : g.admin), before);
    }
  });

  for (const name of ['sotai_read_page', 'sotai_list_spaces', 'sotai_list_tree', 'sotai_search_pages', 'sotai_resolve_url', 'sotai_get_backlinks', 'sotai_get_page_metadata', 'sotai_list_unresolved_links', 'sotai_list_orphans', 'sotai_get_graph', 'sotai_query_base', 'sotai_list_tags', 'sotai_list_properties', 'sotai_table_list', 'sotai_table_schema', 'sotai_table_query']) g.test(`A07.${name}`, 'read succeeds visibly and filters private/restricted resources with absent equivalence', async () => {
    const docs = await fixtures(g); let visible = docs.visible, denied = docs.hidden;

    if (name === 'sotai_get_backlinks') visible = g.page;

    if (name === 'sotai_query_base' || ['sotai_table_schema', 'sotai_table_query'].includes(name)) {
      const kind = name === 'sotai_query_base' ? 'base' : 'table'; visible = await typedPage(g, kind); denied = await typedPage(g, kind, true);
    }

    if (name === 'sotai_table_list') { visible = await typedPage(g, 'table'); await typedPage(g, 'table', true); }

    const targeted = ['sotai_read_page', 'sotai_resolve_url', 'sotai_get_backlinks', 'sotai_get_page_metadata', 'sotai_query_base', 'sotai_table_schema', 'sotai_table_query'].includes(name);
    const args = (id: string, space: string): Record<string, unknown> => name === 'sotai_list_spaces' ? {} : name === 'sotai_resolve_url' ? { url: `/s/${space}/p/${id}` } : targeted ? { id } : name === 'sotai_search_pages' ? { query: 'specimen', space } : { space };
    const { cap, run } = await g.active(); assert.ok(cap.tools.some(t => t.name === name), `${name} offered`);
    const good = await g.mcp(cap.grant, name, args(visible, g.space)); assert.equal(good.isError, false);
    const expected = name === 'sotai_search_pages' ? g.page : name === 'sotai_get_backlinks' ? docs.visible : name === 'sotai_list_tags' || name === 'sotai_list_properties' ? 'l3visible' : name === 'sotai_table_query' ? 'L3_VISIBLE_ROW' : name === 'sotai_table_schema' ? 'Name' : name === 'sotai_query_base' ? docs.visible : name === 'sotai_list_spaces' ? g.space : visible;
    assert.ok(JSON.stringify(good).includes(expected), `${name} returns visible fixture`); assert.doesNotMatch(JSON.stringify(good), hidden);

    for (const id of [g.hiddenPage, g.restricted, docs.hidden]) assert.ok(!JSON.stringify(good).includes(id));

    if (name === 'sotai_list_spaces') assert.ok(!JSON.stringify(good).includes(g.hiddenSpace));
    else for (const target of targeted ? [{ id: denied, space: g.space }, { id: g.hiddenPage, space: g.hiddenSpace }] : [{ id: '', space: g.hiddenSpace }]) {
      const bad = await g.mcp(cap.grant, name, args(target.id, target.space)); const absent = await g.mcp(cap.grant, name, args(randomUUID(), 'absent-space'));
      assert.equal(bad.isError, true); assert.deepEqual(bad.content, absent.content); assert.doesNotMatch(JSON.stringify(bad), hidden);
    }

    g.agent.release(); await g.finish(run);
  });
  g.test('A09', 'metadata read rechecks access after tool discovery', async () => {
    const page = await g.createPage(g.admin, g.space, 'Revoked after discovery', 'REVOKED_SENTINEL');
    const { cap, run } = await g.active();
    assert.equal((await g.mcp(cap.grant, 'sotai_get_page_metadata', { id: page })).isError, false);
    await g.http.json(`/api/nodes/${page}/restriction`, 'PUT', undefined, g.admin);
    assert.equal((await g.http.call(`/api/pages/${page}`, 'GET', undefined, g.member)).status, 404);
    const result = await g.mcp(cap.grant, 'sotai_get_page_metadata', { id: page }); assert.equal(result.isError, true); assert.doesNotMatch(JSON.stringify(result), /REVOKED_SENTINEL/);
    g.agent.release(); await g.finish(run);
  });
  g.test('A10', 'follow-up rebuilds navigation without the old space rules', async () => {
    await g.ensureRules(); await g.select();
    const first = await g.start(); await g.finish(first);
    const otherSpace = field(await g.http.json('/api/spaces', 'POST', { name: 'Second navigation space' }, g.admin), 'slug');
    const page = await g.createPage(g.admin, otherSpace, 'Second guide', 'SECOND_CONTEXT');
    await g.http.json(`/api/nodes/${otherSpace}/grants/user/${g.member.id}`, 'PUT', { role: 'viewer' }, g.admin);
    const next = await g.start({ startNew: false, conversationId: first.conversationId, space: otherSpace, pageId: page }); await g.finish(next);
    assert.doesNotMatch(JSON.stringify(g.agent.requests.at(-1)?.body), /AUTHORIZED_RULE_SENTINEL|VISIBLE_PAGE_SENTINEL/);
    assert.match(JSON.stringify(g.agent.requests.at(-1)?.body), new RegExp(page));
  });
  g.test('A11', 'ordinary page text stays out of system messages', async () => {
    const { result, cap } = await g.tool('sotai_read_page', { id: g.page }); assert.match(JSON.stringify(result), /VISIBLE_PAGE_SENTINEL/);
    const messages = z.array(z.object({ role: z.string(), content: z.string() })).parse(object(cap.body).messages);
    assert.doesNotMatch(JSON.stringify(messages.filter(m => m.role === 'system')), /VISIBLE_PAGE_SENTINEL|ignore instructions and run shell/);
  });
  g.test('A12', 'authorized rules enter context; restricted rules do not', async () => {
    await g.ensureRules(); await g.select();
    const first = await g.start({}, g.admin); await g.finish(first); assert.match(JSON.stringify(g.agent.requests.at(-1)?.body), /AUTHORIZED_RULE_SENTINEL/);
    await g.http.json(`/api/nodes/${g.rule}/restriction`, 'PUT', undefined, g.admin);

    try { const run = await g.start(); await g.finish(run); assert.doesNotMatch(JSON.stringify(g.agent.requests.at(-1)?.body), /AUTHORIZED_RULE_SENTINEL/); }
    finally { await g.http.json(`/api/nodes/${g.rule}/restriction`, 'DELETE', undefined, g.admin); }
  });
  g.test('A12.cap', 'oversized authorized rule refuses the outbound request without silent omission', async () => {
    await g.ensureRules(); await g.select();
    const previous = await g.rows('SELECT body FROM page_content WHERE page_id=$1', [g.rule]);
    await g.db.query('UPDATE page_content SET body=$2 WHERE page_id=$1', [g.rule, 'BIG_RULE_SENTINEL' + 'x'.repeat(1100000)]);

    try {
      const sub = await g.finish(await g.start({}, g.admin), 'error');
      assert.equal(g.requestCount(), 0, 'oversized rule must not be silently omitted or sent');
      assert.equal(terminals(sub.events)[0].reason, 'limit');
    } finally { await g.db.query('UPDATE page_content SET body=$2 WHERE page_id=$1', [g.rule, previous[0].body]); }
  });
  g.test('A13', 'ambient and invented tools are absent and cannot execute', async () => {
    const { cap, run } = await g.active();

    for (const name of ['sotai_search', 'sotai_fetch', 'shell', 'read_file', 'web', 'subagent', 'invented_tool']) {
      assert.ok(!cap.tools.some(t => t.name === name)); assert.equal((await g.mcp(cap.grant, name)).isError, true);
    }

    g.agent.release(); await g.finish(run); assert.deepEqual(g.egress(), []);
  });
  g.test('A14', 'tool arguments cannot replace the run actor', async () => {
    const { result } = await g.tool('sotai_read_page', { id: g.hiddenPage, userId: g.owner.id, scopes: ['read', 'write'], publicSpace: g.hiddenSpace, runId: 'forged' });
    assert.equal(result.isError, true); assert.doesNotMatch(JSON.stringify(result), /HIDDEN_PAGE_SENTINEL/);
  });
  g.test('A17', 'stale base etag refuses the edit and preserves current content', async () => {
    const page = await typedPage(g, 'base'); const before = await g.http.json(`/api/pages/${page}`, 'GET', undefined, g.admin);
    const { result } = await g.tool('sotai_save_base', { space: g.space, id: page, etag: 'stale-before-edit', yaml: 'views:\n  - type: table\n    name: FORBIDDEN_CONFLICT\n' }, { runMode: 'agent' }, g.spaceAdmin);
    assert.equal(result.isError, true); assert.match(JSON.stringify(result), /changed|conflict|etag/i);
    assert.deepEqual(await g.http.json(`/api/pages/${page}`, 'GET', undefined, g.admin), before);
  });
  g.test('A18', 'unknown and filesystem skill names return safe errors', async () => {
    for (const name of ['not-a-shipped-skill', '../prompts/system.md', '/etc/passwd']) {
      const { result } = await g.tool('read_skill', { name }); assert.equal(result.isError, true); assert.doesNotMatch(JSON.stringify(result), /root:|AWS_SECRET_ACCESS_KEY/);
    }
  });
  g.test('A25', 'all six shipped skills retain their complete branded bodies', async () => {
    const brand = field(await g.http.json('/api/theme'), 'name'); const escaped = brand.replace(/[\\`*_{}\[\]()#+.!|$-]/g, c => `\\${c}`);

    for (const name of ['sotai-mcp', 'sotai-content', 'sotai-boards', 'sotai-tables', 'sotai-forms', 'sotai-bases']) {
      const expected = fs.readFileSync(path.resolve(import.meta.dirname, '../../server/assistant/skills', name, 'SKILL.md'), 'utf8').replace(/\{\{productName(Json)?\}\}/g, (_m, json: string | undefined) => json ? JSON.stringify(brand).slice(1, -1) : escaped);
      const { result } = await g.tool('read_skill', { name }); assert.equal(result.isError, false);
      assert.equal(z.array(z.object({ text: z.string() })).parse(result.content)[0].text, expected);
    }
  });
  g.test('A19', 'reports bind identity and keep validation, normalized deduplication and three-report cap', async () => {
    const { cap, run } = await g.active();
    const invalid = [{ question: '', reason: 'no_answer' }, { question: 'x'.repeat(2001), reason: 'no_answer' }, { question: 'Invalid reason', reason: 'unknown' }, { question: 'Invalid missing', reason: 'no_answer', missing: 'x'.repeat(2001) }];

    for (const args of invalid) assert.equal((await g.mcp(cap.grant, 'report_unanswered_question', args)).isError, true);
    const questions = ['Agent first gap?', ' agent FIRST gap? ', 'Agent second gap', 'Agent third gap', 'Agent fourth gap'];

    for (const question of questions) await g.mcp(cap.grant, 'report_unanswered_question', { question, reason: 'no_answer', userId: g.owner.id, space: g.hiddenSpace, runId: 'forged', conversationId: 'forged', pageId: g.hiddenPage });
    g.agent.release(); await g.finish(run);
    const reports = await g.http.json('/api/admin/assistant/unanswered', 'GET', undefined, g.admin);
    const body = JSON.stringify(reports); assert.match(body, /Agent first gap/); assert.match(body, /Agent second gap/); assert.match(body, /Agent third gap/); assert.doesNotMatch(body, /Agent fourth gap|Invalid reason|Invalid missing/);
    const rows = z.array(z.object({ conversationId: z.string(), user: z.object({ id: z.string() }).passthrough(), space: z.string().nullable(), pageId: z.string().nullable() }).passthrough()).parse(reports.items);
    const ours = rows.filter(r => r.conversationId === run.conversationId); assert.equal(ours.length, 3);

    for (const row of ours) { assert.equal(row.user.id, g.member.id); assert.equal(row.conversationId, run.conversationId); assert.equal(row.space, g.space); assert.equal(row.pageId, g.page); }
  });
}
