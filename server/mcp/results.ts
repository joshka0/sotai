import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";


export function errorResult(message: string): CallToolResult {
  return { content: [{ type: 'text', text: message }], isError: true };
}


/**
 * A successful tool answer: the JSON text `textResult` always produced (kept as is for clients that only read
 * `content`) plus the same data as `structuredContent`, which the tool's `outputSchema` validates. `structured`
 * differs from `value` only where the schema needs an object root and the text form is a bare array. The
 * JSON round trip makes the structured form exactly what a client would parse out of the text.
 */
export function structuredResult(value: unknown, structured: Record<string, unknown> = value as Record<string, unknown>): CallToolResult {
  return { content: [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) }], structuredContent: JSON.parse(JSON.stringify(structured)) as Record<string, unknown> };
}


/** For the `sotai_search`/`sotai_fetch` pair: the object as `structuredContent` plus the same value as a JSON string in `content`, which ChatGPT requires. */
export function jsonResult(value: Record<string, unknown>): CallToolResult {
  return { content: [{ type: 'text', text: JSON.stringify(value) }], structuredContent: value };
}

