import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { AgentGate, object, until, text, terminals, field } from './gate.ts';
import { complete, finalAnswer } from './fake.ts';

const root = (slug: string) => `/api/public/spaces/${slug}/assistant`;

export function publicParity(g: AgentGate) {
  g.test('U01', 'ineligible public sites return the same 404 before service work', async () => {
    const pub = await g.site();
    const control = await g.publicStart(pub.slug);
    await g.publicFinish(pub.slug, control);
    await g.http.json(
      `/api/spaces/${pub.slug}/public-settings`,
      'PUT',
      { subdomain: null, domain: null, allowDownload: false, allowAssistant: false },
      g.admin,
    );
    const count = g.requestCount();
    const responses = [];

    for (const slug of [pub.slug, g.hiddenSpace, 'unknown-public-site'])
      responses.push(await g.http.call(`${root(slug)}/runs`, 'POST', { message: 'Ineligible site question' }));

    for (const response of responses) {
      assert.equal(response.status, 404);
      assert.equal(response.text, responses[0].text);
    }

    assert.equal(g.requestCount(), count);
  });
  g.test('U02', 'guest history continuation events and Stop require the right token and site', async () => {
    const pub = await g.site(),
      other = await g.site();

    const run = await g.publicStart(pub.slug);
    await g.publicFinish(pub.slug, run);
    const stored = await g.rows('SELECT guest_token_hash FROM ai_conversations WHERE id=$1', [run.conversationId]);
    assert.equal(stored[0].guest_token_hash, createHash('sha256').update(run.guestToken).digest('hex'));
    assert.equal((await g.http.call(`${root(pub.slug)}/conversations/${run.conversationId}?guestToken=${run.guestToken}`)).status, 200);
    const count = g.requestCount();

    for (const slug of [pub.slug, other.slug])
      for (const token of ['', 'malformed', '0'.repeat(48), ...(slug === other.slug ? [run.guestToken] : [])]) {
        assert.equal((await g.http.call(`${root(slug)}/conversations/${run.conversationId}?guestToken=${token}`)).status, 404);
        assert.equal((await g.http.call(`${root(slug)}/runs/${run.runId}/events?guestToken=${token}`)).status, 404);
        assert.equal((await g.http.call(`${root(slug)}/runs/${run.runId}/stop`, 'POST', { guestToken: token })).status, 404);
        assert.equal(
          (
            await g.http.call(`${root(slug)}/runs`, 'POST', {
              message: 'Forged continuation',
              conversationId: run.conversationId,
              ...(token ? { guestToken: token } : {}),
            })
          ).status,
          404,
        );
      }

    assert.equal(g.requestCount(), count);
    const next = await g.publicStart(pub.slug, { conversationId: run.conversationId, guestToken: run.guestToken });
    assert.equal(next.conversationId, run.conversationId);
    await g.publicFinish(pub.slug, next);
  });
  g.test('U03', 'public tools read the visible control and deny private or restricted pages', async () => {
    const pub = await g.site();
    g.agent.hold();
    const index = g.requestCount();
    const run = await g.publicStart(pub.slug);
    const cap = await g.capture(index);
    const visible = await g.mcp(cap.grant, 'sotai_read_page', { id: pub.page });
    assert.equal(visible.isError, false);
    assert.match(JSON.stringify(visible), /PUBLIC_VISIBLE/);

    for (const id of [pub.hidden, g.hiddenPage]) {
      const result = await g.mcp(cap.grant, 'sotai_read_page', { id });
      const absent = await g.mcp(cap.grant, 'sotai_read_page', { id: '00000000-0000-4000-8000-000000000000' });
      assert.equal(result.isError, true);
      assert.deepEqual(result.content, absent.content);
      assert.doesNotMatch(JSON.stringify(result), /PUBLIC_HIDDEN|HIDDEN_PAGE_SENTINEL/);
    }

    g.agent.release();
    await g.publicFinish(pub.slug, run);
  });
  g.test('U04', 'public history properties rules templates and base queries stay excluded', async () => {
    await g.ensureRules();
    const folder = field(await g.http.json('/api/folders', 'POST', { parent: g.space, name: 'Template specimens' }, g.admin), 'id');
    await g.db.query("UPDATE authorization_nodes SET path='_templates' WHERE id=$1", [folder]);
    await g.stack.restart();
    await g.select();
    const template = await g.createPage(g.admin, folder, 'Hidden template', 'TEMPLATE_HIDDEN');
    const pub = { slug: g.space, page: g.page };
    await g.http.json(`/api/nodes/${pub.slug}/publication`, 'PUT', undefined, g.admin);
    await g.http.json(`/api/spaces/${pub.slug}/public-settings`, 'PUT', { subdomain: null, domain: null, allowDownload: false, allowAssistant: true }, g.admin);

    const base = field(
      await g.http.json(
        '/api/pages',
        'POST',
        { parent: pub.slug, title: 'Public base', kind: 'base', base: 'views:\n  - type: table\n    name: All\n    order: [file.name]\n' },
        g.admin,
      ),
      'id',
    );

    g.agent.hold();
    const index = g.requestCount();
    const run = await g.publicStart(pub.slug);
    const cap = await g.capture(index);

    for (const name of ['sotai_page_history', 'sotai_page_at_sha', 'sotai_list_properties', 'sotai_update_page', 'sotai_search', 'sotai_fetch']) {
      assert.ok(!cap.tools.some((t) => t.name === name));
      assert.equal((await g.mcp(cap.grant, name, { id: pub.page, space: pub.slug, sha: '0'.repeat(40) })).isError, true);
    }

    assert.equal((await g.mcp(cap.grant, 'sotai_read_page', { id: g.rule })).isError, true);
    const templateResult = await g.mcp(cap.grant, 'sotai_read_page', { id: template });
    assert.equal(templateResult.isError, true);
    assert.doesNotMatch(JSON.stringify(templateResult), /TEMPLATE_HIDDEN/);
    assert.equal((await g.mcp(cap.grant, 'sotai_query_base', { id: base })).isError, true);
    assert.doesNotMatch(JSON.stringify(cap.body), /AUTHORIZED_RULE_SENTINEL/);
    g.agent.release();
    await g.publicFinish(pub.slug, run);
  });
  g.test('U05', 'public caller cannot choose Agent or replace identity', async () => {
    const pub = await g.site();

    for (const extra of [{ runMode: 'agent' }, { userId: g.admin.id }, { publicSpace: g.hiddenSpace }]) {
      const response = await g.http.call(`${root(pub.slug)}/runs`, 'POST', { message: 'Forged public mode', ...extra });
      assert.equal(response.status, 400);
    }

    assert.equal(g.requestCount(), 0);
  });

  for (const budget of ['ip', 'space'])
    g.test(`U06.${budget}`, 'hourly limit returns 429 and Retry-After before conversation or service side effects', async () => {
      await g.stack.restart({
        PUBLIC_ASSISTANT_RUNS_PER_HOUR: budget === 'ip' ? '2' : '100',
        PUBLIC_ASSISTANT_SPACE_RUNS_PER_HOUR: budget === 'space' ? '2' : '100',
      });

      try {
        const pub = await g.site();

        for (let n = 0; n < 2; n++) {
          const run = await g.publicStart(pub.slug);
          await g.publicFinish(pub.slug, run);
        }

        const before = await g.rows('SELECT id FROM ai_conversations ORDER BY id');
        const count = g.requestCount();
        const response = await g.http.call(`${root(pub.slug)}/runs`, 'POST', { message: 'Over hourly limit' });
        assert.equal(response.status, 429);
        assert.ok(Number(response.headers.get('retry-after')) > 0);
        assert.equal(g.requestCount(), count);
        assert.deepEqual(await g.rows('SELECT id FROM ai_conversations ORDER BY id'), before);
      } finally {
        await g.stack.restart();
      }
    });
  g.test('U07', 'public tools recheck page access and history rechecks site publication', async () => {
    const pub = await g.site();
    g.agent.hold();
    const index = g.requestCount();
    const run = await g.publicStart(pub.slug);
    const cap = await g.capture(index);
    assert.equal((await g.mcp(cap.grant, 'sotai_read_page', { id: pub.page })).isError, false);
    await g.http.json(`/api/nodes/${pub.page}/restriction`, 'PUT', undefined, g.admin);
    assert.equal((await g.mcp(cap.grant, 'sotai_read_page', { id: pub.page })).isError, true);
    g.agent.release();
    await g.publicFinish(pub.slug, run);
    await g.http.json(`/api/nodes/${pub.slug}/publication`, 'DELETE', undefined, g.admin);
    assert.equal((await g.http.call(`${root(pub.slug)}/conversations/${run.conversationId}?guestToken=${run.guestToken}`)).status, 404);
  });
  g.test('U08', 'disabled public visitor refuses work without an ordinary-user fallback', async () => {
    const pub = await g.site();
    const control = await g.publicStart(pub.slug);
    await g.publicFinish(pub.slug, control);
    const users = await g.rows('SELECT id FROM users WHERE is_system=true');
    assert.equal(users.length, 1, 'single system visitor fixture');
    await g.db.query('UPDATE users SET disabled=true WHERE id=$1', [users[0].id]);
    const count = g.requestCount();

    try {
      assert.equal((await g.http.call(`${root(pub.slug)}/runs`, 'POST', { message: 'Unavailable visitor' })).status, 503);
      assert.equal(g.requestCount(), count);
    } finally {
      await g.db.query('UPDATE users SET disabled=false WHERE id=$1', [users[0].id]);
    }
  });
  g.test('U09', 'hidden invalid and other-site page hints disclose no metadata', async () => {
    const pub = await g.site();

    for (const pageId of [pub.hidden, g.hiddenPage, 'dir:invalid']) {
      const index = g.requestCount();
      const run = await g.publicStart(pub.slug, { pageId });
      await g.publicFinish(pub.slug, run);
      const body = JSON.stringify(g.agent.requests[index].body);
      assert.doesNotMatch(body, /PUBLIC_HIDDEN|HIDDEN_PAGE_SENTINEL|Private specimen|Hidden guide/);
      assert.ok(!body.includes(pageId));
    }
  });
  g.test('U10.stop', 'guest Stop cancels only the owned run and revokes its grant', async () => {
    const pub = await g.site();
    g.agent.hold();
    const index = g.requestCount();
    const run = await g.publicStart(pub.slug);
    const cap = await g.capture(index);
    assert.equal((await g.http.call(`${root(pub.slug)}/runs/${run.runId}/stop`, 'POST', { guestToken: 'wrong' })).status, 404);
    assert.equal(cap.closed, false);
    assert.equal((await g.http.call(`${root(pub.slug)}/runs/${run.runId}/stop`, 'POST', { guestToken: run.guestToken })).status, 202);
    await g.publicFinish(pub.slug, run, 'stopped');
    await until(() => cap.closed, 'public Stop closes request');
    await g.refused(cap.grant);
  });
  g.test('U11.steps', 'public stream suppresses reasoning and tool output', async () => {
    const pub = await g.site();
    const index = g.requestCount();
    g.agent.plan([
      { kind: 'events', events: [{ type: 'step', id: 'reasoning', kind: 'reasoning', status: 'running', text: 'PRIVATE_REASONING' }] },
      { kind: 'tool', name: 'sotai_read_page', args: { id: pub.page } },
      { kind: 'events', events: finalAnswer },
    ]);
    const run = await g.publicStart(pub.slug);
    const result = await g.publicFinish(pub.slug, run);
    assert.equal(g.agent.requests[index].discovery, 'ready');
    assert.doesNotMatch(JSON.stringify(result), /PRIVATE_REASONING|PUBLIC_VISIBLE/);
    assert.equal(text(result), 'Neutral agent answer.');
    assert.equal(terminals(result).length, 1);
  });
}
