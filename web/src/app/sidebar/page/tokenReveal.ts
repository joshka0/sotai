import { buildMcpJson, buildMcpSnippet } from '../../tokens/mcpSnippet';
import { type McpTab } from './accountSchemas';

/**
 * The API token that was just created. DevTools records every Model, Message and Command argument, so the token
 * never enters one of them: this module holds it from the answer of the server until the reveal is dismissed or the
 * dialog closes, and the Model keeps only `reveal: true`. The view and the copy command read it from here.
 */
let held: string | null = null;

export const holdToken = (token: string): void => { held = token; };

export const clearToken = (): void => { held = null; };

export const heldToken = (): string | null => held;

/** The connection snippet of a tab. It holds the token while the reveal is open and a placeholder after that. */
export const mcpText = (tab: McpTab, revealed: boolean): string => {
  const token = revealed ? held : null;

  return tab === 'claude-code' ? buildMcpSnippet(window.location.origin, token) : buildMcpJson(window.location.origin, token);
};
