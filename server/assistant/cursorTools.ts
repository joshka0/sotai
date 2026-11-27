/**
 * Cursor adapter of the neutral tool handle (tools.ts): each tool becomes an
 * in-process Cursor SDK custom tool. Only the envelope changes — a success is
 * the result text, a failure is `{ content, isError: true }`.
 */
import type { SDKCustomTool, SDKJsonValue } from '@cursor/sdk';
import type { AssistantRunMode, User } from '../../shared/contracts.js';
import { openAssistantTools, type AssistantToolContext } from './tools.js';

export interface CursorToolsHandle {
  tools: Record<string, SDKCustomTool>;
  close: () => Promise<void>;
}

export async function buildAssistantTools(user: User, runMode: AssistantRunMode, context: AssistantToolContext): Promise<CursorToolsHandle> {
  const handle = await openAssistantTools(user, runMode, context);
  const tools: Record<string, SDKCustomTool> = {};

  for (const definition of handle.definitions) {
    tools[definition.name] = {
      description: definition.description,
      inputSchema: definition.inputSchema as Record<string, SDKJsonValue>,
      async execute(args) {
        const result = await handle.call(definition.name, (args ?? {}) as Record<string, unknown>);

        return result.isError ? { content: [{ type: 'text' as const, text: result.text }], isError: true } : result.text;
      },
    };
  }

  return { tools, close: handle.close };
}
