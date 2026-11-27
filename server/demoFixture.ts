import { registerAuthorizationRoutes } from './authorization/routes.js';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import * as fastifyCookieModule from '@fastify/cookie';
import { afterAll, afterEach, beforeAll, beforeEach, expect, vi } from 'vitest';
import type { AuthState } from '../shared/contracts.js';
import * as authStore from './fixture.js';
import { registerProtectedAuthRoutes, registerPublicAuthRoutes } from './auth/routes.js';
import { setUpTestSchema } from './db/testSchema.js';
import { HttpError } from './errors.js';
import { registerRoutes } from './routes.js';
import { registerAssistantRoutes } from './assistant/routes.js';
import { registerAssistantAdminRoutes } from './assistant/adminRoutes.js';
import { registerPublicAssistantRoutes } from './assistant/publicRoutes.js';
import { registerPublicSiteAdminRoutes, registerPublicSiteRoutes } from './publicSiteRoutes.js';
import { registerTrashRoutes } from './trash/routes.js';
import { registerInstanceLanguageRoutes } from './instanceLanguageRoutes.js';
import { registerMcpRoutes } from './mcpRoutes.js';
import { __resetDemoLimitsForTests } from './demoLimits.js';
import { __resetDemoConfigForTests } from './demo.js';
import { sessionHeadersFor } from './auth/testSessions.js';
import { requireIdentity } from './auth/identity.js';


export const ACCOUNTS = [
  { email: 'Editor@Demo.test', password: 'demo-secret-1', name: 'Dana Editor', role: 'Editor', description: 'Editor in Engineering and Product' },
  { email: 'admin@demo.test', password: 'demo-secret-2', name: 'Alex Admin', role: 'Admin', description: 'Instance admin' },
];


export function setDemoEnv(env: { mode?: string; accounts?: string; hours?: string; maxUploadMb?: string; mcpRpm?: string; mcpWrites?: string }) {
  const set = (k: string, v: string | undefined) => (v === undefined ? delete process.env[k] : (process.env[k] = v));
  set('SOTAI_DEMO_MODE', env.mode);
  set('SOTAI_DEMO_ACCOUNTS', env.accounts);
  set('SOTAI_DEMO_RESET_HOURS', env.hours);
  set('SOTAI_DEMO_MAX_UPLOAD_MB', env.maxUploadMb);
  set('SOTAI_DEMO_MCP_RPM', env.mcpRpm);
  set('SOTAI_DEMO_MCP_WRITES_PER_HOUR', env.mcpWrites);
  __resetDemoConfigForTests();
  __resetDemoLimitsForTests();
}


afterEach(() => {
  setDemoEnv({});
  vi.restoreAllMocks();
});

  export let teardownSchema: () => Promise<void>;

  export let app: FastifyInstance;

  export let demoEditorHeaders: Record<string, string>;

  export let demoAdminHeaders: Record<string, string>;

  export let realAdminHeaders: Record<string, string>;

  export let demoEditorId: string;

  export let realUserId: string;

  export let trashScratch: string;


  export async function state(cookie?: Record<string, string>): Promise<AuthState> {
    const res = await app.inject({ method: 'GET', url: '/api/auth/state', headers: cookie ? { ...cookie } : {} });
    expect(res.statusCode).toBe(200);

    return res.json();
  }


  // Each capability the public demo switches off, for EVERYONE (the instance admin included).
  // The guard is the first thing a handler does, so an empty payload is enough.
  export const DISABLED: { name: string; method: 'GET' | 'POST' | 'PUT' | 'PATCH'; url: string; payload?: unknown }[] = [
    { name: 'create a PAT', method: 'POST', url: '/api/me/tokens' },
    { name: 'save an AI key', method: 'PUT', url: '/api/assistant/settings/key' },
    { name: 'save the instance-wide AI key', method: 'PUT', url: '/api/admin/assistant/key' },
    { name: 'change the AI key policy', method: 'PUT', url: '/api/admin/assistant/key-policy' },
    { name: 'change the default interface language', method: 'PUT', url: '/api/admin/instance-language' },
    { name: 'save a space AI key', method: 'PUT', url: '/api/spaces/any/assistant-key' },
    { name: 'start an AI run', method: 'POST', url: '/api/assistant/runs' },
    { name: 'start an AI run (legacy stream)', method: 'POST', url: '/api/assistant/chat/stream' },
    { name: 'create a space', method: 'POST', url: '/api/spaces' },
    { name: 'import from Confluence', method: 'POST', url: '/api/import/confluence' },
    { name: 'save a Confluence credential', method: 'POST', url: '/api/me/confluence-credentials' },
    { name: 'create a share link', method: 'POST', url: '/api/nodes/any/share-links' },
    { name: 'create an invite', method: 'POST', url: '/api/invites' },
    { name: 'change the display name', method: 'PATCH', url: '/api/me/preferences', payload: { name: 'Someone Else' } },
    { name: 'change the username', method: 'PATCH', url: '/api/me/preferences', payload: { username: 'someone' } },
  ];

export function httpFixture():void {


  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
    // The trash routes scan the trash root on registration: point it at an empty scratch dir, never the real data/.trash.
    trashScratch = fs.mkdtempSync(path.join(os.tmpdir(), 'sotai-demo-trash-'));
    const demoEditor = await authStore.createUser({ email: 'editor@demo.test', name: 'Dana Editor', isAdmin: false });
    const demoAdmin = await authStore.createUser({ email: 'admin@demo.test', name: 'Alex Admin', isAdmin: true });
    const realAdmin = await authStore.createUser({ email: 'owner@real.test', name: 'Owner', isAdmin: true });
    const realUser = await authStore.createUser({ email: 'person@real.test', name: 'Person', isAdmin: false });
    demoEditorId = demoEditor.id;
    realUserId = realUser.id;
    const cookie = async (id: string) => await sessionHeadersFor(id);
    demoEditorHeaders = await cookie(demoEditor.id);
    demoAdminHeaders = await cookie(demoAdmin.id);
    realAdminHeaders = await cookie(realAdmin.id);

    const app_ = Fastify();
    app_.decorateRequest('authUser', null);
    app_.setErrorHandler((err, _request, reply) => {
      if (err instanceof HttpError) return reply.status(err.status).send({ error: err.message });

      return reply.status(500).send({ error: err instanceof Error ? err.message : 'internal error' });
    });
    await app_.register(fastifyCookieModule.default);
    registerPublicAuthRoutes(app_);
    await app_.register(async (protectedScope) => {
      protectedScope.addHook('onRequest', requireIdentity);
      registerProtectedAuthRoutes(protectedScope);
      registerRoutes(protectedScope);
      registerAssistantRoutes(protectedScope);
      registerAssistantAdminRoutes(protectedScope);
      registerTrashRoutes(protectedScope);
      registerPublicSiteAdminRoutes(protectedScope);
      registerInstanceLanguageRoutes(protectedScope);
    });
    await registerAuthorizationRoutes(app_);
    registerPublicSiteRoutes(app_);
    registerPublicAssistantRoutes(app_);
    registerMcpRoutes(app_);
    await app_.ready();
    app = app_;
  });


  afterAll(async () => {
    await app?.close();
    fs.rmSync(trashScratch, { recursive: true, force: true });
    await teardownSchema();
  });


  beforeEach(() => {
    setDemoEnv({ mode: '1', accounts: JSON.stringify(ACCOUNTS), hours: '6' });
  });
}

export const REMOVED_ROUTES = [
    { name: 'list remote branches', method: 'POST', url: '/api/git/branches' },
    { name: 'list provider repos', method: 'GET', url: '/api/git/repos' },
    { name: 'browse a remote tree', method: 'GET', url: '/api/git/tree' },
    { name: 'change what a space indexes', method: 'PATCH', url: '/api/spaces/any/scan-settings' },
    { name: 'save a git credential', method: 'POST', url: '/api/me/git-credentials' },
] as const;
