import Fastify, { type FastifyInstance } from "fastify";
import * as fastifyCookieModule from "@fastify/cookie";
import { vi } from "vitest";
import { HttpError } from "../errors.js";
import { registerFileRoutes } from "../fileAccess.js";


// The live-collaboration half of a page's references, without a WebSocket:
// fileAccess.ts reads exactly these two functions of collab.ts, and nothing
// else this file imports touches collab.ts at all.
const liveTexts = vi.hoisted(() => new Map<string, string>());

vi.mock("../collab.js", () => ({
  isDocLive: (id: string) => liveTexts.has(id),
  getLiveText: (id: string) => liveTexts.get(id),
}));


export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify();
  app.decorateRequest('authUser', null);
  app.setErrorHandler((err, _request, reply) => {
    if (err instanceof HttpError) return reply.status(err.status).send({ error: err.message });

    return reply.status(500).send({ error: err instanceof Error ? err.message : 'internal error' });
  });
  await app.register(fastifyCookieModule.default);
  await app.register(registerFileRoutes); // exactly as server/index.ts registers it
  await app.ready();

  return app;
}


export { liveTexts };
