import fs from 'node:fs';

// Provider boundary only. Product context, tools and MCP are unchanged.
export class JsonlLocalAgentStore { constructor() {} }

export const Cursor = { configure() {} };

function agent(options) {
  return {
    async reload() {}, async close() {},
    async send(_prompt, input) {
      const tools = input.local.customTools;
      const definitions = Object.entries(tools).map(([name, tool]) => ({ name, inputSchema: tool.inputSchema }));

      if (!definitions.length) throw new Error('Cursor fixture received no custom tools');
      fs.appendFileSync(process.env.BEDROCK_GATE_CURSOR_RECEIPT, JSON.stringify({ definitions }) + '\n');
      input.onDelta?.({ update: { type: 'text-delta', text: 'Cursor boundary fixture answer.' } });

      return { supports: () => false, async wait() { return { status: 'finished', result: 'Cursor boundary fixture answer.' }; }, async cancel() {} };
    },
  };
}

export const Agent = { async resume(_id, options) { return agent(options); }, async create(options) { return agent(options); } };
