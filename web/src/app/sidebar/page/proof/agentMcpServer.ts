// Spike (malleable UI): the page tree's agent surface as an MCP stdio server, so subscription harnesses
// (claude -p, codex exec, pi) can drive it. One process is one run: it holds the model, admits each call,
// applies it through the sidebar's own update and the stand-in server, and rewrites the run record after each call.
//
//   node agentMcpServer.mjs                      serve; reads MALLEABLE_CONTROL = { "task": "T1-tidy", "record": "/path/record.json" }
//   node agentMcpServer.mjs grade <record> <answer-file>   print the task's checks for a finished run
//
// Built into one file with esbuild by proof/runRoutes.mjs (the sidebar imports CSS, which Node cannot load).
import { readFileSync, writeFileSync } from 'node:fs';
import { Schema } from 'effect';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { toolList } from '../../../fk/agentSurface/surface.pure';
import { sidebarPolicy } from '../agentPolicy';
import { sidebarTourPolicy } from '../agentRecord';
import { personStepList } from '../../../fk/agentSurface/tour.pure';
import { newRun, step, TASKS, unwire, wire, type Run } from '../agentTasks';
import { type Model } from '../model';

const taskOf = (id: string) => {
  const task = TASKS.find(entry => entry.id === id);

  if (!task) throw new Error(`unknown task ${id}`);

  return task;
};

/** What `MALLEABLE_CONTROL` names: the task to run, and the file the run record goes to. */
const Control = Schema.fromJsonString(Schema.Struct({ task: Schema.String, record: Schema.String }));

const grade = (recordPath: string, answerPath: string): void => {
  // SAFETY: `serve` below writes this record file: the JSON of a `Run` with its task id. Grading reads it back unchanged.
  const record = JSON.parse(readFileSync(recordPath, 'utf8')) as Run & { taskId: string };
  const answer = readFileSync(answerPath, 'utf8');
  const checks = taskOf(record.taskId).check({ ...record, answer });
  process.stdout.write(`${JSON.stringify({ checks, passed: Object.values(checks).every(Boolean) })}\n`);
};

const serve = async (): Promise<void> => {
  const control = Schema.decodeSync(Control)(readFileSync(process.env.MALLEABLE_CONTROL ?? '', 'utf8'));
  const task = taskOf(control.task);
  let model: Model = task.start();
  const run = newRun('', task.id, model);
  let tourProposals = 0;
  const personSteps = personStepList(sidebarTourPolicy()).map(({ tool, description }) => `${tool}: ${description}`).join('; ');
  const personStepDescription = `Steps only the person can do, which a tour may include: ${personSteps}`;
  const save = () => writeFileSync(control.record, `${JSON.stringify({ ...run, taskId: task.id, final: model }, null, 1)}\n`);
  save();
  const server = new Server({ name: 'sotai-sidebar', version: '0.0.1' }, { capabilities: { tools: {} } });
  // SAFETY: toolList emits object schemas from tagged Message fields, including an explicit object schema for empty fields.
  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [
      { name: 'read_view', description: 'Read the sidebar as the person sees it now.', inputSchema: { type: 'object', properties: {}, additionalProperties: false } },
      { name: wire('tour.propose'), description: `Propose a guided tour without dispatching anything and receive its dry-run view (at the end, or before a refused step): propose the steps you know, read the returned view, then propose again with the next steps. ${personStepDescription}`, inputSchema: {
        type: 'object', additionalProperties: false, required: ['question', 'steps'], properties: {
          question: { type: 'string' }, steps: { type: 'array', minItems: 1, maxItems: 12, items: {
            type: 'object', additionalProperties: false, required: ['tool', 'say'], properties: {
              tool: { type: 'string', description: `A tool name of the sidebar surface or a person confirmation step. ${personStepDescription}` },
              args: { type: 'object' }, say: { type: 'string', minLength: 1 },
            },
          } },
        },
      } },
      ...toolList(sidebarPolicy, model).map(tool => ({ name: wire(tool.name), description: tool.description, inputSchema: tool.inputSchema as { type: 'object' } })),
    ],
  }));
  server.setRequestHandler(CallToolRequestSchema, async request => {
    const name = unwire(request.params.name);
    const args = Schema.decodeUnknownSync(Schema.Json)(request.params.arguments ?? {});

    if (name === 'tour.propose') {
      if (tourProposals >= 25) {
        const reason = 'the tour proposal budget of this run is used up; answer the person now';
        run.steps.push({ tool: name, args, outcome: `refused unavailable: ${reason}` });
        run.refused.unavailable = (run.refused.unavailable ?? 0) + 1;
        save();

        return { content: [{ type: 'text', text: JSON.stringify({ ok: false, code: 'unavailable', reason, stage: run.host.stage ? { form: run.host.stage.form, fields: Object.keys(run.host.stage.after), secrets: run.host.stage.secrets } : null }) }] };
      }

      tourProposals++;
    }

    const stepped = step(run, model, name, args);
    model = stepped.model;
    save();
    const proposal = name === 'tour.propose' ? run.proposals.at(-1) : undefined;
    const content = proposal ? { ...stepped.content, view: proposal.result.view } : stepped.content;

    return { content: [{ type: 'text', text: JSON.stringify(content) }] };
  });
  await server.connect(new StdioServerTransport());
};

if (process.argv[2] === 'grade') grade(process.argv[3]!, process.argv[4]!);
else await serve();
