import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { z } from 'zod';
import { API, note, type Page } from './api.ts';
import type { Fixture } from './fixtures.ts';

export type Case = { id: string; name: string; run: () => Promise<void> };

export function contentCases(a: API, f: Record<string, Fixture>): Case[] {
  const cases: Case[] = [];
  const test = (id: string, name: string, run: () => Promise<void>) => cases.push({ id, name, run });

  const done = async (fixture = f.single) => {
    const page = await a.upload(fixture);
    await a.completed(page, fixture);

    return page;
  };

  const noOld = async (page: Page) => {
    for (const word of [...f.single.words, ...f.single.numbers]) {
      await a.search(page.id, word, false);
      assert.ok(
        !JSON.stringify(await a.read(page.id))
          .toLowerCase()
          .includes(word),
        `old OCR text ${word} survived`,
      );
    }
  };

  // A second, fresh running job proves that the old worker has advanced past its completion.
  const drained = async () => {
    const fixture = { ...f.large, bytes: Buffer.concat([f.large.bytes, Buffer.from(`\n% barrier ${Date.now()}\n`)]) };
    const barrier = await a.upload(fixture);
    await a.wait(barrier.id, 'running');
    await a.completed(barrier, fixture);
  };

  test('O1', 'Scanned prose and table numbers reach REST and MCP search', async () => {
    const page = await done();

    for (const word of [...f.single.words, ...f.single.numbers]) await a.search(page.id, word, true);
  });
  test('O2', 'sotai_read_page returns done and all known words and numbers', async () => {
    await done();
  });
  test('O3', 'Text-layer PDF content reaches both searches', async () => {
    const page = await done(f.text);

    for (const word of [...f.text.words, ...f.text.numbers]) await a.search(page.id, word, true);
  });
  test('O4', 'All scanned pages retain their own text and numbered boundaries', async () => {
    const page = await done(f.multi);
    const text = z.string().parse((await a.read(page.id)).ocrText);
    const markers = [...text.matchAll(/^--- page (\d+) ---$/gm)];
    assert.equal(markers.length, f.multi.pages);

    for (let i = 0; i < markers.length; i++) {
      assert.equal(Number(markers[i][1]), i + 1);
      const section = text.slice(markers[i].index, markers[i + 1]?.index ?? text.length).toLowerCase();
      assert.ok(section.includes(f.multi.words[i]) && section.includes(f.multi.numbers[i]), `page ${i + 1} lost its own content`);
    }
  });
  test('O5', 'Pending/running is visible and cannot expose another page text', async () => {
    const control = await done(f.replacement);
    const page = await a.upload(f.large);
    const value = await a.read(page.id);
    assert.ok(['pending', 'running'].includes(a.status(value)), 'upload must answer before OCR completes');
    assert.ok(!JSON.stringify(value).toLowerCase().includes(f.replacement.words[0]), 'sotai_read_page contains another page text before completion');
    // Large contains saffron too, so query its unique number only before completion.
    const hits = await a.hits(f.replacement.numbers[0]);

    for (const list of hits) {
      assert.ok(list.some((hit) => hit.id === control.id));
      assert.ok(!list.some((hit) => hit.id === page.id));
    }

    await a.completed(page, f.large);
  });
  test('C1', 'Replace removes old OCR and publishes new OCR only at done', async () => {
    let page = await done();
    page = await a.upload(f.replacement, page);
    const deadline = Date.now() + 90_000;

    while (true) {
      const first = await a.read(page.id);
      const status = a.status(first);

      if (status === 'done') break;
      assert.notEqual(status, 'failed', 'replacement OCR failed');
      assert.equal(String(first.ocrText ?? ''), '', 'unfinished replacement exposed OCR text');
      const snapshots = [];

      for (const word of [...f.replacement.words, ...f.replacement.numbers]) snapshots.push(await a.hits(word));
      const after = a.status(await a.read(page.id));

      // Publication can commit between the first read and search. Judge only a still-unfinished interval.
      if (after !== 'done')
        for (const lists of snapshots) for (const hits of lists) assert.ok(!hits.some((hit) => hit.id === page.id), 'search published new text before done');
      assert.ok(Date.now() < deadline, 'replacement OCR timed out');
      await delay(50);
    }

    await a.completed(page, f.replacement);
    await noOld(page);

    for (const word of [...f.replacement.words, ...f.replacement.numbers]) await a.search(page.id, word, true);
  });
  test('C2', 'Replace during observed running fences out the old blob result', async () => {
    let page = await a.upload(f.large);
    await a.wait(page.id, 'running');
    page = await a.upload(f.text, page);
    await a.completed(page, f.text);
    await drained();
    await a.completed(page, f.text);

    for (const word of f.large.words) {
      await a.search(page.id, word, false);
      assert.ok(
        !String((await a.read(page.id)).ocrText)
          .toLowerCase()
          .includes(word),
      );
    }

    note('Old OCR running observed before replace; worker completion barrier passed before final stale-result assertions');
  });
  test('C3', 'Version restore reindexes the restored PDF text', async () => {
    let page = await done();
    const history = z.array(z.object({ rev: z.number() })).parse((await a.json(`/api/pages/${page.id}/history`)).history);
    assert.ok(history.length, 'uploaded PDF has a revision');
    const rev = history[0].rev;
    page = await a.upload(f.replacement, page);
    await a.completed(page, f.replacement);
    await a.json(`/api/pages/${page.id}/restore/${rev}`, 'POST', {});
    await a.completed(page, f.single);

    for (const word of f.single.words) await a.search(page.id, word, true);

    for (const word of f.replacement.words) {
      await a.search(page.id, word, false);
      assert.ok(!String((await a.read(page.id)).ocrText).includes(word));
    }

    await a.bytes(page, f.single);
  });
  test('C4', 'Trash during running prevents text writes; restore indexes the text', async () => {
    const page = await a.upload(f.large);
    const meta = await a.json(`/api/pages/${page.id}`);
    await a.wait(page.id, 'running');
    await a.json(`/api/pages/${page.id}`, 'DELETE');
    const rows = await a.db.query('SELECT to_jsonb(p) AS value FROM page_content p WHERE page_id=$1', [page.id]);
    const before = JSON.stringify(rows.rows);
    a.record({ kind: 'Postgres', stage: 'after-trash', page: page.id, rows: rows.rows });
    await drained();
    const after = await a.db.query('SELECT to_jsonb(p) AS value FROM page_content p WHERE page_id=$1', [page.id]);
    a.record({ kind: 'Postgres', stage: 'after-worker-barrier', page: page.id, rows: after.rows });
    assert.equal(JSON.stringify(after.rows), before, 'OCR wrote the trashed canonical row');

    for (const word of f.large.words) await a.search(page.id, word, false);
    assert.equal((await a.tool('sotai_read_page', { id: page.id })).isError, true, 'trashed page stays unreadable');

    // Discover derived records for evidence without freezing a private OCR table name.
    const tables = z
      .array(z.object({ tablename: z.string().regex(/^[a-z0-9_]+$/) }))
      .parse((await a.db.query("SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename ILIKE '%ocr%'")).rows);

    for (const { tablename } of tables) {
      const records = await a.db.query(`SELECT to_jsonb(t) AS value FROM "${tablename}" t WHERE to_jsonb(t)->>'page_id'=$1`, [page.id]);
      a.record({ kind: 'Postgres', table: tablename, page: page.id, rows: records.rows });

      for (const row of records.rows) {
        const text = JSON.stringify(row);

        for (const word of f.large.words) assert.ok(!text.toLowerCase().includes(word), 'OCR wrote text for a trashed page');
      }
    }

    const items = z.array(z.object({ id: z.string(), title: z.string() })).parse((await a.json('/api/trash')).items);
    const item = items.find((item) => item.title === meta.title);
    assert.ok(item, 'trash record exists');
    const restored = await a.json(`/api/trash/${item.id}/restore`, 'POST', {});
    const id = z.string().parse(restored.pageId);
    await a.completed({ ...page, id }, f.large);

    for (const word of f.large.words) await a.search(id, word, true);
  });
  test('C5', 'Replacing PDF with Office clears PDF search text', async () => {
    let page = await done();
    page = await a.upload(f.office, page);
    await noOld(page);
    await a.bytes(page, f.office);
  });
  test('C6', 'Equal blobs remain independently readable and searchable pages', async () => {
    const space = await a.space();
    const first = await a.upload(f.single, undefined, space);
    const second = await a.upload(f.single, undefined, space);
    assert.notEqual(first.id, second.id);

    for (const page of [first, second]) {
      await a.completed(page, f.single);

      for (const word of [...f.single.words, ...f.single.numbers]) await a.search(page.id, word, true);
    }

    await a.json(`/api/pages/${first.id}`, 'DELETE');
    await a.completed(second, f.single);
    await a.search(second.id, f.single.words[0], true);
    await a.search(first.id, f.single.words[0], false);
  });

  const hidden = async () => {
    const space = await a.space();
    await a.grant(space);
    const page = await a.upload(f.single, undefined, space);
    await a.completed(page, f.single);
    await a.search(page.id, f.single.words[0], true, a.viewer);
    assert.ok(!(await a.tool('sotai_read_page', { id: page.id }, a.viewer)).isError);
    await a.json(`/api/nodes/${page.id}/restriction`, 'PUT');

    return { space, page };
  };

  test('A1', 'Restricted OCR is absent from viewer searches and sotai_read_page', async () => {
    const { page } = await hidden();

    for (const word of [...f.single.words, ...f.single.numbers]) {
      await a.search(page.id, word, false, a.viewer);

      for (const hits of await a.hits(word, a.viewer)) assert.ok(!JSON.stringify(hits).toLowerCase().includes(word), 'search leaked an OCR snippet');
    }

    const read = await a.tool('sotai_read_page', { id: page.id }, a.viewer);
    assert.equal(read.isError, true);

    for (const word of f.single.words) assert.ok(!JSON.stringify(read).toLowerCase().includes(word));
    await a.completed(page, f.single);
    await a.search(page.id, f.single.words[0], true);
  });
  test('A2', 'Public site, unrelated share and unauthorized export omit restricted OCR', async () => {
    const { space, page } = await hidden();
    const open = await a.json('/api/pages', 'POST', { parent: space, title: 'Public control' });
    const openId = z.string().parse(open.id);
    await a.json(`/api/pages/${openId}`, 'PUT', { markdown: '# Public control\n\napricot\n' });
    const link = await a.json(`/api/nodes/${openId}/share-links`, 'POST', {});
    const token = z.string().parse(link.token);
    await a.json(`/api/nodes/${space}/publication`, 'PUT', {});
    const publicControl = await a.raw(`/api/public/spaces/${space}/pages/${openId}`);
    assert.equal(publicControl.status, 200);
    assert.match(publicControl.bytes.toString(), /apricot/);
    const shareControl = await a.raw(`/api/share/${token}`);
    assert.equal(shareControl.status, 200);
    assert.match(shareControl.bytes.toString(), /apricot/);
    const exportControl = await a.raw(`/api/pages/${openId}/export.md`, a.viewer);
    assert.equal(exportControl.status, 200);

    for (const [route, user] of [
      [`/api/public/spaces/${space}/pages/${page.id}`, undefined],
      [`/api/pages/${page.id}/file?share=${encodeURIComponent(token)}`, undefined],
      [`/api/pages/${page.id}/export.md`, a.viewer],
      [`/api/pages/${page.id}/export.pdf`, a.viewer],
      [`/api/admin/spaces/${space}/export.zip`, a.viewer],
    ] as const) {
      const response = await a.raw(route, user);
      assert.ok([401, 403, 404].includes(response.status), `restricted export/public/share returned ${response.status}`);

      for (const word of f.single.words) assert.ok(!response.bytes.toString().toLowerCase().includes(word));
    }

    const publicSearch = await a.raw(`/api/public/spaces/${space}/search?q=${f.single.words[0]}`);
    assert.equal(publicSearch.status, 200, 'public search observer must exist');
    assert.ok(!publicSearch.bytes.toString().includes(page.id));
  });
  test('D1', 'Process death during running resumes the durable job', async () => {
    const page = await a.upload(f.large);
    await a.wait(page.id, 'running');
    await a.stack.stop('SIGKILL');
    await a.stack.start();
    await a.reconnect();
    await a.completed(page, f.large);

    for (const word of f.large.words) await a.search(page.id, word, true);
  });

  for (const name of ['corrupt', 'encrypted', 'over-cap'])
    test('D2', `${name} ends failed, preserves bytes and permits a later job`, async () => {
      const page = await a.upload(f[name]);
      const value = await a.wait(page.id, 'failed');
      assert.ok(typeof value.ocrError === 'string' && value.ocrError.trim().length > 0, 'failed OCR must give ocrError');
      await a.json(`/api/pages/${page.id}`);
      await a.bytes(page, f[name]);
      const control = await done(f.text);
      await a.search(control.id, f.text.words[0], true);
      note(`Failure reason: ${value.ocrError}`);
    });
  test('D3', 'A read and save each finish within two seconds during running OCR', async () => {
    const space = await a.space();
    const doc = await a.json('/api/pages', 'POST', { parent: space, title: 'Latency control' });
    const id = z.string().parse(doc.id);
    const page = await a.upload(f.large);
    await a.wait(page.id, 'running');

    for (const method of ['GET', 'PUT']) {
      assert.equal(a.status(await a.read(page.id)), 'running', 'latency sample must begin during OCR');
      const start = performance.now();
      await a.json(`/api/pages/${id}`, method, method === 'PUT' ? { markdown: '# Responsive\n\nSaved during OCR\n' } : undefined);
      const elapsed = performance.now() - start;
      assert.ok(elapsed < 2000, `${method} took ${elapsed.toFixed(0)} ms`);
      note(`${method} normal page ${elapsed.toFixed(0)} ms during observed running OCR`);
    }

    assert.match(z.string().parse((await a.json(`/api/pages/${id}`)).markdown), /Saved during OCR/);
    await a.completed(page, f.large);
  });
  test('D4', 'Postgres outage during running retains the OCR job after recovery', async () => {
    const page = await a.upload(f.large);
    await a.wait(page.id, 'running');
    a.stack.postgres('stop');

    try {
      await delay(5000);
    } finally {
      a.stack.postgres('start');
    }

    // Connections can need recovery; use SELECT only, never create a job through SQL.
    const deadline = Date.now() + 30_000;

    while (true) {
      try {
        await a.db.query('SELECT 1');
        break;
      } catch {
        assert.ok(Date.now() < deadline, 'Postgres did not recover');
        await delay(200);
      }
    }

    await a.completed(page, f.large);

    for (const word of f.large.words) await a.search(page.id, word, true);
  });
  test('D5', 'Original bytes survive processing on all three routes and MinIO', async () => {
    const page = await a.upload(f.single);
    await a.bytes(page, f.single);
    // This control also runs on the pre-OCR baseline; post-processing evidence needs OCR.
    await a.completed(page, f.single);
    await a.bytes(page, f.single);
  });

  return cases;
}
