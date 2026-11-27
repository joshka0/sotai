import { readCommittedBody } from './content/pagePath.js';
/**
 * Helpers of offlineCreate.test.ts: the Fastify app with the real routes, and
 * client-side Y.Doc builders for docs and boards.
 */
import * as fs from 'node:fs/promises';
import Fastify, { type FastifyInstance } from 'fastify';
import * as fastifyCookieModule from '@fastify/cookie';
import * as Y from 'yjs';
import * as collab from './collab.js';
import { decodeScenePayload, extractScenePayload } from './confluenceWhiteboard.js';
import type { ExcalidrawElement, ExcalidrawScene } from './confluenceWhiteboard.js';
import { HttpError } from './errors.js';
import { registerRoutes } from './routes.js';
import { requireIdentity } from './auth/identity.js';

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
    registerRoutes(protectedScope);
  });
  await app.ready();

  return app;
}

export function makeElement(id: string, overrides: Partial<ExcalidrawElement> = {}): ExcalidrawElement {
  return {
    id,
    type: 'rectangle',
    x: 0,
    y: 0,
    width: 100,
    height: 80,
    angle: 0,
    strokeColor: '#1e1e1e',
    backgroundColor: 'transparent',
    fillStyle: 'solid',
    strokeWidth: 1,
    strokeStyle: 'solid',
    roughness: 0,
    opacity: 100,
    groupIds: [],
    frameId: null,
    index: 'a0',
    roundness: null,
    seed: 1,
    version: 1,
    versionNonce: 1,
    isDeleted: false,
    boundElements: null,
    updated: 1,
    link: null,
    locked: false,
    ...overrides,
  };
}

/** A client's local doc for a page: text typed into Y.Text('content'). */
export function clientDocWithText(text: string): Y.Doc {
  const doc = new Y.Doc();
  doc.getText('content').insert(0, text);

  return doc;
}

/** A client's local doc for a board: elements written the way the board editor's collab binding writes them. */
export function clientBoardDoc(elements: ExcalidrawElement[]): Y.Doc {
  const doc = new Y.Doc();
  const roots = collab.boardRoots(doc);
  doc.transact(() => {
    for (const el of elements) roots.elements.set(el.id, el);
    roots.board.set('viewBackgroundColor', '#ffffff');
  });

  return doc;
}

export async function readFileScene(id: string): Promise<ExcalidrawScene> {
  const payload = extractScenePayload(await readCommittedBody(id));

  if (!payload) throw new Error('no embedded scene payload');

  return decodeScenePayload(payload);
}

/** The full two-way exchange y-websocket's sync protocol performs on connect. */
export function syncBothWays(a: Y.Doc, b: Y.Doc, engineOfB: typeof Y = Y): void {
  const fromA = Y.encodeStateAsUpdate(a);
  const fromB = engineOfB.encodeStateAsUpdate(b);
  engineOfB.applyUpdate(b, fromA);
  Y.applyUpdate(a, fromB);
}
