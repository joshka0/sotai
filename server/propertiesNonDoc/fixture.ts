/**
 * Properties of non-document pages (15.10.2026): data tables and forms keep
 * them in their own front matter next to the reserved keys (never shown,
 * never edited, never lost — not by a properties save, not by a table or
 * form save); boards, PDFs and Office files keep them in a sidecar
 * `.folio/<path>.props.yaml` (one commit per save, created by the first
 * property, deleted with the last, moved / trashed / restored with the page,
 * picked up from git on a scan). All of them feed the page index: tags,
 * `prop:` / `tag:` search, sotai_get_page_metadata, the space's known keys.
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import Fastify, { type FastifyInstance } from "fastify";
import * as fastifyCookieModule from "@fastify/cookie";
import { afterAll, beforeAll } from "vitest";
import type { PagePropertiesResponse, User } from "../../shared/contracts.js";
import * as authStore from "../fixture.js";
import { deleteTestSpace, setUpTestSchema } from "../db/testSchema.js";
import { HttpError } from "../errors.js";
import { registerPropertiesRoutes } from "../propertiesRoutes.js";
import { searchPages } from "../search.js";
import * as storage from "../fixture.js";
import { sessionHeadersFor } from "../auth/testSessions.js";
import { requireIdentity } from "../auth/identity.js";


export const execFileAsync = promisify(execFile);


export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify();
  app.decorateRequest('authUser', null);
  app.setErrorHandler((err, _request, reply) => {
    if (err instanceof HttpError) return reply.status(err.status).send({ error: err.message });

    return reply.status(500).send({ error: err instanceof Error ? err.message : 'internal error' });
  });
  await app.register(fastifyCookieModule.default);
  await app.register(async (scope) => {
    scope.addHook('onRequest', requireIdentity);
    registerPropertiesRoutes(scope);
  });
  await app.ready();

  return app;
}

  export let teardownSchema: () => Promise<void>;

  export let app: FastifyInstance;

  export let owner: User;

  export let editor: User;

  export let reader: User;

  export let slug: string;


  export const auth: Record<string, Record<string, string>> = {};


  export const get = async (id: string, who = 'editor') => {
    const res = await app.inject({ method: 'GET', url: `/api/pages/${id}/properties`, headers: auth[who] });

    return { status: res.statusCode, body: res.json() as PagePropertiesResponse & { error?: string } };
  };

  export const put = async (id: string, body: unknown, who = 'editor') => {
    const res = await app.inject({ method: 'PUT', url: `/api/pages/${id}/properties`, headers: auth[who], payload: body as object });

    return { status: res.statusCode, body: res.json() as PagePropertiesResponse & { error?: string } };
  };


  export const search = async (q: string) => (await searchPages(q, { userId: editor.id, space: slug })).map((h) => h.id);

  export const blockOf = (raw: string) => raw.slice(0, raw.indexOf('\n---\n', 3) + 5);


export function registerPropertiesNonDocFixture(): void {


  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
    app = await buildApp();
    const stamp = Date.now();
    owner = await authStore.createUser({ email: `pnd-owner-${stamp}@example.com`, name: 'Owner', isAdmin: true });
    editor = await authStore.createUser({ email: `pnd-editor-${stamp}@example.com`, name: 'Editor', isAdmin: false });
    reader = await authStore.createUser({ email: `pnd-reader-${stamp}@example.com`, name: 'Reader', isAdmin: false });
    slug = (await storage.createSpace(`PropsNonDoc ${stamp}`, owner.id)).slug;
    await authStore.setMembership(slug, owner.id, 'admin');
    await authStore.setMembership(slug, editor.id, 'editor');
    await authStore.setMembership(slug, reader.id, 'viewer');

    for (const [name, user] of [['owner', owner], ['editor', editor], ['reader', reader]] as const) {
      auth[name] = await sessionHeadersFor(user.id);
    }
  });

  afterAll(async () => {
    await app.close();
    await deleteTestSpace(slug);
    await teardownSchema();
  });
}

