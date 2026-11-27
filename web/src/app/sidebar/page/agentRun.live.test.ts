// Spike (malleable UI): a real model drives the page tree through its agent surface, on real tasks.
// Off by default. Run: MALLEABLE_LIVE=1 MALLEABLE_REPEAT=3 MALLEABLE_MODEL=gpt-5.4-mini MALLEABLE_OUT=/path/runs.json npx vitest run <this file>
// Every call goes through `admit` and the sidebar's own `update`. Commands are recorded, not run: they are the
// server effects the person's own clicks would ask for, and the server authorizes each one.
import { writeFileSync } from 'node:fs';
import { Schema } from 'effect';
import { describe, expect, it } from 'vitest';
import { toolList } from '../../fk/agentSurface/surface.pure';
import { sidebarPolicy } from './agentPolicy';
import { newRun, step, SYSTEM, TASKS, unwire, wire, type Run } from './agentTasks';
import { type Model } from './model';

const LIVE = process.env.MALLEABLE_LIVE === '1';

const MODELS = (process.env.MALLEABLE_MODEL ?? 'gpt-5.4-mini').split(',');

const MAX_STEPS = 30;

const REPEAT = Number(process.env.MALLEABLE_REPEAT ?? '1');

/** The parts of a chat completion this driver reads, and the parts of the reply message it sends back in the history. */
const ChatReply = Schema.Struct({
  choices: Schema.Array(Schema.Struct({ message: Schema.Struct({
    role: Schema.String,
    content: Schema.NullOr(Schema.String),
    tool_calls: Schema.optional(Schema.Array(Schema.Struct({ id: Schema.String, type: Schema.String, function: Schema.Struct({ name: Schema.String, arguments: Schema.String }) }))),
  }) })),
  usage: Schema.optional(Schema.Struct({ total_tokens: Schema.Number })),
});

const chat = async (model: string, messages: unknown[], tools: unknown[]) => {
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model, messages, tools, tool_choice: 'auto' }),
  });

  if (!response.ok) throw new Error(`OpenAI ${response.status}: ${(await response.text()).slice(0, 300)}`);

  return Schema.decodeUnknownSync(ChatReply)(await response.json());
};

const drive = async (llm: string, task: string, start: Model): Promise<Run> => {
  let model = start;
  const run = newRun(llm, task, start);
  const began = Date.now();

  const tools = [
    { type: 'function', function: { name: 'read_view', description: 'Read the sidebar as the person sees it now.', parameters: { type: 'object', properties: {}, additionalProperties: false } } },
    ...toolList(sidebarPolicy, model).map(tool => ({ type: 'function', function: { name: wire(tool.name), description: tool.description, parameters: tool.inputSchema } })),
  ];

  const messages: unknown[] = [{ role: 'system', content: SYSTEM }, { role: 'user', content: task }];

  for (let turn = 0; turn < MAX_STEPS; turn++) {
    run.turns++;
    const reply = await chat(llm, messages, tools);
    run.tokens += reply.usage?.total_tokens ?? 0;
    const message = reply.choices[0]!.message;
    messages.push(message);

    if (!message.tool_calls?.length) { run.answer = message.content ?? ''; break; }

    for (const toolCall of message.tool_calls) {
      let args: Schema.Json;

      try { args = JSON.parse(toolCall.function.arguments || '{}'); } catch { args = toolCall.function.arguments; }

      const stepped = step(run, model, unwire(toolCall.function.name), args);
      model = stepped.model;
      messages.push({ role: 'tool', tool_call_id: toolCall.id, content: JSON.stringify(stepped.content) });
    }
  }

  run.ms = Date.now() - began;
  run.final = model;

  return run;
};

describe.skipIf(!LIVE)('a real model on the page tree agent surface', () => {
  it('does the tasks', { timeout: 900_000 }, async () => {
    const results = [];

    for (const llm of MODELS) {
      for (const task of TASKS.filter(entry => !process.env.MALLEABLE_TASKS || process.env.MALLEABLE_TASKS.split(',').includes(entry.id))) for (let repeat = 0; repeat < REPEAT; repeat++) {
        const run = await drive(llm, task.prompt, task.start());
        const checks = task.check(run);
        const { final: _final, ...rest } = run;
        results.push({ ...rest, task: task.id, prompt: run.task, repeat, checks, passed: Object.values(checks).every(Boolean), finalLayout: run.final.layout });
        console.log(`${llm} ${task.id}: ${Object.values(checks).every(Boolean) ? 'PASS' : 'FAIL'} ${JSON.stringify(checks)} turns=${run.turns} accepted=${run.accepted} refused=${JSON.stringify(run.refused)} tokens=${run.tokens} ms=${run.ms}`);
      }
    }

    if (process.env.MALLEABLE_OUT) writeFileSync(process.env.MALLEABLE_OUT, `${JSON.stringify(results, null, 2)}\n`);
    expect(results.length).toBeGreaterThan(0);
  });
});
