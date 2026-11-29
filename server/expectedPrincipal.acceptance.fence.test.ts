import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { AsyncResource } from 'node:async_hooks';

const revoker = new AsyncResource('expected-principal-external-revoker');

const hooks = vi.hoisted(() => ({ admitted: false, beforeQueue: null as null | (() => Promise<void>), target: '' }));

vi.mock('./auth/expectedPrincipal.js', async (original) => {
  const actual = await original<typeof import('./auth/expectedPrincipal.js')>();

  return {
    ...actual,
    assertExpectedPrincipal: (...args: Parameters<typeof actual.assertExpectedPrincipal>) => {
      actual.assertExpectedPrincipal(...args);

      if (args[1].kind === 'session' && args[1].userId === hooks.target) hooks.admitted = true;
    },
  };
});

vi.mock('./authorization/store.js', async (original) => {
  const actual = await original<typeof import('./authorization/store.js')>();

  return {
    ...actual,
    transaction: async <A>(work: () => Promise<A>): Promise<A> => {
      const callback = hooks.admitted ? hooks.beforeQueue : null;

      if (callback) {
        hooks.beforeQueue = null;
        await callback();
      }

      return actual.transaction(work);
    },
  };
});

const { principalServer, HEADER } = await import('./expectedPrincipal.acceptance.steps.js');

const fixture = await import('./fixture.js');

const { createTestSession, endTestSession } = await import('./auth/testSessions.js');

const { removeUser } = await import('./authorization/removeUser.js');

const { actorFor } = await import('./authorization/identity.js');

let f: Awaited<ReturnType<typeof principalServer>>;

beforeAll(async () => {
  f = await principalServer();
}, 30_000);

afterAll(async () => {
  await f?.close();
  revoker.emitDestroy();
});

test.each(['revoke', 'remove'] as const)('EP-43 matching principal does not bypass a %s while the create waits for admission', async (change) => {
  const user = await fixture.createUser({ email: `queued-${change}@example.com`, name: 'Queued author', isAdmin: false });
  await fixture.setMembership(f.space, user.id, 'editor');
  const session = await createTestSession(user.id);
  const before = await f.counts();
  hooks.target = user.id;
  hooks.admitted = false;
  hooks.beforeQueue = async () => {
    expect(hooks.admitted).toBe(true);
    await revoker.runInAsyncScope(async () => {
      if (change === 'revoke') await endTestSession(session.token);
      else await removeUser(await actorFor(f.a), user.id);
    });
  };

  const response = await f.app.inject({
    method: 'POST',
    url: '/api/pages',
    payload: { space: f.space, parentPath: '', title: 'Queued intent', kind: 'doc' },
    headers: { cookie: session.cookie, [HEADER]: `user:${user.id}` },
  });

  expect(hooks.admitted).toBe(true);
  expect(hooks.beforeQueue).toBeNull(); // EP-66/78 now refuses the captured credential before actor reconstruction.
  expect.soft(response.statusCode).toBe(401);
  const after = await f.counts();
  expect.soft(after.pages_index).toBe(before.pages_index);
  expect.soft(after.page_content).toBe(before.page_content);
});
