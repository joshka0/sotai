import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { buildSotaiMcpServer, type McpActor } from "../mcp.js";


export async function connectedClient(actor: McpActor): Promise<{ client: Client; close: () => Promise<void> }> {
  const server = buildSotaiMcpServer(actor);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test-client', version: '1.0.0' });
  await Promise.all([client.connect(clientTransport), server.connect(serverTransport)]);

  return { client, close: async () => client.close() };
}


/** Every tool result in this file is `{ content: [{ type: 'text', text }] }` (textResult/errorResult in mcp.ts) — parse it back to JSON (or return the raw string for markdown-format results). */
export function resultJson(result: Awaited<ReturnType<Client['callTool']>>): unknown {
  const text = (result.content as Array<{ type: string; text?: string }>)[0]?.text ?? '';

  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export function resultText(result: Awaited<ReturnType<Client['callTool']>>): string {
  return (result.content as Array<{ type: string; text?: string }>)[0]?.text ?? '';
}

