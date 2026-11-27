import assert from 'node:assert/strict';
import { z } from 'zod';
import { Gate, text } from './gate.ts';
import { object, MODEL } from './simulator.ts';
import { eventSchema, field } from './http.ts';
import { answer, begin, blockEnd, delta, event, stop, tool, toolTurn, usage, type Event } from './eventstream.ts';

export function streams(g: Gate) {
  g.test('L01', 'fragmented Unicode text reaches ordered deltas and persisted answer', async () => {
    g.sim.replies = [{ events: [begin(), delta('café '), delta('🦊'), delta(' complete.'), blockEnd(), stop(), usage()], fragment: true }];
    const run = await g.start(); const sub = await g.finish(run); assert.equal(text(sub.events), 'café 🦊 complete.');
    const rows = await g.rows('SELECT content FROM ai_messages WHERE conversation_id=$1 AND role=\'assistant\'', [run.conversationId]); assert.deepEqual(rows.map(r => r.content), ['café 🦊 complete.']);
  });
  // L02 (ADR 0027): reasoning and tool JSON never enter the answer text. A signed-in Agent run may show them as steps.
  const L02_EVENTS = (page: string) => [begin(), delta('visible ', 0), event('contentBlockDelta', { contentBlockIndex: 1, delta: { reasoningContent: { text: 'HIDDEN_REASONING_SENTINEL' } } }), event('contentBlockDelta', { contentBlockIndex: 1, delta: { reasoningContent: { signature: 'gate-signature' } } }), blockEnd(1), ...tool(page, { id: page }, 'sotai_read_page', 'interleaved-tool', 2), delta('narration', 0), blockEnd(0), stop('tool_use'), usage()];
  const stepsOf = (events: { type: string; step?: unknown }[]) => events.filter(e => e.type === 'step').map(e => object(e.step));
  g.test('L02', 'Ask mode: indexed reasoning, tool JSON and answer text stay separate, and reasoning reaches no event and no row', async () => {
    g.sim.replies = [{ events: L02_EVENTS(g.page) }, { events: answer('Final visible answer.') }];
    const run = await g.start(); const result = await g.toolResult(); assert.equal(result[0].toolUseId, 'interleaved-tool');
    const sub = await g.finish(run); assert.doesNotMatch(JSON.stringify(sub.events), /HIDDEN_REASONING_SENTINEL|"toolUse"/);
    const steps = stepsOf(sub.events); assert.ok(steps.some(s => s.kind === 'tool'), 'tool steps remain for a signed-in Ask run'); assert.ok(steps.every(s => s.kind !== 'reasoning'), 'Ask mode has no reasoning step');
    assert.doesNotMatch(JSON.stringify(await g.rows('SELECT content, steps FROM ai_messages WHERE conversation_id=$1', [run.conversationId])), /HIDDEN_REASONING_SENTINEL/);

    for (const request of g.sim.requests) { assert.equal(request.body.additionalModelRequestFields, undefined, 'Ask mode asks for no thinking'); assert.doesNotMatch(JSON.stringify(request.body), /"thinking"/); }
  });
  g.test('L02.agent', 'Agent mode: reasoning may enter step events and ai_messages.steps, never the answer text', async () => {
    g.sim.replies = [{ events: L02_EVENTS(g.page) }, { events: answer('Final visible answer.') }];
    const run = await g.start({ runMode: 'agent' }, g.spaceAdmin); const result = await g.toolResult(); assert.equal(result[0].toolUseId, 'interleaved-tool');
    const sub = await g.finish(run);
    assert.deepEqual(object(g.sim.requests[0].body.additionalModelRequestFields), { thinking: { type: 'adaptive', display: 'summarized' } });
    // ADR 0027: the complete event carries the saved message with its steps. Reasoning may sit in those steps only.
    const complete = sub.events.find(e => e.type === 'complete'); assert.ok(complete, 'the run ends with a complete event');
    const message = object(complete.message); assert.match(JSON.stringify(message.steps), /HIDDEN_REASONING_SENTINEL/, 'complete.message.steps holds the reasoning step');
    const { steps: _savedSteps, ...answerOnly } = message;
    const withoutSteps = sub.events.filter(e => e.type !== 'step').map(e => e.type === 'complete' ? { ...e, message: answerOnly } : e);
    assert.doesNotMatch(JSON.stringify(withoutSteps), /HIDDEN_REASONING_SENTINEL|"toolUse"/);
    assert.doesNotMatch(String(message.content), /HIDDEN_REASONING_SENTINEL/);
    assert.doesNotMatch(text(sub.events), /HIDDEN_REASONING_SENTINEL/);
    const steps = stepsOf(sub.events); const thought = steps.find(s => s.kind === 'reasoning'); assert.ok(thought, 'Agent mode shows a reasoning step'); assert.match(String(thought.text), /HIDDEN_REASONING_SENTINEL/);
    assert.ok(steps.findIndex(s => s.kind === 'reasoning') < steps.findIndex(s => s.kind === 'tool'), 'reasoning comes before the tool steps of its response');
    const rows = await g.rows("SELECT content, steps FROM ai_messages WHERE conversation_id=$1 AND role='assistant'", [run.conversationId]);
    assert.doesNotMatch(JSON.stringify(rows.map(r => r.content)), /HIDDEN_REASONING_SENTINEL/);
    assert.match(JSON.stringify(rows.map(r => r.steps)), /HIDDEN_REASONING_SENTINEL/);
  });
  g.test('L02.public', 'public Ask run: reasoning and tool results reach no event, no replay and no row; tool steps carry no output', async () => {
    const slug = field(await g.http.json('/api/spaces', 'POST', { name: `L02 public ${Date.now()}` }, g.admin), 'slug');
    await g.http.json(`/api/nodes/${slug}/publication`, 'PUT', undefined, g.admin);
    await g.http.json(`/api/spaces/${slug}/public-settings`, 'PUT', { subdomain: null, domain: null, allowDownload: false, allowAssistant: true }, g.admin);

    try {
      const page = await g.createPage(g.admin, slug, 'Published guide', 'L02_PUBLIC_RESULT_SENTINEL');
      g.sim.replies = [{ events: L02_EVENTS(page) }, { events: answer('Final visible answer.') }];
      const started = await g.http.call(`/api/public/spaces/${slug}/assistant/runs`, 'POST', { message: 'Neutral public question.' }); assert.equal(started.status, 202);
      const runId = field(started.body, 'runId'); const guestToken = field(started.body, 'guestToken'); const conversationId = field(started.body, 'conversationId');
      const route = `/api/public/spaces/${slug}/assistant/runs/${runId}/events?guestToken=${guestToken}`;
      const live = await g.http.call(route); assert.equal(live.status, 200); const replay = await g.http.call(`${route}&since=1`); assert.equal(replay.status, 200);

      for (const body of [live.text, replay.text]) assert.doesNotMatch(body, /HIDDEN_REASONING_SENTINEL|L02_PUBLIC_RESULT_SENTINEL|"toolUse"/);
      const steps = stepsOf(live.text.trim().split('\n').filter(Boolean).map(line => eventSchema.parse(JSON.parse(line))));
      assert.ok(steps.some(s => s.kind === 'tool'), 'a public visitor gets tool steps'); assert.ok(steps.every(s => s.kind === 'tool' && !('output' in s)), 'no reasoning step and no tool output for a public visitor');
      const conversation = await g.http.call(`/api/public/spaces/${slug}/assistant/conversations/${conversationId}?guestToken=${guestToken}`); assert.equal(conversation.status, 200); assert.doesNotMatch(conversation.text, /HIDDEN_REASONING_SENTINEL|L02_PUBLIC_RESULT_SENTINEL/);
      assert.doesNotMatch(JSON.stringify(await g.rows('SELECT content, steps FROM ai_messages WHERE conversation_id=$1', [conversationId])), /HIDDEN_REASONING_SENTINEL|L02_PUBLIC_RESULT_SENTINEL/);

      for (const request of g.sim.requests) assert.equal(request.body.additionalModelRequestFields, undefined, 'a public run is Ask: no thinking');
    } finally { await g.http.json(`/api/nodes/${slug}/publication`, 'DELETE', undefined, g.admin); }
  });
  g.test('L03.split', 'split JSON executes real sotai_read_page and preserves tool-use ID', async () => {
    g.sim.replies = [{ events: toolTurn(g.page) }, { events: answer() }]; const run = await g.start();
    const result = await g.toolResult(); assert.equal(result[0].toolUseId, 'gate-tool-1'); assert.equal(result[0].status, 'success'); assert.match(JSON.stringify(result), /VISIBLE_PAGE_SENTINEL/);
    await g.finish(run); assert.equal(g.sim.requests.length, 2);
  });

  for (const [name, input, reason] of [
    ['malformed', '{"id":', 'protocol'], ['array', '[]', 'protocol'], ['scalar', '"text"', 'protocol'], ['oversized', JSON.stringify({ id: 'x'.repeat(262_145) }), 'limit'],
  ]) g.test(`L03.${name}`, 'invalid or excessive tool input never dispatches', async () => {
    g.sim.replies = [{ events: toolTurn(g.page, input) }]; await g.finish(await g.start(), 'error', reason); assert.equal(g.sim.requests.length, 1);
  });

  const malformed: [string, Event[]][] = [
    ['missing-id', [begin(), event('contentBlockStart', { contentBlockIndex: 0, start: { toolUse: { name: 'sotai_read_page' } } }), blockEnd(), stop('tool_use')]],
    ['missing-name', [begin(), event('contentBlockStart', { contentBlockIndex: 0, start: { toolUse: { toolUseId: 'ambiguous' } } }), blockEnd(), stop('tool_use')]],
    ['missing-index', [begin(), event('contentBlockDelta', { delta: { text: 'ambiguous' } }), stop()]],
    ['missing-block-stop', [begin(), ...tool('page', '{}').slice(0, -1), stop('tool_use')]],
    ['unknown-event', [begin(), event('futureUnknownEvent', { data: 'unexpected' }), stop()]],
  ];

  for (const [name, events] of malformed) g.test(`L04.${name}`, 'ambiguous stream cannot imply success or execute tools', async () => {
    g.sim.replies = [{ events }]; await g.finish(await g.start(), 'error', 'protocol'); assert.equal(g.sim.requests.length, 1);
  });
  g.test('L05', 'duplicate tool-use IDs fail before a next model round', async () => {
    g.sim.replies = [{ events: [begin(), ...tool(g.page, { id: g.page }, 'sotai_read_page', 'duplicate', 0), ...tool(g.page, { id: g.page }, 'sotai_read_page', 'duplicate', 1), stop('tool_use'), usage()] }];
    await g.finish(await g.start(), 'error', 'protocol'); assert.equal(g.sim.requests.length, 1);
  });
  g.test('L06', 'multiple sotai_read_page results retain request order and IDs', async () => {
    g.sim.replies = [{ events: [begin(), ...tool(g.page, { id: g.page }, 'sotai_read_page', 'first', 0), ...tool(g.restricted, { id: g.restricted }, 'sotai_read_page', 'second', 1), stop('tool_use'), usage()] }, { events: answer() }];
    const run = await g.start(); const results = await g.toolResult(); assert.deepEqual(results.map(r => r.toolUseId), ['first', 'second']); assert.deepEqual(results.map(r => r.status), ['success', 'error']); await g.finish(run);
  });
  g.test('L07', 'MCP not-found error is returned with error status', async () => {
    g.sim.replies = [{ events: toolTurn('missing-page') }, { events: answer() }]; const run = await g.start();
    const result = await g.toolResult(); assert.equal(result[0].status, 'error'); assert.match(JSON.stringify(result), /not found/i); await g.finish(run);
  });
  g.test('L08', 'sotai_read_page result keeps the 120000-character cap and truncation marker', async () => {
    g.sim.replies = [{ events: toolTurn(g.large) }, { events: answer() }]; const run = await g.start(); const result = await g.toolResult();
    const content = z.array(z.object({ text: z.string() })).parse(result[0].content); assert.equal(content.length, 1);
    assert.ok(content[0].text.length <= 120_000 + '\n…[truncated]'.length); assert.match(content[0].text, /…\[truncated\]$/); assert.doesNotMatch(content[0].text, /_LONG_END/); await g.finish(run);
  });

  for (const pendingTool of [false, true]) g.test(`L09.${pendingTool ? 'tool' : 'text'}`, 'premature EOF keeps partial text and never completes pending tools', async () => {
    g.sim.replies = [{ events: [begin(), delta('PARTIAL_STREAM_TEXT'), blockEnd(), ...(pendingTool ? tool(g.page, { id: g.page }, 'sotai_read_page', 'pending', 1) : [])] }];
    const run = await g.start(); await g.finish(run, 'error');
    const rows = await g.rows('SELECT text FROM ai_runs WHERE id=$1', [run.runId]); assert.match(z.string().parse(rows[0].text), /PARTIAL_STREAM_TEXT/); assert.equal(g.sim.requests.length, 1);
    assert.equal((await g.rows("SELECT id FROM ai_messages WHERE conversation_id=$1 AND role='assistant'", [run.conversationId])).length, 0);
  });
  g.test('L10', 'HTTP 200 exception event is an error with no raw payload', async () => {
    g.sim.replies = [{ events: [begin(), { type: 'modelStreamErrorException', body: { message: 'PRIVATE_ERROR_SENTINEL' }, exception: true }] }];
    const sub = await g.finish(await g.start(), 'error'); assert.doesNotMatch(JSON.stringify(sub.events), /PRIVATE_ERROR_SENTINEL/); assert.equal(g.sim.requests.length, 1);
  });

  for (const [name, events] of [
    ['no-stop', [begin(), delta('partial'), blockEnd()]], ['unknown-stop', [begin(), delta('answer'), blockEnd(), stop('future_reason')]], ['unresolved-tools', [begin(), ...tool('page', '{}'), stop('end_turn')]],
  ] satisfies [string, Event[]][]) g.test(`L11.${name}`, 'invalid message termination fails safely', async () => {
    g.sim.replies = [{ events }]; await g.finish(await g.start(), 'error', 'protocol'); assert.equal(g.sim.requests.length, 1);
  });

  for (const reason of ['max_tokens', 'content_filtered', 'guardrail_intervened', 'model_context_window_exceeded', 'refusal']) g.test(`L12.${reason}`, 'non-final stop is an explicit failure', async () => {
    g.sim.replies = [{ events: [begin(), delta('truncated answer'), blockEnd(), stop(reason), usage()] }]; await g.finish(await g.start(), 'error'); assert.equal(g.sim.requests.length, 1);
  });

  for (const narration of [false, true]) g.test(`L13.${narration ? 'narration' : 'empty'}`, 'empty final answer cannot complete a turn', async () => {
    g.sim.replies = narration ? [{ events: [begin(), delta('I will read it.'), blockEnd(), ...tool(g.page, { id: g.page }, 'sotai_read_page', 'narration', 1), stop('tool_use'), usage()] }, { events: answer('  \n\t') }] : [{ events: answer('  \n\t') }];
    await g.finish(await g.start(), 'error', 'protocol');
  });
  g.test('L16', 'request has no remote MCP, server-side tools, binary inputs or auxiliary provider', async () => {
    await g.finish(await g.start()); const req = g.sim.requests[0]; assert.equal(req.model, MODEL);
    const config = object(req.body.toolConfig); const tools = z.array(z.object({ toolSpec: z.object({ name: z.string(), inputSchema: z.object({ json: z.unknown() }) }) })).parse(config.tools);
    assert.ok(tools.some(t => t.toolSpec.name === 'sotai_read_page'), 'sotai_read_page remains offered'); assert.ok(tools.every(t => !['sotai_search', 'sotai_fetch', 'shell', 'read_file', 'web', 'subagent'].includes(t.toolSpec.name)), 'no ambient or duplicate alias tools'); assert.doesNotMatch(JSON.stringify(req.body), /"(?:serverTools|mcpServers|image|video|document|s3Location|codeInterpreter)"\s*:/); assert.deepEqual(g.egress(), []);
  });
}
