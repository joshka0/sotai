/**
 * Completion of an MCP transfer against concurrent work. Real PG.
 * R08: an asset-mode change waits for a publication that is in its store
 * write, so the mode that completion checked is the mode it publishes in.
 * R09: when the permit connection is lost while completion waits on a query
 * before its store write, no reference keeps the assembled bytes alive.
 * F03: the same holds after the store write, while the metadata SQL waits.
 */
import { createHash, randomBytes } from 'node:crypto';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { User } from '../../shared/contracts.js';

const gate = vi.hoisted(() => {
  const make = () => {
    let open!: () => void;

    const opened = new Promise<void>((resolve) => {
      open = resolve;
    });

    return { armed: false, entered: false, opened, open };
  };

  return { make, store: make(), info: make(), sql: make(), assembled: null as WeakRef<object> | null, assembledBytes: null as WeakRef<object> | null };
});

vi.mock('../assets.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../assets.js')>();

  return {
    ...actual,
    storeBlob: async (...args: Parameters<typeof actual.storeBlob>) => {
      if (gate.store.armed) {
        gate.store.entered = true;
        await gate.store.opened;
      }

      return actual.storeBlob(...args);
    },
  };
});

vi.mock('../storage.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../storage.js')>();

  return {
    ...actual,
    getSpaceInfo: async (...args: Parameters<typeof actual.getSpaceInfo>) => {
      if (gate.info.armed) {
        gate.info.entered = true;
        await gate.info.opened;
      }

      return actual.getSpaceInfo(...args);
    },
  };
});

vi.mock('../assetPublish.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../assetPublish.js')>();

  return {
    ...actual,
    prepareAsset: (...args: Parameters<typeof actual.prepareAsset>) => {
      const asset = actual.prepareAsset(...args);
      gate.assembled = new WeakRef(asset);
      gate.assembledBytes = new WeakRef(asset.bytes);

      return asset;
    },
  };
});

vi.mock('../db/pool.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../db/pool.js')>();

  return {
    ...actual,
    query: async (...args: Parameters<typeof actual.query>) => {
      if (gate.sql.armed && args[0].startsWith('INSERT INTO assets')) {
        gate.sql.entered = true;
        await gate.sql.opened;
      }

      return actual.query(...args);
    },
  };
});

const { setUpTestSchema, deleteTestSpace } = await import('../db/testSchema.js');

const fixture = await import('../fixture.js');

const { getPool } = await import('../db/pool.js');

const { setSpaceAssetMode } = await import('../content/assetFiles.js');

const { beginUpload, writeChunk } = await import('./operations.js');

const { completeUpload } = await import('./complete.js');

const { TRANSFER_UPLOAD_PERMIT_NAMESPACE } = await import('./limits.js');

type Caller = import('./session.js').TransferCaller;

setFlagsFromString('--expose_gc');

const gc = runInNewContext('gc') as () => void;

const until = async (check: () => boolean | Promise<boolean>) => {
  for (let i = 0; i < 250 && !(await check()); i++) await new Promise((resolve) => setTimeout(resolve, 20));
};

describe('transfer completion against concurrent work', () => {
  let teardown: () => Promise<void>;
  let user: User;
  let caller: Caller;
  const spaces: string[] = [];

  async function readyUpload() {
    const space = (await fixture.createSpace(`Transfer order ${Date.now()}`, user.id)).slug;
    spaces.push(space);
    await fixture.setMembership(space, user.id, 'admin');
    const page = await fixture.createPage({ space, parentPath: '', title: `Target ${randomBytes(4).toString('hex')}`, kind: 'doc' });
    const bytes = randomBytes(4096);

    const begun = await beginUpload(caller, {
      space,
      pageId: page.id,
      filename: 'data.bin',
      size: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex'),
      retryKey: randomBytes(24).toString('base64url'),
    });

    const uploadId = begun.uploadId as string;
    await writeChunk(caller, uploadId, 0, bytes.toString('base64'));

    return { space, uploadId };
  }

  beforeAll(async () => {
    teardown = await setUpTestSchema();
    user = await fixture.createUser({ email: `transfer-order-${Date.now()}@test.local`, name: 'Transfer', isAdmin: false });
    const { createPersonalToken } = await import('../auth/tokens.js');
    const token = await createPersonalToken(user.id, 'transfer order', ['read', 'write']);
    caller = {
      kind: 'personalToken',
      id: token.id,
      reauthenticate: async () => ({ user, kind: 'personalToken', scopes: ['read', 'write'], credentialId: token.id }),
      revalidate: async () => true,
    };
  }, 30_000);
  afterAll(async () => {
    await Promise.all(spaces.map((s) => deleteTestSpace(s).catch(() => {})));
    await teardown();
  });

  it('orders an asset-mode change after a publication in its store write (R08)', async () => {
    const { space, uploadId } = await readyUpload();
    gate.store = { ...gate.make(), armed: true };
    const completion = completeUpload(caller, uploadId);
    await until(() => gate.store.entered);
    expect(gate.store.entered).toBe(true);

    const change = setSpaceAssetMode(space, 'repo').then(() => 'changed');
    const early = await Promise.race([change, new Promise((resolve) => setTimeout(() => resolve('waiting'), 500))]);
    gate.store.open();
    expect(early).toBe('waiting');
    expect(await completion).toMatchObject({ state: 'complete', asset: { url: expect.stringMatching(/^\/a\//) } });
    expect(await change).toBe('changed');
  });

  it('drops the assembled bytes when the permit is lost before the store write (R09)', async () => {
    const { uploadId } = await readyUpload();
    gate.store = gate.make();
    gate.info = { ...gate.make(), armed: true };
    const completion = completeUpload(caller, uploadId).catch((error: unknown) => error);
    await until(() => gate.info.entered);
    expect(gate.info.entered).toBe(true);

    const holder = await getPool().query<{ pid: number }>(
      `SELECT pid FROM pg_locks WHERE locktype = 'advisory' AND classid = $1 AND objid = hashtext($2)::oid AND objsubid = 2 AND granted`,
      [TRANSFER_UPLOAD_PERMIT_NAMESPACE, uploadId],
    );

    await getPool().query('SELECT pg_terminate_backend($1)', [holder.rows[0].pid]);
    await until(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      gc();

      return gate.assembled?.deref() === undefined;
    });
    const released = gate.assembled?.deref() === undefined;
    gate.info.open();
    expect(released).toBe(true);
    expect(await completion).toMatchObject({ code: 'upload_busy' });
  }, 20_000);

  it('drops the assembled bytes when the permit is lost while metadata SQL waits after the store write (F03)', async () => {
    const { uploadId } = await readyUpload();
    gate.store = gate.make();
    gate.info = gate.make();
    gate.sql = { ...gate.make(), armed: true };
    const completion = completeUpload(caller, uploadId).catch((error: unknown) => error);
    await until(() => gate.sql.entered);
    expect(gate.sql.entered).toBe(true);

    const holder = await getPool().query<{ pid: number }>(
      `SELECT pid FROM pg_locks WHERE locktype = 'advisory' AND classid = $1 AND objid = hashtext($2)::oid AND objsubid = 2 AND granted`,
      [TRANSFER_UPLOAD_PERMIT_NAMESPACE, uploadId],
    );

    await getPool().query('SELECT pg_terminate_backend($1)', [holder.rows[0].pid]);
    await until(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      gc();

      return gate.assembled?.deref() === undefined && gate.assembledBytes?.deref() === undefined;
    });
    const released = gate.assembled?.deref() === undefined && gate.assembledBytes?.deref() === undefined;
    gate.sql.open();
    expect(released).toBe(true);
    expect(await completion).toMatchObject({ code: 'upload_busy' });
  }, 20_000);
});
