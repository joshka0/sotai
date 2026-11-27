// Real HTTP route and real identity middleware, without unrelated background workers.
import { pathToFileURL } from 'node:url';
import { Session } from 'node:inspector/promises';
import fs from 'node:fs/promises';
import Fastify from 'fastify';
import cookie from '@fastify/cookie';

const root = process.argv[2];

const { registerSpaceRoutes } = await import(pathToFileURL(`${root}/server/spaceRoutes.ts`));

const { requireIdentity } = await import(pathToFileURL(`${root}/server/auth/identity.ts`));

const app = Fastify();

app.decorateRequest('authUser', null);

await app.register(cookie);

await app.register(async protectedApp => {
  protectedApp.addHook('onRequest', requireIdentity);
  registerSpaceRoutes(protectedApp);
  protectedApp.get('/__benchmark/ready', async () => ({ ready: true }));
});

const address = await app.listen({ port: 0, host: '127.0.0.1' });

const inspector = new Session();

inspector.connect();

process.on('message', async message => {
  try {
    if (message.type === 'start') {
      await inspector.post('Profiler.enable');
      await inspector.post('Profiler.start');
    } else if (message.type === 'stop') {
      const { profile } = await inspector.post('Profiler.stop');
      await fs.writeFile(message.path, JSON.stringify(profile));
    } else if (message.type === 'close') {
      await app.close();
      const { closePool } = await import(pathToFileURL(`${root}/server/db/pool.ts`));
      await closePool();
      process.exit(0);
    }

    process.send({ type: message.type });
  } catch (error) { process.send({ error: String(error) }); }
});

process.send({ type: 'ready', address });
