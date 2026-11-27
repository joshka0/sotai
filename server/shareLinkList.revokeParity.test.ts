/**
 * `GET /api/me/share-links` and `DELETE /api/share-links/:id` must agree: a person sees a live link in the list
 * exactly when the revoke rule lets them revoke it. The fixture has several people and roles, a creator who was
 * demoted after making links, a page that was restricted after links were made, and an instance administrator who
 * holds no role in the space. The credential checks (cookie-only) are at the end of this file.
 */
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { deleteTestSpace, setUpTestSchema } from './db/testSchema.js';
import * as store from './fixture.js';
import {
  createLink, isUnrevoked, listAs, makePage, makePerson, makeSpace, patFor, revokeAs, startApp, type Person,
} from './shareLinkListHarness.js';

type Label = 'adaP1' | 'adaP2' | 'eliP1' | 'eliP2' | 'danP1' | 'danP2' | 'olgaB';

type Caller = 'ada' | 'eli' | 'dan' | 'vera' | 'ines' | 'olga';

interface World {
  people: Record<Caller, Person>;
  links: Record<Label, string>;
  spaces: string[];
}

/** A fresh world per caller, because revoking in the parity check changes it. */
async function seedWorld(app: FastifyInstance, stamp: string): Promise<World> {
  const [ada, eli, dan, vera, ines, olga] = await Promise.all([
    makePerson('Ada Admin', stamp), makePerson('Eli Editor', stamp), makePerson('Dan Demoted', stamp),
    makePerson('Vera Viewer', stamp), makePerson('Ines Instance', stamp, true), makePerson('Olga Other', stamp),
  ]);

  const space = await makeSpace(`Team Docs ${stamp}`, ada.id, { [eli.id]: 'editor', [dan.id]: 'editor', [vera.id]: 'viewer' });
  const other = await makeSpace(`Other Team ${stamp}`, olga.id, {});
  const p1 = await makePage(space.slug, 'Roadmap');
  const p2 = await makePage(space.slug, 'Salaries');
  const pb = await makePage(other.slug, 'Handbook');

  const links = {
    adaP1: await createLink(app, ada, p1.id), adaP2: await createLink(app, ada, p2.id),
    eliP1: await createLink(app, eli, p1.id), eliP2: await createLink(app, eli, p2.id),
    danP1: await createLink(app, dan, p1.id), danP2: await createLink(app, dan, p2.id),
    olgaB: await createLink(app, olga, pb.id),
  };

  await store.setMembership(space.slug, dan.id, 'viewer'); // Dan keeps his own links but can no longer share
  const restrict = await app.inject({ method: 'PUT', url: `/api/nodes/${p2.id}/restriction`, headers: ada.headers });
  expect(restrict.statusCode).toBe(200); // Eli and Dan now have no access to "Salaries"

  return { people: { ada, eli, dan, vera, ines, olga }, links, spaces: [space.slug, other.slug] };
}

const EXPECTED: Array<[Caller, string, Label[]]> = [
  ['ada', 'space admin: every link in her space, including links made by others', ['adaP1', 'adaP2', 'eliP1', 'eliP2', 'danP1', 'danP2']],
  ['eli', 'space editor: only his own links, even on a page restricted since', ['eliP1', 'eliP2']],
  ['dan', 'creator demoted to viewer: his own links still', ['danP1', 'danP2']],
  ['vera', 'space viewer: nothing', []],
  ['ines', 'instance administrator with no role in the space (read-only access): nothing', []],
  ['olga', 'admin of another space: only her own space\'s link', ['olgaB']],
];

describe('the list agrees with the revoke rule', () => {
  let teardownSchema: () => Promise<void>;
  let app: FastifyInstance;
  const spaces: string[] = [];

  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
    app = await startApp();
  });
  afterAll(async () => {
    await app?.close();

    for (const slug of spaces) await deleteTestSpace(slug).catch(() => {});
    await teardownSchema();
  });

  it.each(EXPECTED)('%s, %s', async (who, _role, expected) => {
    const world = await seedWorld(app, `${who}-${Date.now()}`);
    spaces.push(...world.spaces);
    const caller = world.people[who];
    const labels = Object.keys(world.links) as Label[];

    const listed = new Set((await listAs(app, caller)).map((s) => s.id));
    expect(labels.filter((l) => listed.has(world.links[l])).sort()).toEqual([...expected].sort());

    for (const label of labels) {
      const token = world.links[label];
      const res = await revokeAs(app, caller, token);

      if (listed.has(token)) {
        expect(res.statusCode, `${label} is listed, so revoke must succeed`).toBe(200);
        expect(await isUnrevoked(token), `${label} must be revoked`).toBe(false);
      } else {
        expect([403, 404], `${label} is not listed, so revoke must be refused (${res.body})`).toContain(res.statusCode);
        expect(await isUnrevoked(token), `${label} must stay live`).toBe(true);
      }
    }

    expect(await listAs(app, caller)).toEqual([]); // every link it listed is now revoked
  });
});

describe('the list is cookie-only', () => {
  let teardownSchema: () => Promise<void>;
  let app: FastifyInstance;
  let space = '';
  let eli: Person;
  let token = '';

  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
    app = await startApp();
    const stamp = String(Date.now());
    const ada = await makePerson('Ada Admin', stamp);
    eli = await makePerson('Eli Editor', stamp);
    const created = await makeSpace(`PAT Docs ${stamp}`, ada.id, { [eli.id]: 'editor' });
    space = created.slug;
    token = await createLink(app, eli, (await makePage(space, 'Roadmap')).id);
  });
  afterAll(async () => {
    await app?.close();
    await deleteTestSpace(space).catch(() => {});
    await teardownSchema();
  });

  it.each([[['read']], [['read', 'write']]] as Array<[Array<'read' | 'write'>]>)(
    'refuses a personal access token with scopes %j and leaks no share URL', async (scopes) => {
      const res = await app.inject({
        method: 'GET', url: '/api/me/share-links', headers: { authorization: `Bearer ${await patFor(eli.id, scopes)}` },
      });

      expect(res.statusCode).toBe(403);
      expect(res.body).not.toContain('/share/');
      expect(res.body).not.toContain(token);
    });

  it('refuses a request with no credential', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/me/share-links' });
    expect(res.statusCode).toBe(401);
    expect(res.body).not.toContain('/share/');
  });

  it('still answers the same person\'s browser session', async () => {
    expect((await listAs(app, eli)).map((s) => s.id)).toEqual([token]);
  });
});
