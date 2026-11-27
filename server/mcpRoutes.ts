/**
 * The /mcp mount: stateless Streamable HTTP, authenticated with a personal access token
 * (`sotai_pat_…`), an OAuth 2.1 access token (`sotai_oat_…`, issued by Better Auth's MCP
 * plugin, server/auth/betterAuth.ts), an Entra delegated token, or the run grant of an active
 * assistant run (server/assistant/grantedRuns.ts). Cookie sessions are never accepted here (Identity's
 * `mcp` surface). OAuth access tokens are audience-bound to this very URL (RFC 8707) and exist
 * only for this endpoint: the REST surface of Identity does not accept them.
 *
 * A request without valid credentials gets 401 plus `WWW-Authenticate: Bearer resource_metadata=…`
 * (RFC 9728), which is what makes an MCP client start the OAuth flow by itself.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { ApiTokenScope, User } from '../shared/contracts.js';
import { authConfig } from './auth/config.js';
import { resolveIdentity, runGrantBearer, type Identity } from './auth/identity.js';
import { httpWritePrecondition } from './auth/expectedPrincipal.js';
import { runGrantJwks } from './auth/runGrant.js';
import { buildGrantedRunMcpServer, resolveGrantedRun } from './assistant/grantedRuns.js';
import { isDemoMode } from './demo.js';
import {
  DEMO_MCP_MAX_BODY_BYTES,
  checkDemoMcpAnonymousRate,
  checkDemoMcpRate,
  checkDemoMcpWrites,
  inspectMcpBody,
  type DemoLimitResult,
} from './demoLimits.js';
import { MCP_WRITE_TOOL_NAMES, buildSotaiMcpServer } from './mcp.js';
import { runAsSaver } from './tasks/saveActor.js';
import { transferCaller } from './assetTransfer/session.js';

export interface McpAuth {
  user: User;
  scopes: ApiTokenScope[];
  /** PAT id, or `oauth:<connection id>`. */
  tokenId: string;
  kind: Identity['kind'];
}

/** Who calls /mcp, and the MCP server that request gets. */
interface McpCaller {
  userId: string;
  buildServer: (request: FastifyRequest) => Pick<ReturnType<typeof buildSotaiMcpServer>, 'connect' | 'close'>;
}

function tokenCaller(auth: McpAuth): McpCaller {
  return {
    userId: auth.user.id,
    buildServer: (request) => {
      const credential = transferCaller(request.headers, auth.kind, auth.tokenId);

      return buildSotaiMcpServer({ user: auth.user, scopes: auth.scopes, tokenId: auth.tokenId, credential }, { origin: `${request.protocol}://${request.hostname}` });
    },
  };
}

/** A valid token or the grant of an active run; null for anything else (no hint which part was wrong). */
async function resolveMcpCaller(request: FastifyRequest): Promise<McpCaller | null> {
  const grant = runGrantBearer(request.headers);

  if (grant) {
    const run = await resolveGrantedRun(grant);

    return run && { userId: run.userId, buildServer: () => buildGrantedRunMcpServer(run) };
  }

  const identity = await resolveIdentity(request.headers, 'mcp', httpWritePrecondition(request));

  if (!identity) return null;

  return tokenCaller({ user: identity.user, scopes: identity.scopes ?? [], tokenId: identity.credentialId, kind: identity.kind });
}

/** What a 401 from /mcp points clients at (RFC 9728 §3.1: the path-inserted well-known URL of the resource). */
function protectedResourceMetadataUrl(): string {
  return `${authConfig().publicOrigin}/.well-known/oauth-protected-resource/mcp`;
}

function sendUnauthorized(request: FastifyRequest, reply: FastifyReply, message: string): void {
  const presented = Boolean(request.headers.authorization);
  const challenge = `Bearer resource_metadata="${protectedResourceMetadataUrl()}"${presented ? ', error="invalid_token"' : ''}`;
  reply.header('WWW-Authenticate', challenge).status(401).send({ jsonrpc: '2.0', error: { code: -32001, message }, id: null });
}

/** A JSON-RPC error a client can show: HTTP 429 (+ Retry-After) for a limit, 413 for a size cap. */
function sendLimited(reply: FastifyReply, status: 429 | 413, message: string, id: string | number | null, retryAfterSeconds?: number): void {
  if (retryAfterSeconds !== undefined) reply.header('Retry-After', String(retryAfterSeconds));
  reply.status(status).send({ jsonrpc: '2.0', error: { code: status === 429 ? -32029 : -32030, message }, id });
}

function rateMessage(what: string, r: DemoLimitResult): string {
  return `Rate limit reached in the public demo (${what}). Retry in ${r.retryAfterSeconds} s.`;
}

export function registerMcpRoutes(app: FastifyInstance): void {
  // The public key of the run grants; the agent service verifies a grant against it.
  app.get('/.well-known/jwks.json', async () => runGrantJwks());

  // Public demo: refuse an oversized body from its Content-Length before it is read (the route's own bodyLimit covers chunked uploads).
  const refuseOversizedInDemo = async (request: FastifyRequest, reply: FastifyReply) => {
    if (!isDemoMode()) return;
    const length = Number(request.headers['content-length']);

    if (Number.isFinite(length) && length > DEMO_MCP_MAX_BODY_BYTES) {
      sendLimited(reply, 413, 'Request too large for the public demo (limit 1 MB).', null);

      return reply;
    }
  };

  app.post('/mcp', { bodyLimit: DEMO_MCP_MAX_BODY_BYTES, onRequest: refuseOversizedInDemo }, async (request, reply) => {
    const caller = await resolveMcpCaller(request);

    if (!caller) {
      const anon = checkDemoMcpAnonymousRate(request.ip);

      if (anon.limited) return sendLimited(reply, 429, rateMessage('too many requests', anon), null, anon.retryAfterSeconds);
      sendUnauthorized(request, reply, 'authentication required: Authorization: Bearer <sotai_pat_… or OAuth access token>');

      return;
    }

    if (isDemoMode()) {
      const body = inspectMcpBody(request.body, MCP_WRITE_TOOL_NAMES);
      const rate = checkDemoMcpRate(caller.userId, request.ip);

      if (rate.limited) return sendLimited(reply, 429, rateMessage('requests per minute', rate), body.id, rate.retryAfterSeconds);

      if (body.oversizedWrite) return sendLimited(reply, 413, 'A write in the public demo may carry at most 200 KB of content.', body.id);
      const writes = checkDemoMcpWrites(request.ip, body.writeCalls);

      if (writes.limited) return sendLimited(reply, 429, rateMessage('writes per hour', writes), body.id, writes.retryAfterSeconds);
    }

    reply.hijack();
    const server = caller.buildServer(request);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });

    try {
      // Tool writes run in the token owner's name: a page save they make does not notify that owner (server/tasks/saveActor.ts).
      await runAsSaver(caller.userId, async () => {
        await server.connect(transport);
        await transport.handleRequest(request.raw, reply.raw, request.body);
      });
      reply.raw.on('close', () => {
        void transport.close();
        void server.close();
      });
    } catch (err) {
      app.log.error(err);

      if (!reply.raw.headersSent) {
        reply.raw.writeHead(500, { 'content-type': 'application/json' });
        reply.raw.end(JSON.stringify({ jsonrpc: '2.0', error: { code: -32603, message: 'internal server error' }, id: null }));
      }
    }
  });

  // Stateless mode has no session to stream (GET) or terminate (DELETE) — same
  // 405 the SDK's own stateless example returns for both.
  for (const method of ['get', 'delete'] as const) {
    app[method]('/mcp', async (request, reply) => {
      const caller = await resolveMcpCaller(request);

      if (!caller) {
        const anon = checkDemoMcpAnonymousRate(request.ip);

        if (anon.limited) return sendLimited(reply, 429, rateMessage('too many requests', anon), null, anon.retryAfterSeconds);
        sendUnauthorized(request, reply, 'authentication required');

        return;
      }

      const rate = checkDemoMcpRate(caller.userId, request.ip);

      if (rate.limited) return sendLimited(reply, 429, rateMessage('requests per minute', rate), null, rate.retryAfterSeconds);
      reply.status(405).send({ jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed.' }, id: null });
    });
  }
}
