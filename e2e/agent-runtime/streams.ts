import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { AgentGate, field, object, until, text } from './gate.ts';
import { complete, type Action } from './fake.ts';

const events = (value: unknown[]): Action => ({ kind: 'events', events: value });

export function streamParity(g: AgentGate) {
  g.test('L01', 'fragmented UTF-8 NDJSON text stays ordered and complete', async () => {
    const chunks = ['café ', '🦊', ' ordered ', 'answer.'];
    const { sub } = await g.scripted([{ kind: 'events', events: [...chunks.map((delta) => ({ type: 'text', delta })), complete], fragment: true }]);
    assert.equal(text(sub.events), chunks.join(''));
  });
  g.test('L02', 'reasoning and tool step input/result never become answer text', async () => {
    const { sub } = await g.scripted(
      [
        events([
          { type: 'text', delta: 'Start ' },
          { type: 'step', id: 'reason', kind: 'reasoning', status: 'running', text: 'PRIVATE_REASONING' },
        ]),
        { kind: 'tool', name: 'sotai_read_page', args: { id: g.page } },
        events([{ type: 'step', id: 'reason', kind: 'reasoning', status: 'done', text: 'PRIVATE_REASONING' }, { type: 'text', delta: 'answer.' }, complete]),
      ],
      { runMode: 'agent' },
      g.spaceAdmin,
    );

    assert.equal(text(sub.events), 'Start answer.');
    assert.doesNotMatch(text(sub.events), /PRIVATE_REASONING|VISIBLE_PAGE_SENTINEL|sotai_read_page/);
    assert.ok(
      sub.events.some((e) => e.type === 'step'),
      'Agent receives structured steps',
    );
  });
  g.test('L07', 'MCP error remains an error in the step result', async () => {
    const { result, sub } = await g.tool('sotai_read_page', { id: randomUUID() });
    assert.equal(result.isError, true);
    assert.ok(
      sub.events.some((e) => e.type === 'step' && object(e.step).status === 'error'),
      'tool error step reaches user',
    );
  });
  g.test('L08', 'grant tool results retain the 120000-character truncation contract', async () => {
    const { result } = await g.tool('sotai_read_page', { id: g.large });
    const content = z.array(z.object({ type: z.string(), text: z.string().optional() })).parse(result.content);
    const body = content.find((c) => c.type === 'text')?.text ?? '';
    assert.equal(result.isError, false);
    assert.ok(body.length <= 120000 + '\n…[truncated]'.length);
    assert.match(body, /…\[truncated\]$/);
    assert.doesNotMatch(body, /LONG_END/);
  });
  g.test('L09', 'lost service stream preserves partial text and ends as error', async () => {
    g.agent.plan([events([{ type: 'text', delta: 'PARTIAL_ANSWER' }]), { kind: 'barrier', name: 'disconnect' }, { kind: 'disconnect' }]);
    const run = await g.start();
    const live = g.subscribe(run);
    await until(() => text(live.events) === 'PARTIAL_ANSWER', 'partial text reaches subscriber before loss');
    g.agent.release('disconnect');
    const sub = await g.finish(run, 'error');
    assert.equal(text(sub.events), 'PARTIAL_ANSWER');
  });
  g.test('L10', 'service error after HTTP 200 is terminal and safe', async () => {
    const { sub } = await g.scripted(
      [
        events([
          { type: 'error', code: 'model', message: 'PRIVATE_PROVIDER_PAYLOAD' },
          { type: 'text', delta: 'LATE_FORBIDDEN' },
        ]),
      ],
      {},
      g.member,
      'error',
    );

    assert.doesNotMatch(JSON.stringify(sub.events), /PRIVATE_PROVIDER_PAYLOAD|LATE_FORBIDDEN/);
  });
  g.test('L11', 'EOF without terminal or with unfinished tool step is never success', async () => {
    for (const value of [
      [{ type: 'text', delta: 'Incomplete' }],
      [{ type: 'step', id: 'pending', kind: 'tool', name: 'sotai_read_page', status: 'running' }, complete],
    ])
      await g.scripted([events(value)], {}, g.member, 'error');
  });
  g.test('L13', 'empty or whitespace-only completion is refused', async () => {
    for (const delta of ['', '  \n\t']) await g.scripted([events([{ type: 'text', delta }, complete])], {}, g.member, 'error');
  });
  g.test('L14', 'service failure after a committed write keeps exactly one revision and does not retry', async () => {
    const page = await g.createPage(g.admin, g.space, 'Committed Agent edit', 'BEFORE_COMMIT');

    const { cap } = await g.scripted(
      [{ kind: 'tool', name: 'sotai_update_page', args: { id: page, markdown: 'COMMITTED_ONCE' } }, events([{ type: 'error', code: 'model' }])],
      { runMode: 'agent' },
      g.spaceAdmin,
      'error',
    );

    assert.notEqual(object(cap.calls[0].result).isError, true);
    assert.equal(g.requestCount(), 1);
    assert.match(field(await g.http.json(`/api/pages/${page}`, 'GET', undefined, g.admin), 'markdown'), /COMMITTED_ONCE/);
    const revisions = await g.http.call(`/api/pages/${page}/history`, 'GET', undefined, g.admin);
    assert.equal(revisions.status, 200);
    g.save('L14-history.json', revisions.body);
  });
  g.test('R11.body', 'Sotai sends authorized messages, mode, deadlines and model/token budgets', async () => {
    const { cap, run } = await g.active();

    const body = z
      .object({
        messages: z.array(z.object({ role: z.enum(['system', 'user', 'assistant']), content: z.string() }).strict()).min(2),
        mode: z.literal('ask'),
        deadlineMs: z.number().positive().max(300000),
        idleTimeoutMs: z.number().positive().max(600000),
        maxModelRequests: z.literal(24),
        maxOutputTokensPerRequest: z.literal(4096),
        maxTotalTokens: z.literal(262144),
      })
      .strict()
      .parse(cap.body);

    assert.equal(cap.route, '/api/sotai/runs');
    assert.equal(cap.method, 'POST');
    assert.match(cap.contentType, /^application\/json/);
    assert.ok(body.messages.some((m) => m.role === 'user' && m.content.includes('Read the current specimen.')));
    assert.ok(body.messages.some((m) => m.role === 'system' && m.content.length > 100));
    g.agent.release();
    await g.finish(run);
  });
  g.test('R11.tools', 'the 65th grant MCP tool call is refused and the run ends as error', async () => {
    g.agent.hold();
    const run = await g.start();
    const cap = await g.capture();

    for (let n = 0; n < 64; n++) assert.equal((await g.mcp(cap.grant, 'sotai_read_page', { id: g.page })).isError, false, `permitted call ${n + 1}`);
    let refused = false;

    try {
      refused = (await g.mcp(cap.grant, 'sotai_read_page', { id: g.page })).isError === true;
    } catch {
      refused = true;
    }

    assert.ok(refused, '65th tool call refused');
    await g.finish(run, 'error');
    await g.refused(cap.grant);
  });
}
