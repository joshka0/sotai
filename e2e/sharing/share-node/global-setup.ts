import path from 'node:path';
import type { TestProject } from 'vitest/node';
import { startServer, type RunningServer } from './stack.ts';
import { World, type Person } from './world.ts';
import { startFake, type FakeMicrosoft } from './fakeMicrosoft.ts';
import { entraServerEnv } from './entraWorld.ts';

declare module 'vitest' {
  export interface ProvidedContext {
    shareNode: { base: string; databaseUrl: string; admin: Person; root: string };
    /** A second server that signs in with, and reads, the fake Microsoft (verified-email cases). */
    entra: { base: string; databaseUrl: string; admin: Person; fake: string };
  }
}

let server: RunningServer | undefined;

let world: World | undefined;

let fake: FakeMicrosoft | undefined;

let entraServer: RunningServer | undefined;

let entraWorld: World | undefined;

export async function setup(project: TestProject) {
  server = await startServer({}, path.join(import.meta.dirname, 'artifacts/server.log'));
  world = new World(server);
  const admin = await world.bootstrap();
  project.provide('shareNode', { base: server.base, databaseUrl: server.databaseUrl, admin, root: process.env.SHARE_NODE_ROOT ?? '' });
  fake = await startFake();
  entraServer = await startServer(entraServerEnv(fake.origin), path.join(import.meta.dirname, 'artifacts/entra-server.log'));
  entraWorld = new World(entraServer);
  const entraAdmin = await entraWorld.bootstrap();
  project.provide('entra', { base: entraServer.base, databaseUrl: entraServer.databaseUrl, admin: entraAdmin, fake: fake.origin });
}

export async function teardown() {
  await world?.close();
  await entraWorld?.close();
  await entraServer?.stop();
  await fake?.close();
  await server?.stop();
}
