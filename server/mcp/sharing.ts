import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { shareNodeBodySchema, shareNodeResultSchema } from '../../shared/sharing.js';
import { shareNode } from '../authorization/sharing.js';
import { actorFor } from '../authorization/identity.js';
import { HttpError } from '../errors.js';
import { errorResult, structuredResult } from './results.js';
import { WRITE_OVERWRITES, type McpActor } from './metadata.js';

export function registerSharing(server: McpServer, actor: McpActor): void {
  if (!actor.scopes.includes('write') || actor.assistant || actor.publicSpace !== undefined) return;
  server.registerTool('sotai_share_node', {
    title: 'Share a folder or page',
    description: 'Grant or revoke a role for people identified by exact email or username. Requires your token to have Share and its owner to manage the target. Results follow input order. Unknown people return no such user.',
    inputSchema: shareNodeBodySchema.shape,
    outputSchema: shareNodeResultSchema,
    annotations: WRITE_OVERWRITES,
  }, async input => {
    try { return structuredResult(await shareNode(actor.user, await actorFor(actor.user), shareNodeBodySchema.parse(input))); }
    catch (error) {
      if (error instanceof HttpError) return errorResult(error.message);
      throw error;
    }
  });
}
