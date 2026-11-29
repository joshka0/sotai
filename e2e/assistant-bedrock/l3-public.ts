import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { Gate, until, terminals } from './gate.ts';
import { eventSchema, field } from './http.ts';
import { object, MODEL } from './simulator.ts';
import { answer, toolTurn } from './eventstream.ts';
import { offered, definitionsSchema, assertAskWritesAbsent, clearSharedCursorKeys } from './l3-tools.ts';

type GuestRun = { runId: string; conversationId: string; guestToken: string };

async function site(g: Gate) {
  const slug = field(await g.http.json('/api/spaces', 'POST', { name: `Public layer three ${randomUUID().slice(0, 8)}` }, g.admin), 'slug');
  await g.http.json(`/api/nodes/${slug}/publication`, 'PUT', undefined, g.admin);
  await g.http.json(`/api/spaces/${slug}/public-settings`, 'PUT', { subdomain: null, domain: null, allowDownload: false, allowAssistant: true }, g.admin);
  const page = await g.createPage(g.admin, slug, 'Published guide', 'L3_PUBLIC_VISIBLE');
  const restricted = await g.createPage(g.admin, slug, 'L3_PUBLIC_HIDDEN', 'L3_PUBLIC_HIDDEN');
  await g.http.json(`/api/nodes/${restricted}/restriction`, 'PUT', undefined, g.admin);
  assert.equal((await g.http.call(`/api/public/spaces/${slug}`)).status, 200);
  assert.equal((await g.http.call(`/api/public/spaces/${slug}/pages/${page}`)).status, 200);
  assert.equal((await g.http.call(`/api/public/spaces/${slug}/pages/${restricted}`)).status, 404);

  return { slug, page, restricted };
}

function route(slug: string) {
  return `/api/public/spaces/${slug}/assistant`;
}

async function start(g: Gate, slug: string, extra: Record<string, unknown> = {}): Promise<GuestRun> {
  const res = await g.http.call(`${route(slug)}/runs`, 'POST', { message: 'Neutral public question', ...extra });
  assert.equal(res.status, 202, 'layer 3 public Ask admission');
  const run = { runId: field(res.body, 'runId'), conversationId: field(res.body, 'conversationId'), guestToken: field(res.body, 'guestToken') };
  g.cleanups.push(async () => {
    await g.http.call(`${route(slug)}/runs/${run.runId}/stop`, 'POST', { guestToken: run.guestToken });
  });

  return run;
}

async function finish(g: Gate, slug: string, run: GuestRun) {
  const res = await g.http.call(`${route(slug)}/runs/${run.runId}/events?guestToken=${run.guestToken}`);
  assert.equal(res.status, 200);

  const events = res.text
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((line) => eventSchema.parse(JSON.parse(line)));

  assert.equal(terminals(events).length, 1);
  assert.equal(terminals(events)[0].type, 'complete');
  g.save(`public-${run.runId}.json`, { events, rows: await g.rows('SELECT id,runtime,model_id,user_id,space FROM ai_runs WHERE id=$1', [run.runId]) });
}

export function publicAsk(g: Gate) {
  g.test('A20.public', 'public Bedrock tool names and schemas equal the observed Cursor public adapter', async () => {
    const pub = await site(g);
    const run = await start(g, pub.slug);
    await finish(g, pub.slug, run);
    const actual = offered(g);
    const file = path.join(g.folder, 'cursor-public.jsonl');
    await assertAskWritesAbsent(g, actual);
    await clearSharedCursorKeys(g, pub.slug);
    await g.select('cursor');
    await g.stack.restart({ BEDROCK_GATE_CURSOR_RECEIPT: file });

    try {
      const cursor = await start(g, pub.slug);
      await finish(g, pub.slug, cursor);

      const captures = fs
        .readFileSync(file, 'utf8')
        .trim()
        .split('\n')
        .map((line) => object(JSON.parse(line)));

      const expected = definitionsSchema.parse(captures.at(-1)?.definitions);
      assert.ok(expected.length > 1 && expected.some((t) => t.name === 'sotai_read_page'), 'nonempty public Cursor fixture positive control');
      const sort = (tools: typeof expected) => [...tools].sort((a, b) => a.name.localeCompare(b.name));
      assert.deepEqual(sort(actual), sort(expected));
      g.save('cursor-public-self-check.json', { adapterObserved: true, definitions: expected });
    } finally {
      await g.stack.restart();
      await g.select();
    }
  });
  g.test('U01.layer3', 'ineligible public sites return the same not-found response before any provider work', async () => {
    const pub = await site(g);
    const control = await start(g, pub.slug);
    await finish(g, pub.slug, control);
    await g.http.json(
      `/api/spaces/${pub.slug}/public-settings`,
      'PUT',
      { subdomain: null, domain: null, allowDownload: false, allowAssistant: false },
      g.admin,
    );
    const before = await g.rows('SELECT id FROM ai_conversations ORDER BY id');
    const requests = g.sim.requests.length;
    const responses = [];

    for (const slug of [pub.slug, g.hiddenSpace, 'l3-unknown-site'])
      responses.push(await g.http.call(`${route(slug)}/runs`, 'POST', { message: 'Ineligible site question' }));

    for (const res of responses) {
      assert.equal(res.status, 404);
      assert.equal(res.text, responses[0].text);
    }

    assert.deepEqual(await g.rows('SELECT id FROM ai_conversations ORDER BY id'), before);
    assert.equal(g.sim.requests.length, requests);
  });
  g.test('U10.guest-boundaries', 'guest token owns continuation, history, events and Stop only on its site', async () => {
    const pub = await site(g),
      other = await site(g);

    const run = await start(g, pub.slug);
    await finish(g, pub.slug, run);
    const stored = (await g.rows('SELECT guest_token_hash,runtime,cursor_agent_id FROM ai_conversations WHERE id=$1', [run.conversationId]))[0];
    assert.equal(stored.guest_token_hash, createHash('sha256').update(run.guestToken).digest('hex'));
    assert.equal(stored.runtime, 'bedrock');
    assert.equal(stored.cursor_agent_id, null);
    const valid = await g.http.call(`${route(pub.slug)}/conversations/${run.conversationId}?guestToken=${run.guestToken}`);
    assert.equal(valid.status, 200);
    const before = await g.rows('SELECT id FROM ai_runs ORDER BY id');
    const requests = g.sim.requests.length;

    for (const token of ['', 'malformed', '0'.repeat(48)]) {
      for (const slug of [pub.slug, other.slug]) {
        assert.equal((await g.http.call(`${route(slug)}/conversations/${run.conversationId}?guestToken=${token}`)).status, 404);
        assert.equal((await g.http.call(`${route(slug)}/runs/${run.runId}/events?guestToken=${token}`)).status, 404);
        assert.equal((await g.http.call(`${route(slug)}/runs/${run.runId}/stop`, 'POST', { guestToken: token })).status, 404);
        assert.equal(
          (
            await g.http.call(`${route(slug)}/runs`, 'POST', {
              message: 'Forged continuation',
              conversationId: run.conversationId,
              ...(token ? { guestToken: token } : {}),
            })
          ).status,
          404,
        );
      }
    }

    assert.equal((await g.http.call(`${route(other.slug)}/conversations/${run.conversationId}?guestToken=${run.guestToken}`)).status, 404);
    assert.equal((await g.http.call(`${route(other.slug)}/runs/${run.runId}/events?guestToken=${run.guestToken}`)).status, 404);
    assert.equal(
      (await g.http.call(`${route(other.slug)}/runs`, 'POST', { message: 'Wrong site', conversationId: run.conversationId, guestToken: run.guestToken }))
        .status,
      404,
    );
    assert.deepEqual(await g.rows('SELECT id FROM ai_runs ORDER BY id'), before);
    assert.equal(g.sim.requests.length, requests);
    const next = await start(g, pub.slug, { conversationId: run.conversationId, guestToken: run.guestToken });
    assert.equal(next.conversationId, run.conversationId);
    await finish(g, pub.slug, next);
  });
  g.test('U10.stop', 'valid guest Stop cancels a running Bedrock request', async () => {
    const pub = await site(g),
      other = await site(g);

    g.sim.replies = [{ events: [], hold: true }];
    const run = await start(g, pub.slug);
    await until(() => g.sim.requests.length === 1, 'public request');

    for (const token of ['', 'malformed', '0'.repeat(48)])
      assert.equal((await g.http.call(`${route(pub.slug)}/runs/${run.runId}/stop`, 'POST', { guestToken: token })).status, 404);
    assert.equal((await g.http.call(`${route(other.slug)}/runs/${run.runId}/stop`, 'POST', { guestToken: run.guestToken })).status, 404);
    assert.equal((await g.rows('SELECT status FROM ai_runs WHERE id=$1', [run.runId]))[0].status, 'running', 'wrong guest Stop must not cancel');
    assert.equal((await g.http.call(`${route(pub.slug)}/runs/${run.runId}/stop`, 'POST', { guestToken: run.guestToken })).status, 202);
    g.sim.release(toolTurn(g.page));
    await until(async () => (await g.rows('SELECT status FROM ai_runs WHERE id=$1', [run.runId]))[0].status === 'cancelled', 'public Stop durable');
    assert.equal(g.sim.requests.length, 1);
  });

  for (const target of ['visible', 'private', 'restricted', 'rules'])
    g.test(`U11.${target}`, 'public sotai_read_page is confined to the published page set', async () => {
      let pub = await site(g);

      if (target === 'rules') {
        await g.http.json(`/api/nodes/${g.space}/publication`, 'PUT', undefined, g.admin);
        await g.http.json(
          `/api/spaces/${g.space}/public-settings`,
          'PUT',
          { subdomain: null, domain: null, allowDownload: false, allowAssistant: true },
          g.admin,
        );
        pub = { slug: g.space, page: g.page, restricted: g.restricted };
      }

      const id = target === 'visible' ? pub.page : target === 'private' ? g.hiddenPage : target === 'rules' ? g.rule : pub.restricted;
      g.sim.replies = [{ events: toolTurn(id) }, { events: answer() }];
      const run = await start(g, pub.slug, { pageId: id });
      const results = await g.toolResult();
      assert.equal(results[0].status, target === 'visible' ? 'success' : 'error');
      assert.doesNotMatch(JSON.stringify(g.sim.requests), /HIDDEN_PAGE_SENTINEL|L3_PUBLIC_HIDDEN|AUTHORIZED_RULE_SENTINEL/);
      const names = offered(g).map((t) => t.name);

      for (const name of [
        'sotai_update_page',
        'sotai_create_page',
        'sotai_page_history',
        'sotai_page_at_sha',
        'sotai_list_properties',
        'sotai_search',
        'sotai_fetch',
      ])
        assert.ok(!names.includes(name));

      if (target === 'visible') assert.match(JSON.stringify(results), /L3_PUBLIC_VISIBLE/);
      await finish(g, pub.slug, run);
    });
  g.test('U11.base', 'public sotai_query_base cannot disclose properties', async () => {
    const pub = await site(g);
    const base = field(await g.http.json('/api/pages', 'POST', { parent: pub.slug, title: 'Public base', kind: 'base' }, g.admin), 'id');
    g.sim.replies = [{ events: toolTurn(base, { id: base }, 'sotai_query_base') }, { events: answer() }];
    const run = await start(g, pub.slug);
    assert.equal((await g.toolResult())[0].status, 'error');
    await finish(g, pub.slug, run);
  });
  g.test('U07.layer3', 'public policy changes after discovery block subsequent page reads and history', async () => {
    const pub = await site(g);
    g.sim.replies = [{ events: [], hold: true }];
    const run = await start(g, pub.slug);
    await until(() => g.sim.requests.length === 1, 'public discovery');
    await g.http.json(`/api/nodes/${pub.page}/restriction`, 'PUT', undefined, g.admin);
    g.sim.replies = [{ events: answer() }];
    g.sim.release(toolTurn(pub.page));
    assert.equal((await g.toolResult())[0].status, 'error');
    await finish(g, pub.slug, run);
    await g.http.json(`/api/nodes/${pub.slug}/publication`, 'DELETE', undefined, g.admin);
    assert.equal((await g.http.call(`${route(pub.slug)}/conversations/${run.conversationId}?guestToken=${run.guestToken}`)).status, 404);
  });

  for (const budget of ['ip', 'space'])
    g.test(`U12.${budget}`, 'public 429 and Retry-After precede run and provider side effects', async () => {
      await g.stack.restart({
        PUBLIC_ASSISTANT_RUNS_PER_HOUR: budget === 'ip' ? '2' : '100',
        PUBLIC_ASSISTANT_SPACE_RUNS_PER_HOUR: budget === 'space' ? '2' : '100',
      });

      try {
        const pub = await site(g);

        for (let i = 0; i < 2; i++) {
          const run = await start(g, pub.slug);
          await finish(g, pub.slug, run);
        }

        const rows = await g.rows('SELECT id FROM ai_conversations ORDER BY id');
        const requests = g.sim.requests.length;
        const runRows = await g.rows('SELECT id FROM ai_runs ORDER BY id');
        const res = await g.http.call(`${route(pub.slug)}/runs`, 'POST', { message: 'Over the hourly budget' });
        assert.equal(res.status, 429);
        assert.ok(Number(res.headers.get('retry-after')) > 0);
        assert.deepEqual(await g.rows('SELECT id FROM ai_conversations ORDER BY id'), rows);
        assert.equal(g.sim.requests.length, requests);
        assert.deepEqual(await g.rows('SELECT id FROM ai_runs ORDER BY id'), runRows);
      } finally {
        await g.stack.restart();
      }
    });
  g.test('S17.public', 'public report retains visitor and model provenance with scoped analytics', async () => {
    const pub = await site(g);
    g.sim.replies = [{ events: toolTurn('', { question: 'PUBLIC_UNANSWERED', reason: 'no_answer' }, 'report_unanswered_question') }, { events: answer() }];
    const run = await start(g, pub.slug, { pageId: pub.page });
    assert.equal((await g.toolResult())[0].status, 'success');
    await finish(g, pub.slug, run);

    const rows = await g.rows(
      `SELECT q.user_id,q.space,q.page_id,r.runtime,r.model_id,c.runtime AS conversation_runtime,u.is_system FROM ai_unanswered_questions q JOIN ai_runs r ON r.id=q.run_id JOIN ai_conversations c ON c.id=q.conversation_id JOIN users u ON u.id=q.user_id WHERE q.run_id=$1`,
      [run.runId],
    );

    assert.equal(rows.length, 1);
    assert.equal(rows[0].is_system, true);
    assert.equal(rows[0].runtime, 'bedrock');
    assert.equal(rows[0].conversation_runtime, 'bedrock');
    assert.equal(rows[0].model_id, MODEL);
    assert.equal(rows[0].space, pub.slug);
    assert.equal(rows[0].page_id, pub.page);
    assert.equal((await g.http.call(`/api/assistant/chat?conversationId=${run.conversationId}`, 'GET', undefined, g.member)).status, 404);
    assert.equal((await g.http.call(`/api/admin/assistant/conversations/${run.conversationId}`, 'GET', undefined, g.spaceAdmin)).status, 404);
    assert.equal((await g.http.call('/api/admin/assistant/unanswered', 'GET', undefined, g.member)).status, 403);
    const report = await g.http.json('/api/admin/assistant/unanswered', 'GET', undefined, g.admin);
    assert.match(JSON.stringify(report), /PUBLIC_UNANSWERED/);
    assert.doesNotMatch(JSON.stringify(await g.http.json('/api/admin/assistant/unanswered', 'GET', undefined, g.spaceAdmin)), /PUBLIC_UNANSWERED/);
    g.save('S17-public.json', rows);
  });
}
