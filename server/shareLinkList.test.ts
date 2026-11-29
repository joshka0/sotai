/**
 * `GET /api/me/share-links`: the **Shared links** page lists the live links the caller may revoke. This file checks
 * what the list contains for people in different roles. The rule parity and the credential checks are in
 * `shareLinkList.revokeParity.test.ts`.
 */
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { deleteTestSpace, setUpTestSchema } from './db/testSchema.js';
import * as store from './fixture.js';
import {
  createLink, listAs, makePage, makePerson, makeSpace, ORIGIN, revokeAs, startApp, type Person,
} from './shareLinkListHarness.js';

describe('GET /api/me/share-links', () => {
  let teardownSchema: () => Promise<void>;
  let app: FastifyInstance;
  let spaceSlug: string;
  let ada: Person; // space admin
  let eli: Person; // space editor
  let vera: Person; // space viewer
  let olga: Person; // no role in the space
  let roadmap: { id: string };
  let handbook: { id: string };
  /** Live links in creation order, oldest first. */
  const live: Record<'eliRoadmap' | 'adaRoadmap' | 'eliHandbook', string> = { eliRoadmap: '', adaRoadmap: '', eliHandbook: '' };
  let eliRevoked: string;
  let eliExpired: string;
  let eliTrashed: string;
  const futureExpiry = '2099-01-01T02:00:00+02:00';

  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
    app = await startApp();
    const stamp = String(Date.now());
    ada = await makePerson('Ada Admin', stamp);
    eli = await makePerson('Eli Editor', stamp);
    vera = await makePerson('Vera Viewer', stamp);
    olga = await makePerson('Olga Outsider', stamp);
    const space = await makeSpace(`Product Docs ${stamp}`, ada.id, { [eli.id]: 'editor', [vera.id]: 'viewer' });
    spaceSlug = space.slug;
    roadmap = await makePage(spaceSlug, 'Roadmap');
    handbook = await makePage(spaceSlug, 'Handbook');
    const archive = await makePage(spaceSlug, 'Old plans');

    live.eliRoadmap = await createLink(app, eli, roadmap.id);
    live.adaRoadmap = await createLink(app, ada, roadmap.id, futureExpiry);
    live.eliHandbook = await createLink(app, eli, handbook.id);
    eliRevoked = await createLink(app, eli, roadmap.id);
    expect((await revokeAs(app, eli, eliRevoked)).statusCode).toBe(200);
    eliExpired = await createLink(app, eli, handbook.id, '2020-01-01T00:00:00Z');
    eliTrashed = await createLink(app, eli, archive.id);
    await store.deletePage(archive.id, ada.id);
  });

  afterAll(async () => {
    await app?.close();
    await deleteTestSpace(spaceSlug).catch(() => {});
    await teardownSchema();
  });

  it('lists a link its creator made on a page they can share, with the page, space, creator name, URL and no expiry', async () => {
    const mine = (await listAs(app, eli)).find((s) => s.id === live.eliRoadmap);
    expect(mine).toMatchObject({
      id: live.eliRoadmap,
      createdBy: eli.id,
      createdByName: 'Eli Editor',
      expiresAt: null,
      page: { id: roadmap.id, title: 'Roadmap', space: spaceSlug, spaceName: expect.stringMatching(/^Product Docs /) },
    });
    expect(mine!.url).toBe(`${ORIGIN}/share/${live.eliRoadmap}`);
  });

  it('hides a link another person made when the caller has only editor rights on its page', async () => {
    const ids = (await listAs(app, eli)).map((s) => s.id);
    expect(ids).toContain(live.eliRoadmap); // the list works, so the absence below means something
    expect(ids).not.toContain(live.adaRoadmap);
  });

  it('hides every link from a space viewer, who made none and manages nothing', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/me/share-links', headers: { cookie: vera.cookie } });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ shares: [] });
  });

  it('lists another person\'s links to a space admin, and names the creator rather than the caller', async () => {
    const list = await listAs(app, ada);
    expect(list.map((s) => s.id).sort()).toEqual(Object.values(live).sort());
    const elis = list.find((s) => s.id === live.eliHandbook)!;
    expect(elis.createdBy).toBe(eli.id);
    expect(elis.createdByName).toBe('Eli Editor');
    expect(elis.page).toMatchObject({ id: handbook.id, title: 'Handbook' });
  });

  it('returns exactly { shares: [] } for a person with no revocable link', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/me/share-links', headers: { cookie: olga.cookie } });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ shares: [] });
  });

  it('drops a revoked link from the creator\'s list and from the admin\'s list', async () => {
    for (const who of [eli, ada]) {
      const ids = (await listAs(app, who)).map((s) => s.id);
      expect(ids).toContain(live.eliRoadmap);
      expect(ids).not.toContain(eliRevoked);
    }
  });

  it('drops an expired link, and shows a future expiry as that moment in ISO UTC', async () => {
    const list = await listAs(app, ada);
    expect(list.map((s) => s.id)).not.toContain(eliExpired);
    const dated = list.find((s) => s.id === live.adaRoadmap)!;
    expect(dated.expiresAt).toBe('2099-01-01T00:00:00.000Z'); // +02:00 offset normalised to UTC
  });

  it('drops a link to a page that was moved to the trash', async () => {
    for (const who of [eli, ada]) {
      const ids = (await listAs(app, who)).map((s) => s.id);
      expect(ids).toContain(live.eliHandbook);
      expect(ids).not.toContain(eliTrashed);
    }
  });

  it('lists newest first by creation time', async () => {
    const list = await listAs(app, ada);
    const created = list.map((s) => s.createdAt);
    expect(new Set(created).size).toBe(created.length); // distinct times, so the order is decided by the sort
    expect(list.map((s) => s.id)).toEqual([live.eliHandbook, live.adaRoadmap, live.eliRoadmap]);
    expect([...created].sort().reverse()).toEqual(created);
  });
});
