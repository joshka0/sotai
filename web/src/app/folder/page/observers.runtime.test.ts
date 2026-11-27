// @vitest-environment jsdom
import { QueryClient } from '@tanstack/react-query';
import { Effect, Stream } from 'effect';
import { afterEach, expect, test, vi } from 'vitest';
import { installSession, retireSession, UNAUTHORIZED_EVENT } from '../../fk/session/unauthorized';
import { Message as NoAccessMessage } from '../../noAccess/page/message';
import { client, tree } from './acceptance.steps';
import { Message } from './message';
import { membershipStream, treeStream } from './observers';
import { json, serve } from './runtime.steps';

afterEach(() => { vi.unstubAllGlobals(); });

const collect = <A>(stream: Stream.Stream<A>, count: number) => Effect.runPromise(Stream.runCollect(stream.pipe(Stream.take(count)))).then(items => [...items]);

const listings = (items: Message[]) => items.map(item => item._tag === 'GotTree' ? item.listing._tag : item._tag);

test('FV-01 two readers of the same space share one request, so a second folder view never overlaps the first', async () => {
  let release: (response: Response) => void = () => undefined;
  const server = serve({ 'GET /api/spaces/eng/tree': () => new Promise<Response>(resolve => { release = resolve; }) });
  const shared = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const notes = collect(treeStream(shared, 'eng', 'notes'), 2);
  const docs = collect(treeStream(shared, 'eng', 'docs'), 2);
  await vi.waitFor(() => { expect(server.count('GET /api/spaces/eng/tree')).toBeGreaterThan(0); });
  release(json({ tree: tree() }));
  expect(listings(await notes)).toEqual(['Loading', 'Ready']);
  expect(listings(await docs)).toEqual(['Loading', 'Ready']);
  expect(server.count('GET /api/spaces/eng/tree')).toBe(1);
});

test('FV-03 a 401 on the tree notifies authentication once and leaves no rows: the listing is a failure, never the cached folder', async () => {
  const shared = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  shared.setQueryData(['tree', 'eng'], { tree: tree() }, { updatedAt: 0 });
  const stamp = { instance: 'folder-acceptance', generation: 1 };
  const uninstall = installSession(stamp, () => undefined);
  const events: unknown[] = [];
  const listen = (event: Event) => { events.push((event as CustomEvent).detail); };

  window.addEventListener(UNAUTHORIZED_EVENT, listen);

  try {
    serve({ 'GET /api/spaces/eng/tree': () => json({ error: 'Not signed in' }, 401) });
    expect(listings(await collect(treeStream(shared, 'eng', 'notes'), 2))).toEqual(['Ready', 'Failed']);
    expect(events).toEqual([stamp]);
  } finally { retireSession(stamp); uninstall(); window.removeEventListener(UNAUTHORIZED_EVENT, listen); }
});

test.each<[string, boolean, unknown, 'Member' | 'NotMember' | 'Loading']>([
  ['a role in the session memberships settles it with no request', true, undefined, 'Member'],
  ['a space list that holds the space with a role', false, { spaces: [{ slug: 'eng', name: 'Eng', pageCount: 1, myRole: 'viewer' }], firstRun: false }, 'Member'],
  ['a space list without the space', false, { spaces: [{ slug: 'other', name: 'Other', pageCount: 1, myRole: 'editor' }], firstRun: false }, 'NotMember'],
  ['a space list that holds the space without a role', false, { spaces: [{ slug: 'eng', name: 'Eng', pageCount: 1 }], firstRun: false }, 'NotMember'],
])('FV-03 the no access screen learns the role from %s', async (_name, member, list, expected) => {
  const server = serve({ 'GET /api/spaces': () => json(list ?? { spaces: [], firstRun: false }) });
  const items = await collect(membershipStream(client(), 'eng', member), member ? 1 : 2);
  expect(items.at(-1)).toEqual(Message.NoAccess({ message: NoAccessMessage.ChangedMembership({ membership: expected }) }));
  expect(server.count('GET /api/spaces')).toBe(member ? 0 : 1);
});

test('FV-03 a failed space list leaves the viewer without a role, so the request button can show', async () => {
  serve({ 'GET /api/spaces': () => json({ error: 'down' }, 500) });
  const items = await collect(membershipStream(client(), 'eng', false), 2);
  expect(items.at(-1)).toEqual(Message.NoAccess({ message: NoAccessMessage.ChangedMembership({ membership: 'NotMember' }) }));
});
