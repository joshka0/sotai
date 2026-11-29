import cookie from '@fastify/cookie';
import Fastify from 'fastify';
import { expect, it } from 'vitest';
import * as Y from 'yjs';
import { requireIdentity } from './auth/identity.js';
import { createTestSession } from './auth/testSessions.js';
import { registerWriteCredentialContext } from './auth/writeCredential.js';
import { textPage } from './content/fixture.js';
import { queryOne } from './db/pool.js';
import { closeRedis } from './db/redis.js';
import { setUpTestSchema } from './db/testSchema.js';
import { createSpace, createUser } from './fixture.js';
import { registerPagePutRoute } from './pagePutRoute.js';
import { bindSaveActor } from './tasks/saveActor.js';

it('LR10 a document PUT changes the edited prose and keeps the untouched old class', async () => {
  const teardown = await setUpTestSchema();
  const app = Fastify();

  try {
    if (!process.env.DATABASE_URL || !process.env.REDIS_URL) throw new Error('Set the disposable DATABASE_URL and REDIS_URL before running LR10');
    registerWriteCredentialContext(app);
    app.decorateRequest('authUser', null);
    app.decorateRequest('identity', null);
    await app.register(cookie);
    app.addHook('onRequest', requireIdentity);
    app.addHook('preValidation', bindSaveActor);
    registerPagePutRoute(app);

    const owner = await createUser({ email: 'author@example.com', name: 'Page author', isAdmin: false });
    const { slug } = await createSpace('Legacy edits', owner.id);
    const untouched = '<span class="folio-status folio-status--green">Open</span>';
    const id = await textPage(slug, 'agenda.md', `Before the edit.\n\n${untouched}\n`);
    const read = () => queryOne<{ body: string; ydoc: Buffer | null }>('SELECT body, ydoc FROM page_content WHERE page_id = $1', [id]);
    const before = await read();
    if (!before) throw new Error('Missing seeded page');
    expect(before.body).toContain(untouched);

    const { headers } = await createTestSession(owner.id);
    const edited = `After the edit.\n\n${untouched}\n`;
    const response = await app.inject({ method: 'PUT', url: `/api/pages/${id}`, headers, payload: { markdown: edited } });
    expect(response.statusCode, response.body).toBe(200);
    const after = await read();
    expect.soft(after?.body).toBe(before.body.replace('Before the edit.', 'After the edit.'));

    if (!after?.ydoc) throw new Error('Missing saved document snapshot');
    const doc = new Y.Doc();

    try {
      Y.applyUpdate(doc, after.ydoc);
      expect(doc.getText('content').toJSON()).toBe(edited);
    } finally {
      doc.destroy();
    }
  } finally {
    await app.close();
    await closeRedis();
    await teardown();
  }
}, 60_000);
