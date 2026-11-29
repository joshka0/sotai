/**
 * Security review F-05 — the assistant must not load another space's `.agent`
 * rules (or anything else keyed by a client-supplied `space`) for a user who
 * cannot read that space.
 *
 * The hole: POST /api/assistant/runs (and the compatibility POST
 * /chat/stream) took `space` from the request body and handed it to startRun;
 * preparing the conversation workspace then called buildAgentContext(space)
 * with no user and no membership check, so any signed-in user who knew a
 * private space's slug got that space's `.agent` pages written into their own
 * conversation workspace and sent to the model provider.
 *
 * Everything below runs against real PostgreSQL, the real routes, the real
 * RunManager and the real workspace code. Only the Cursor SDK (`@cursor/sdk`)
 * is mocked, so "the provider was never called" is a plain assertion on the
 * mock, and no API key or network is ever involved.
 */
import * as fs from "node:fs/promises";
import * as os from "node:os";
import * as path from "node:path";
import Fastify, { type FastifyInstance } from "fastify";
import * as fastifyCookieModule from "@fastify/cookie";
import { vi } from "vitest";
import { requireIdentity } from "../../auth/identity.js";


// --- Mocks (hoisted above the imports below) ---------------------------------

const sdkMock = vi.hoisted(() => {
  const prompts: string[] = [];

  const run = {
    supports: () => false,
    wait: async () => ({ status: 'finished', result: 'Stub reply' }),
    cancel: async () => {},
  };

  const agent = {
    reload: async () => {},
    send: vi.fn(async (prompt: string) => {
      prompts.push(prompt);

      return run;
    }),
    close: async () => {},
  };

  return {
    prompts,
    send: agent.send,
    resume: vi.fn(async () => agent),
    create: vi.fn(async () => agent),
    configure: vi.fn(),
  };
});


vi.mock('@cursor/sdk', () => ({
  Cursor: { configure: sdkMock.configure },
  JsonlLocalAgentStore: class {},
  Agent: { resume: sdkMock.resume, create: sdkMock.create },
}));


// Writes ~/.cursor/cli-config.json — must never run from a test.
vi.mock('../cursorCliConfig.js', () => ({ ensureAssistantCursorPermissions: vi.fn() }));


// The real buildAgentContext, wrapped so a test can see whether it was reached.
vi.mock('../agentContext.js', async (importActual) => {
  const actual = await importActual<typeof import('../agentContext.js')>();

  return { ...actual, buildAgentContext: vi.fn(actual.buildAgentContext) };
});


// cursorRuntime.ts gates on Node >= 22.13 (what the real SDK needs). The SDK is mocked here, so on an older
// Node the version is faked for the duration of this file; the real runtime code (workspace, prompt) still runs.
export const realNodeVersions = process.versions;

{
  const [major = 0, minor = 0] = process.versions.node.split('.').map(Number);

  if (major < 22 || (major === 22 && minor < 13)) {
    Object.defineProperty(process, 'versions', { value: { ...process.versions, node: '22.13.0' }, configurable: true });
  }
}


export const workspaceRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'sotai-assistant-ws-'));

export const stateDir = await fs.mkdtemp(path.join(os.tmpdir(), 'sotai-assistant-state-'));

process.env.CURSOR_AGENT_WORKSPACE_ROOT = workspaceRoot;

process.env.CURSOR_AGENT_STATE_DIR = stateDir;

// An operator key placeholder so the routes get past "connect a Cursor key"; the SDK is a mock, nothing ever sees it.
process.env.CURSOR_API_KEY = 'placeholder-operator-key';


export const { setUpTestSchema, deleteTestSpace } = await import('../../db/testSchema.js');

export const authStore = await import('../../fixture.js');

export const storage = await import('../../fixture.js');

export const session = await import('../../auth/session.js');

export const pageAccess = await import('../../fixture.js');

export const { HttpError } = await import('../../errors.js');

export const assistantStore = await import('../store.js');

export const runs = await import('../runs.js');

export const agentContext = await import('../agentContext.js');

export const workspace = await import('../workspace.js');

export const { registerAssistantRoutes } = await import('../routes.js');


export const buildAgentContextSpy = vi.mocked(agentContext.buildAgentContext);


// --- Helpers -----------------------------------------------------------------

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify();
  app.decorateRequest('authUser', null);
  app.setErrorHandler((err, _request, reply) => {
    if (err instanceof HttpError) return reply.status(err.status).send({ error: err.message });

    return reply.status(500).send({ error: err instanceof Error ? err.message : 'internal error' });
  });
  await app.register(fastifyCookieModule.default);
  await app.register(async (protectedScope) => {
    protectedScope.addHook('onRequest', requireIdentity);
    registerAssistantRoutes(protectedScope);
  });
  await app.ready();

  return app;
}


export async function waitUntil(predicate: () => boolean, timeoutMs = 5000): Promise<void> {
  const start = Date.now();

  while (!predicate()) {
    if (Date.now() - start > timeoutMs) throw new Error('waitUntil: condition not met in time');
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}


export async function waitForRunDone(runId: string): Promise<void> {
  await waitUntil(() => runs.peek(runId)?.status === 'done');
}


/** True when any file under `dir` (recursively) contains `needle`. */
export async function treeContains(dir: string, needle: string): Promise<boolean> {
  let entries: import('node:fs').Dirent[];

  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return false;
  }

  for (const entry of entries) {
    const full = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      if (await treeContains(full, needle)) return true;
    } else if ((await fs.readFile(full, 'utf8').catch(() => '')).includes(needle)) {
      return true;
    }
  }

  return false;
}


export async function exists(p: string): Promise<boolean> {
  return fs.access(p).then(() => true, () => false);
}


/** Everything the provider has been asked so far, joined — what "sent to the provider" means here. */
export const allPrompts = (): string => sdkMock.prompts.join('\n=====\n');


export { sdkMock };
