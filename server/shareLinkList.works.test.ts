/**
 * The `works` flag of `GET /api/me/share-links` must say what a guest finds: a link marked as working opens
 * through `GET /api/share/:token`, and a link marked as not working does not. Links are made and changed only through
 * the routes a browser uses (create link, restrict page) and the membership store, as the other list tests do.
 */
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { deleteTestSpace, setUpTestSchema } from './db/testSchema.js';
import * as store from './fixture.js';
import {
  createLink, listAs, makePage, makePerson, makeSpace, openAsGuest, startApp, type Person,
} from './shareLinkListHarness.js';

describe('the works flag of the shared links list', () => {
  let teardownSchema: () => Promise<void>;
  let app: FastifyInstance;
  let spaceSlug: string;
  let ada: Person; // space admin
  let eli: Person; // space editor, creates most links
  let dan: Person; // space editor, demoted later
  let roadmap: { id: string };
  let salaries: { id: string };
  let freshLink: string; // Eli, Roadmap: nothing changes it
  let danDemotedLink: string; // Dan, Roadmap: Dan loses the right to share
  let eliRestrictedLink: string; // Eli, Salaries: the page is restricted so that Eli loses access

  async function worksAsListed(viewer: Person, token: string): Promise<boolean> {
    const row = (await listAs(app, viewer)).find((s) => s.id === token);
    expect(row, `the link must be listed for ${viewer.name}`).toBeDefined();

    return row!.works;
  }

  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
    app = await startApp();
    const stamp = String(Date.now());
    ada = await makePerson('Ada Admin', stamp);
    eli = await makePerson('Eli Editor', stamp);
    dan = await makePerson('Dan Demoted', stamp);
    const space = await makeSpace(`Product Docs ${stamp}`, ada.id, { [eli.id]: 'editor', [dan.id]: 'editor' });
    spaceSlug = space.slug;
    roadmap = await makePage(spaceSlug, 'Roadmap');
    salaries = await makePage(spaceSlug, 'Salaries');
    freshLink = await createLink(app, eli, roadmap.id);
    danDemotedLink = await createLink(app, dan, roadmap.id);
    eliRestrictedLink = await createLink(app, eli, salaries.id);
  });

  afterAll(async () => {
    await app?.close();
    await deleteTestSpace(spaceSlug).catch(() => {});
    await teardownSchema();
  });

  it('marks a fresh link as working, and a guest opens it', async () => {
    expect(await worksAsListed(eli, freshLink)).toBe(true);
    expect(await openAsGuest(app, freshLink)).toEqual({ status: 200, title: 'Roadmap' });
  });

  it('keeps a link whose creator was demoted to viewer, marked as not working, and a guest cannot open it', async () => {
    await store.setMembership(spaceSlug, dan.id, 'viewer');

    expect(await worksAsListed(dan, danDemotedLink)).toBe(false);
    expect(await worksAsListed(ada, danDemotedLink)).toBe(false);
    expect((await openAsGuest(app, danDemotedLink)).status).toBe(404);
    // The demotion must not touch the links of people who can still share.
    expect(await worksAsListed(eli, freshLink)).toBe(true);
    expect(await worksAsListed(ada, freshLink)).toBe(true);
  });

  it('marks a link as not working after its page is restricted so that the creator loses access', async () => {
    expect(await worksAsListed(eli, eliRestrictedLink)).toBe(true);
    expect((await openAsGuest(app, eliRestrictedLink)).status).toBe(200);

    const restrict = await app.inject({ method: 'PUT', url: `/api/nodes/${salaries.id}/restriction`, headers: ada.headers });
    expect(restrict.statusCode).toBe(200);

    expect(await worksAsListed(eli, eliRestrictedLink)).toBe(false);
    expect(await worksAsListed(ada, eliRestrictedLink)).toBe(false);
    expect((await openAsGuest(app, eliRestrictedLink)).status).toBe(404);
  });

  it('agrees with the guest open for every link the space admin lists', async () => {
    const rows = await listAs(app, ada);
    expect(rows.map((r) => r.id).sort()).toEqual([freshLink, danDemotedLink, eliRestrictedLink].sort());

    for (const row of rows) {
      const opened = (await openAsGuest(app, row.id)).status === 200;
      expect(row.works, `link ${row.page.title} by ${row.createdByName}: works must equal whether a guest opens it`).toBe(opened);
    }

    expect(rows.filter((r) => r.works).map((r) => r.id)).toEqual([freshLink]);
  });
});
