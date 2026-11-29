// Lifecycle cases of private artifact bytes (migration 078/079, interface note "Private store and
// deletion" and "Restored history"). They drive the real routes and read the gate's own
// disposable database. Titles start with LC. Needs AP_DATABASE_URL.
import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { adminSession, call, newSpace, sharedSpace, uploadArtifact, type Admin } from './appInterface.ts';
import { db, endDb, rows } from './db.ts';
import { proxyBase } from './env.ts';

// The space id the API returns is its slug.
const sharedSpaceInfo = async (admin: Admin) => {
  const id = await sharedSpace(admin);

  return { id, slug: id };
};

test.afterAll(async () => {
  await endDb();
});

const html = (tag: string) => `<!doctype html><html><body><p>${tag}-${randomUUID()}</p></body></html>`;

const blob = async (sha: string) => Number((await rows('SELECT count(*)::int AS n FROM html_artifact_blobs WHERE sha256=$1', [sha]))[0].n);

const refs = async (sha: string) =>
  Number(
    (
      await rows(
        `SELECT ((SELECT count(*) FROM page_content WHERE artifact_sha256=$1)+(SELECT count(*) FROM page_versions WHERE artifact_sha256=$1))::int AS n`,
        [sha],
      )
    )[0].n,
  );

const versions = (id: string) =>
  rows<{ rev: number; created_at: Date }>('SELECT rev::int AS rev, created_at FROM page_versions WHERE page_id=$1 ORDER BY rev DESC', [id]);

async function trashItem(admin: Admin, space: string, pageId: string): Promise<string> {
  const list = await call(admin, 'GET', `/api/trash?space=${encodeURIComponent(space)}`);
  const items: any[] = Array.isArray(list.body) ? list.body : (list.body?.items ?? []);
  const item = items.find((i) => i.pageId === pageId || i.page_id === pageId || i.id === pageId);

  if (!item) throw new Error(`no trash item for ${pageId}: ${list.status} ${list.text}`);

  return item.id ?? item.trashId;
}

const ok = (r: { status: number; text: string }, label: string) => expect(r.status, `${label}: ${r.text}`).toBeLessThan(300);

const serves = async (admin: Admin, id: string, text: string) => {
  const r = await fetch(`${proxyBase}/a/${id}`, { headers: { cookie: admin.cookie } });

  return r.status === 200 && (await r.text()).includes(text);
};

test('[LC1] trashing keeps the private bytes; a permanent purge removes them with every reference', async () => {
  const admin = await adminSession();
  const space = await sharedSpaceInfo(admin);
  const body = html('lc1');
  const page = await uploadArtifact(admin, space.id, body);
  expect(await blob(page.sha), 'harness: the upload must store private bytes').toBe(1);
  ok(await call(admin, 'DELETE', `/api/pages/${page.id}`), 'delete page');
  expect(await blob(page.sha), 'trash must keep the bytes it can restore').toBe(1);
  ok(await call(admin, 'DELETE', `/api/trash/${await trashItem(admin, space.slug, page.id)}`), 'purge');
  expect(await blob(page.sha), 'blob row after purge').toBe(0);
  expect(await refs(page.sha), 'references after purge').toBe(0);
  expect((await versions(page.id)).length, 'page_versions rows after purge').toBe(0);
});

test('[LC2] deleting and purging a space leaves no private bytes of its artifacts', async () => {
  const admin = await adminSession();
  const space = await newSpace(admin, 'LC2');
  const [a, b] = [await uploadArtifact(admin, space.id, html('lc2a')), await uploadArtifact(admin, space.id, html('lc2b'))];
  const del = await call(admin, 'DELETE', `/api/nodes/${space.slug}`);
  ok(del, 'delete space');
  const list = await call(admin, 'GET', '/api/trash');
  const items: any[] = Array.isArray(list.body) ? list.body : (list.body?.items ?? []);
  const item = items.find((i) => i.kind === 'space' && (JSON.stringify(i).includes(space.slug) || JSON.stringify(i).includes(space.id)));

  if (!item) throw new Error(`no space trash item: ${list.status} ${list.text}`);
  ok(await call(admin, 'DELETE', `/api/trash/${item.id}`), 'purge space');

  for (const p of [a, b]) {
    expect(await blob(p.sha), `blob of ${p.id} after space purge`).toBe(0);
    expect((await versions(p.id)).length, `page_versions of ${p.id}`).toBe(0);
  }
});

test('[LC3] bytes stay while another page or a version still references the hash', async () => {
  const admin = await adminSession();
  const space = await sharedSpaceInfo(admin);
  const shared = html('lc3-shared');
  const p = await uploadArtifact(admin, space.id, shared, { name: 'p.html' });
  const q = await uploadArtifact(admin, space.id, shared, { name: 'q.html' });
  expect(q.sha).toBe(p.sha);
  // P moves on to other bytes: the shared hash is now referenced by P's version only, and by Q.
  await uploadArtifact(admin, space.id, html('lc3-new'), { replace: p.id });
  ok(await call(admin, 'DELETE', `/api/pages/${q.id}`), 'delete Q');
  ok(await call(admin, 'DELETE', `/api/trash/${await trashItem(admin, space.slug, q.id)}`), 'purge Q');
  expect(await blob(p.sha), 'a version of P still references the hash').toBe(1);
  expect(await refs(p.sha), "P's version reference").toBeGreaterThan(0);
  const old = await (await fetch(`${proxyBase}/a/${p.id}?rev=${(await versions(p.id)).at(-1)!.rev}&download=1`, { headers: { cookie: admin.cookie } })).text();
  expect(old, 'harness: the old version must still download').toContain('lc3-shared');
  // Purging P removes the last reference.
  ok(await call(admin, 'DELETE', `/api/pages/${p.id}`), 'delete P');
  ok(await call(admin, 'DELETE', `/api/trash/${await trashItem(admin, space.slug, p.id)}`), 'purge P');
  expect(await blob(p.sha), 'blob after the last reference went').toBe(0);
});

test('[LC5] duplicate, trash, restore, delete and purge leave no blob and no version row behind', async () => {
  const admin = await adminSession();
  const space = await sharedSpaceInfo(admin);
  const body = html('lc5');
  const a = await uploadArtifact(admin, space.id, body);
  const dup = await call(admin, 'POST', `/api/pages/${a.id}/duplicate`, {});
  ok(dup, 'duplicate');
  const d = dup.body?.id ?? dup.body?.pageId;
  expect(typeof d, `duplicate must return the copied page id: ${dup.text}`).toBe('string');
  expect(await refs(a.sha), 'harness: the copy references the same bytes').toBeGreaterThanOrEqual(2);
  ok(await call(admin, 'DELETE', `/api/pages/${d}`), 'trash the copy');
  const restored = await call(admin, 'POST', `/api/trash/${await trashItem(admin, space.slug, d)}/restore`);
  ok(restored, 'restore');
  const d2: string = restored.body.pageId;
  expect(d2, 'restore returns the new id').toBeTruthy();
  expect(await serves(admin, d2, 'lc5'), 'the restored copy serves its bytes').toBe(true);
  ok(await call(admin, 'DELETE', `/api/pages/${d2}`), 'delete the restored copy');
  ok(await call(admin, 'DELETE', `/api/trash/${await trashItem(admin, space.slug, d2)}`), 'purge the copy');

  for (const id of [d, d2]) expect((await versions(id)).length, `page_versions left for the copy ${id}`).toBe(0);
  expect(await blob(a.sha), 'the original still holds the bytes').toBe(1);
  expect(await serves(admin, a.id, 'lc5'), 'the original still serves').toBe(true);
  ok(await call(admin, 'DELETE', `/api/pages/${a.id}`), 'delete the original');
  ok(await call(admin, 'DELETE', `/api/trash/${await trashItem(admin, space.slug, a.id)}`), 'purge the original');
  expect(await blob(a.sha), 'blob row after the last purge').toBe(0);

  for (const id of [a.id, d, d2]) expect((await versions(id)).length, `page_versions left for ${id}`).toBe(0);
});

test('[LC6] after trash and restore the restored page lists every earlier version, in order (restore keeps history, 2026-11-14)', async () => {
  const admin = await adminSession();
  const space = await sharedSpaceInfo(admin);
  const page = await uploadArtifact(admin, space.id, html('lc6-1'));
  await uploadArtifact(admin, space.id, html('lc6-2'), { replace: page.id });
  await uploadArtifact(admin, space.id, html('lc6-3'), { replace: page.id });
  const earlier = await versions(page.id);
  expect(earlier.length, 'harness: the page needs several versions before it is trashed').toBeGreaterThan(2);
  ok(await call(admin, 'DELETE', `/api/pages/${page.id}`), 'trash');
  const restored = await call(admin, 'POST', `/api/trash/${await trashItem(admin, space.slug, page.id)}/restore`);
  ok(restored, 'restore');
  const now = await versions(restored.body.pageId);
  const top = earlier[0].rev;
  // Trash and restore each commit one revision of their own, so the restored page has those two on top of every earlier version.
  expect(
    now.map((v) => v.rev),
    'revisions of the restored page',
  ).toEqual([top + 2, top + 1, ...earlier.map((v) => v.rev)]);
  expect(
    now.slice(2).map((v) => v.created_at.toISOString()),
    'earlier versions keep their creation time',
  ).toEqual(earlier.map((v) => v.created_at.toISOString()));

  if (restored.body.pageId !== page.id) expect((await versions(page.id)).length, 'versions left under the old id').toBe(0);
});

test('[LC4] one transaction removes the last reference to a hash while another adds a reference: no reference points to a missing blob and both commit, in randomized order', async () => {
  const admin = await adminSession();
  const space = await sharedSpaceInfo(admin);
  const runs = Number(process.env.AP_RACE_RUNS ?? 40);
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const failures: string[] = [];

  for (let i = 0; i < runs; i++) {
    const body1 = html(`lc4-a-${i}`);
    const p1 = await uploadArtifact(admin, space.id, body1);
    const p2 = await uploadArtifact(admin, space.id, html(`lc4-b-${i}`));
    const seed = Math.floor(Math.random() * 1e9);
    const jitter = () => Math.floor(Math.random() * 25);

    const remover = async () => {
      const c = await db().connect();

      try {
        await c.query('BEGIN');
        await sleep(jitter());
        await c.query('DELETE FROM page_content WHERE page_id=$1', [p1.id]);
        await sleep(jitter());
        await c.query('COMMIT');
      } catch (e: any) {
        await c.query('ROLLBACK').catch(() => {});
        throw e;
      } finally {
        c.release();
      }
    };

    const adder = async () => {
      const c = await db().connect();

      try {
        await c.query('BEGIN');
        await sleep(jitter());
        // A writer holds the blob row lock from its upsert until its reference commits.
        await c.query('INSERT INTO html_artifact_blobs (sha256, bytes) VALUES ($1, $2) ON CONFLICT (sha256) DO UPDATE SET sha256=EXCLUDED.sha256', [
          p1.sha,
          Buffer.from(body1),
        ]);
        await sleep(jitter());
        await c.query('UPDATE page_content SET artifact_sha256=$1 WHERE page_id=$2', [p1.sha, p2.id]);
        await sleep(jitter());
        await c.query('COMMIT');
      } catch (e: any) {
        await c.query('ROLLBACK').catch(() => {});
        throw e;
      } finally {
        c.release();
      }
    };

    const order = Math.random() < 0.5 ? [remover, adder] : [adder, remover];

    const settled = await Promise.allSettled(
      order.map(async (f, k) => {
        await sleep(k * jitter());

        return f();
      }),
    );

    for (const s of settled) if (s.status === 'rejected') failures.push(`run ${i} (seed ${seed}): ${String(s.reason?.message ?? s.reason).slice(0, 140)}`);

    const dangling =
      await rows(`SELECT 'content' AS t, page_id FROM page_content c WHERE artifact_sha256 IS NOT NULL AND NOT EXISTS (SELECT 1 FROM html_artifact_blobs b WHERE b.sha256=c.artifact_sha256)
      UNION ALL SELECT 'version', page_id FROM page_versions v WHERE artifact_sha256 IS NOT NULL AND NOT EXISTS (SELECT 1 FROM html_artifact_blobs b WHERE b.sha256=v.artifact_sha256)`);

    if (dangling.length) failures.push(`run ${i} (seed ${seed}): references to a missing blob ${JSON.stringify(dangling)}`);

    if (settled.every((s) => s.status === 'fulfilled') && (await blob(p1.sha)) !== 1)
      failures.push(`run ${i} (seed ${seed}): the added reference lost its blob`);
  }

  expect(failures, `${runs} randomized runs`).toEqual([]);
});
