/**
 * G01: a tree-mode attachment name is allocated with work that does not grow
 * with the number of names already taken (`image.png`, `image-2.png`, ...).
 * Real PG; the statements of one publication are counted.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const count = vi.hoisted(() => ({ on: false, statements: 0 }));

vi.mock('./db/pool.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./db/pool.js')>();

  const counted = <F extends (...args: never[]) => unknown>(fn: F) =>
    ((...args: Parameters<F>) => {
      if (count.on) count.statements++;

      return fn(...args);
    }) as F;

  return { ...actual, query: counted(actual.query), queryOne: counted(actual.queryOne) };
});

const { setUpTestSchema, deleteTestSpace } = await import('./db/testSchema.js');

const fixture = await import('./fixture.js');

const store = await import('./authorization/store.js');

const { query } = await import('./db/pool.js');

const { prepareAsset, assetMetadata, publishAssetMetadata } = await import('./assetPublish.js');

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

describe('tree-mode attachment names', () => {
  let teardown: () => Promise<void>;
  let space: string;
  beforeAll(async () => {
    teardown = await setUpTestSchema();
    const user = await fixture.createUser({ email: `names-${Date.now()}@test.local`, name: 'Names', isAdmin: false });
    space = (await fixture.createSpace(`Names ${Date.now()}`, user.id)).slug;
  }, 30_000);
  afterAll(async () => {
    await deleteTestSpace(space).catch(() => {});
    await teardown();
  });

  const publish = async (salt: string) => {
    const asset = assetMetadata(prepareAsset(Buffer.concat([PNG, Buffer.from(salt)]), 'image.png'));
    count.statements = 0;
    count.on = true;

    try {
      return { result: await store.transaction(() => publishAssetMetadata({ space, asset, mode: 'repo', createdBy: null })), statements: count.statements };
    } finally {
      count.on = false;
    }
  };

  it('takes as many statements with 40 names taken as with none', async () => {
    const first = await publish('first');
    expect(first.result.path).toBe('assets/image.png');

    for (let n = 2; n <= 40; n++)
      await query('INSERT INTO space_files (space_slug,path,size,mtime,sha256) VALUES ($1,$2,1,now(),$3)', [
        space,
        `assets/image-${n}.png`,
        String(n).padStart(64, '0'),
      ]);
    const later = await publish('later');
    expect(later.result.path).toBe('assets/image-41.png');
    expect(later.statements).toBe(first.statements);
  });
});
