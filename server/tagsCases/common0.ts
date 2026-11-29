/**
 * Tags of a space (Obsidian brief wave 3), real PG + real files + a real git repo:
 * the pages of a tag (hierarchy, ACL), and the space-wide rename — body tokens and
 * front matter rewritten in place, one commit, the index rebuilt, pages the caller
 * cannot edit skipped and counted. The pure rewriters of the same rename are in
 * tagRewrite.test.ts.
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import Fastify, { type FastifyInstance } from "fastify";
import * as fastifyCookieModule from "@fastify/cookie";
import { HttpError } from "../errors.js";
import { registerRoutes } from "../routes.js";
import { registerTagRoutes } from "../tagsRoutes.js";
import { requireIdentity } from "../auth/identity.js";


export const sh = promisify(execFile);


export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify();
  app.decorateRequest('authUser', null);
  app.setErrorHandler((err, _request, reply) => {
    if (err instanceof HttpError) return reply.status(err.status).send({ error: err.message });

    if ((err as { validation?: unknown }).validation) return reply.status(400).send({ error: (err as Error).message });

    return reply.status(500).send({ error: err instanceof Error ? err.message : 'internal error' });
  });
  await app.register(fastifyCookieModule.default);
  await app.register(async (scope) => {
    scope.addHook('onRequest', requireIdentity);
    registerRoutes(scope);
    registerTagRoutes(scope);
  });
  await app.ready();

  return app;
}

