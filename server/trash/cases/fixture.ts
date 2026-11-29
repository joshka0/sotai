/**
 * Trash round — server/trash/service.ts (+ the deletePage hook in
 * server/storage.ts), tested directly against a real PG test schema and the
 * real filesystem, same pattern as server/access/routes.test.ts (no HTTP
 * harness in this codebase — the exported functions carry the authorization
 * themselves).
 *
 * These tests exercise the REAL data/.trash directory (deletePage's own
 * target), so every space they create carries a unique run prefix and the
 * afterAll sweep removes exactly those stamp directories whose contents
 * belong to this run's spaces — pre-existing trash content on the machine
 * is never touched (repo rule: agents must not disturb the owner's data).
 */
import { afterAll, beforeAll } from "vitest";
import * as path from "node:path";
import { setUpTestSchema, deleteTestSpace } from "../../db/testSchema.js";
import * as storage from "../../fixture.js";
import * as authStore from "../../fixture.js";
import { queryOne } from "../../db/pool.js";
import type { User } from "../../../shared/contracts.js";
import { type TrashRow } from "../service.js";


export const RUN = `trash-svc-${Date.now().toString(36)}`;

export const createdSlugs = new Set<string>();

export let spaceCreator: User;


export async function makeSpace(name: string) {
  const info = await storage.createSpace(`${RUN} ${name}`, spaceCreator.id);
  createdSlugs.add(info.slug);

  return info;
}


export async function rowForPage(pageId: string): Promise<TrashRow | undefined> {
  return queryOne<TrashRow>('SELECT * FROM trash_items WHERE page_id = $1', [pageId]);
}


  export let teardownSchema: () => Promise<void>;

  export let admin: User;


export function registerFixture():void {


  beforeAll(async () => {
    teardownSchema = await setUpTestSchema();
    admin = await authStore.createUser({ email: `${RUN}-admin@t.local`, name: 'Instance Admin', isAdmin: true });
    spaceCreator = admin;
  });


  afterAll(async () => {
    for (const slug of createdSlugs) await deleteTestSpace(slug);
    await teardownSchema();
  });
}
