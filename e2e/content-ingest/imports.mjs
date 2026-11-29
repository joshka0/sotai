import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { file, tree, zip, PNG, PDF } from './fixtures.mjs';
import { Prerequisite, jobSchema, sha } from './api.mjs';

export function importCases(c, test) {
  const { api, stack } = c;
  let available;

  async function requireImport() {
    if (available === undefined) {
      const r = await api.start(c.admin, c.space, [file('probe.md', '# Probe\n')], { name: 'Prerequisite probe' });
      c.save('markdown-prerequisite.json', { status: r.status, text: r.text.slice(0, 400) });

      if (r.status === 404) available = false;
      else {
        assert.equal(r.status, 201, `valid Markdown prerequisite returned ${r.status}`);
        const j = await api.wait(c.admin, z.string().parse(JSON.parse(r.text).id));
        assert.equal(j.status, 'done');
        assert.equal(j.report.imported.length, 1);
        available = true;
      }
    }

    if (!available) throw new Prerequisite('POST /api/import/markdown is absent (404 for a valid folder); see markdown-prerequisite.json');
  }

  function add(id, covers, name, run) {
    test(id, covers, name, async () => {
      await requireImport();
      await run();
    });
  }

  const count = () => Number(stack.sql('SELECT count(*) FROM authorization_nodes'));

  async function failed(files, options = {}, accepted = [400, 413]) {
    const before = count();
    const scratch = stack.files();
    const r = await api.start(c.admin, c.space, files, options);
    let reason;

    if (r.status === 201) {
      const j = await api.wait(c.admin, z.string().parse(JSON.parse(r.text).id));
      assert.equal(j.status, 'error', 'unsafe manifest reached successful completion');
      assert.equal(j.report.imported.length, 0);
      assert.ok(j.reasonCode);
      reason = j.reasonCode;
    } else {
      assert.ok(accepted.includes(r.status), `invalid input returned ${r.status}`);
      reason = z.string().parse(JSON.parse(r.text).reasonCode);
    }

    assert.equal(reason, options.expectedReason ?? 'invalid_manifest', 'the intended input guard did not refuse the request');
    assert.equal(count(), before, 'failed preflight admitted a root/page');
    assert.deepEqual(stack.files(), scratch, 'failed preflight left scratch or published bytes');
    const memory = stack.memory();
    assert.match(memory, /oom_kill 0\b/);
    assert.equal((await api.raw('/api/health')).status, 200, 'parser killed the bounded app process');
    c.note({ status: r.status, reasonCode: reason, nodesBefore: before, nodesAfter: count(), memory });
  }

  add('I01', ['I01', 'I23', 'I25', 'I33', 'I35', 'R04', 'R08'], 'folder and zip preserve page links and exact binary bytes in Linux', async () => {
    const observations = [];

    for (const kind of ['folder', 'zip']) {
      const job = await api.import(c.admin, c.space, tree(), { kind, archive: zip(tree()), name: `Notebook ${kind}` });
      assert.equal(job.status, 'done');
      assert.equal(job.report.imported.length, 2);
      const pages = await api.imported(c.admin, job);
      const start = pages.find((p) => p.title === 'Start');
      const setup = pages.find((p) => p.title === 'Setup');
      assert.ok(start && setup);
      assert.ok(start.path.endsWith('/start.md'));
      assert.ok(setup.path.endsWith('/guides/setup.md'));
      assert.match(start.content, /guides\/setup\.md#details/);
      assert.match(setup.content, /\.\.\/start\.md/);

      for (const [bytes, name] of [
        [PNG, 'dot.png'],
        [PDF, 'sample.pdf'],
      ]) {
        const hash = sha(bytes);
        const ref = new RegExp(`/a/${hash}/[^)"\\s]+`).exec(start.content)?.[0];
        assert.ok(ref, `${name} has no correct hash reference`);
        const read = await api.raw(ref);
        assert.equal(read.status, 200);
        assert.deepEqual(read.bytes, bytes);
        assert.equal(read.headers.get('x-content-type-options'), 'nosniff');
      }

      assert.equal(Number(stack.sql('SELECT count(*) FROM page_ocr')), 0, 'attachments queued OCR');
      observations.push({ kind, titles: pages.map((p) => p.title).sort(), hashes: [sha(PNG), sha(PDF)], report: job.report });
    }

    assert.deepEqual(observations[0].titles, observations[1].titles);
    c.note(observations);
  });

  for (const [label, bad] of [
    ['parent', '../escape.md'],
    ['absolute', '/escape.md'],
    ['drive', 'C:/escape.md'],
    ['unc', '\\\\host\\share\\escape.md'],
    ['mixed', 'a\\..\\escape.md'],
    ['encoded', '%2e%2e%2fescape.md'],
    ['nul', 'bad\0name.md'],
  ])
    for (const kind of ['folder', 'zip'])
      add(`I03.${kind}.${label}`, ['I03', 'I10', 'J01'], `${kind} refuses original unsafe path ${label}`, () =>
        failed([file(bad, '# Escape')], { kind, archive: zip([file(bad, '# Escape')]), expectedReason: 'invalid_path' }),
      );
  add('I04', ['I04', 'J01'], 'zip refuses a symlink before content publication', () =>
    failed([], { kind: 'zip', archive: zip([file('link.md', '/etc/passwd')], { mode: 0o120777 }), expectedReason: 'invalid_archive' }),
  );

  for (const [label, names] of [
    ['duplicate', ['same.md', 'same.md']],
    ['case', ['Plan.md', 'plan.md']],
    ['nfc', ['café.md', 'cafe\u0301.md']],
    ['extension', ['plan.markdown', 'plan.md']],
    ['file-directory', ['a.md', 'a.md/child.md']],
    ['path-bytes', [`${'x'.repeat(1025)}.md`]],
    ['depth', [`${'a/'.repeat(33)}note.md`]],
  ])
    add(`I05.${label}`, ['I05', 'I06', 'J01'], `zip preflight refuses ${label} conflict`, () =>
      failed([], {
        kind: 'zip',
        archive: zip(names.map((n) => file(n, '# Note'))),
        expectedReason: ['path-bytes', 'depth'].includes(label) ? 'limit_exceeded' : 'path_collision',
      }),
    );
  add('I07.ratio', ['I07', 'I08'], 'observed expansion refuses a high-ratio archive', () =>
    failed([], {
      kind: 'zip',
      archive: zip([file('bomb.md', '# Bomb\n[Binary](large.bin)'), file('large.bin', Buffer.alloc(8 * 1024 * 1024, 0x61))], { deflate: true }),
      expectedReason: 'limit_exceeded',
    }),
  );
  add('I07.lie', ['I07', 'I08'], 'observed expansion refuses false uncompressed metadata', () =>
    failed([], {
      kind: 'zip',
      archive: zip([file('lie.bin', Buffer.alloc(2 * 1024 * 1024, 0x61))], { deflate: true, declaredSize: 1 }),
      expectedReason: 'invalid_archive',
    }),
  );
  add('I08.entries', ['I08'], '5001 empty entries exceed the inclusive 5000-entry bound', () =>
    failed([], { kind: 'zip', archive: zip(Array.from({ length: 5001 }, (_, i) => file(`entry-${i}.txt`, ''))), expectedReason: 'limit_exceeded' }),
  );
  add('I08.nested', ['I08', 'I15'], 'an unreferenced nested archive is skipped without recursive parsing', async () => {
    const job = await api.import(c.admin, c.space, [file('ok.md', '# Safe'), file('nested.zip', zip([file('../escape.md', '# Escape')]))]);
    assert.equal(job.report.imported.length, 1);
    assert.ok(job.report.skipped.some((s) => s.reasonCode === 'unreferenced_file'));
  });

  for (const [label, bytes] of [
    ['corrupt', Buffer.from('not a zip')],
    ['truncated', zip(tree()).subarray(0, -12)],
    ['encrypted', zip(tree(), { flags: 1 })],
    ['compression', zip(tree(), { method: 99 })],
    [
      'crc',
      (() => {
        const b = zip(tree());
        b[40] ^= 0xff;

        return b;
      })(),
    ],
  ])
    add(`I09.${label}`, ['I09', 'J01', 'J19'], `zip rejects ${label} with no tree or scratch`, () =>
      failed([], { kind: 'zip', archive: bytes, expectedReason: 'invalid_archive' }),
    );
  add('I11.size', ['I11'], 'folder rejects a manifest size that differs from received bytes', () =>
    failed([file('one.md', '# One')], { manifestPatch: { files: [{ path: 'one.md', field: 'file0', size: 1 }] } }),
  );
  add('I11.missing', ['I11'], 'folder rejects a missing indexed part', () =>
    failed([], { manifestPatch: { files: [{ path: 'one.md', field: 'file0', size: 5 }] } }),
  );
  add('I11.duplicate', ['I11'], 'folder rejects duplicate manifest fields', () => failed([file('one.md', '# One')], { extra: [['manifest', '{}']] }));
  add('I13', ['I13', 'I14', 'I15', 'A15', 'A24', 'R03'], 'reserved, specialized and unreferenced files stay out of the imported tree', async () => {
    const skipped = [
      '.agent/rules.md',
      '_templates/note.md',
      '.folio/config.md',
      '.obsidian/note.md',
      '.git/config',
      '.hidden.md',
      '__MACOSX/a.md',
      'data.table.md',
      'form.form.md',
      'view.base',
      'board.canvas',
      'unused.bin',
    ];

    const j = await api.import(c.admin, c.space, [
      file('keep.md', '# Keep\nContent is data.'),
      ...skipped.map((n) => file(n, '# Do not install instructions')),
    ]);

    assert.equal(j.report.imported.length, 1);
    assert.equal(j.report.skipped.length, skipped.length);
    assert.ok(j.report.skipped.every((s) => s.reasonCode && s.reason));
    c.note(j.report);
  });
  add('I16', ['I16', 'I17', 'I18'], 'UTF-8, line endings, title precedence and ordinary index pages survive', async () => {
    const j = await api.import(c.admin, c.space, [
      file('bom.MD', '\ufeff---\ntitle: Foreign\n---\n# Heading\r\n\rBody\r'),
      file('front.markdown', '---\ntitle: From YAML\n---\nBody'),
      file('stem.md', '```md\n# Fenced\n```'),
      file('guides/index.md', '# Index'),
      file('guides/README.md', '# Readme'),
      file('plan.md', '# Plan'),
      file('plan/child.md', '# Child'),
    ]);

    assert.equal(j.report.imported.length, 7);
    const pages = await api.imported(c.admin, j);
    assert.deepEqual(pages.map((p) => p.title).sort(), ['Child', 'From YAML', 'Heading', 'Index', 'Plan', 'Readme', 'stem'].sort());
    assert.ok(pages.every((p) => !p.content.includes('\r')));
    assert.ok(pages.some((p) => p.path.endsWith('/guides/index.md')));
    const front = pages.find((p) => p.title === 'From YAML');
    const raw = stack.sql(`SELECT body FROM page_content WHERE page_id='${front.id}'`);
    assert.match(raw, /^---\n[\s\S]*?\n---\n+# From YAML/m);
    assert.ok(pages.find((p) => p.title === 'stem').content.includes('```md\n# Fenced\n```'));
  });
  add('I16.invalid', ['I16', 'J02', 'J20'], 'invalid UTF-8 and binary Markdown fail independently', async () => {
    const j = await api.import(c.admin, c.space, [file('ok.md', '# Fine'), file('bad.md', Buffer.from([0xff, 0xfe, 0])), file('binary.md', PNG)]);
    assert.equal(j.status, 'done');
    assert.equal(j.report.imported.length, 1);
    assert.equal(j.report.failed.length, 2);
  });

  for (const [label, yaml] of [
    ['tag', 'x: !!js/function function(){}'],
    ['duplicate', 'x: one\nx: two'],
    ['malformed', 'title: ['],
    ['depth', `x: ${'['.repeat(100)}0${']'.repeat(100)}`],
  ])
    add(`I20.${label}`, ['I20', 'I21', 'J02'], `unsafe YAML ${label} fails its page and keeps an independent page`, async () => {
      const j = await api.import(c.admin, c.space, [file('bad.md', `---\n${yaml}\n---\n# Bad`), file('ok.md', '# Fine')]);
      assert.equal(j.report.imported.length, 1);
      assert.equal(j.report.failed.length, 1);
      assert.ok(j.report.failed[0].reasonCode);
    });
  add('I22', ['I22', 'A16', 'I21'], 'foreign id and authority keys cannot adopt identity or policy', async () => {
    const j = await api.import(c.admin, c.space, [
      file('meta.md', `---\nid: ${c.page.id}\nforeign-key: keep-me\nowner: other-person\npublic: true\ngrants: [everyone]\n---\n# Metadata`),
    ]);

    assert.equal(j.report.imported.length, 1);
    const [p] = await api.imported(c.admin, j);
    const raw = stack.sql(`SELECT body FROM page_content WHERE page_id='${p.id}'`);
    assert.notEqual(p.id, c.page.id);
    assert.ok(raw.includes('foreign-key: keep-me'));
    assert.ok(!raw.includes(`id: ${c.page.id}`));
    assert.ok(j.warnings.length > 0);
    assert.equal((await api.raw(`/api/pages/${p.id}`)).status, 401);
  });
  add('I19', ['I19', 'J08'], 'repeated manual import creates a fresh root and preserves previous pages and home', async () => {
    const home = stack.sql(`SELECT body FROM page_content WHERE page_id='${c.homeId}'`);
    const first = await api.import(c.admin, c.space, tree(), { name: 'Occupied' });
    const before = await api.imported(c.admin, first);
    const second = await api.import(c.admin, c.space, tree(), { name: 'Occupied' });
    const after = await api.imported(c.admin, second);
    assert.ok(after.every((p) => before.every((q) => q.id !== p.id && q.path !== p.path)));

    for (const p of before) assert.equal((await api.page(c.admin, p.id)).content, p.content);
    assert.equal(stack.sql(`SELECT body FROM page_content WHERE page_id='${c.homeId}'`), home);
  });
  add('J06', ['J06', 'J07'], 'actor-bound start retry recovers one job and one import root', async () => {
    const retryKey = randomUUID();
    const files = [file('retry.md', '# Retry')];
    const first = await api.start(c.admin, c.space, files, { retryKey });
    const repeat = await api.start(c.admin, c.space, files, { retryKey });
    assert.equal(first.status, 201);
    assert.equal(repeat.status, 201);
    assert.equal(JSON.parse(first.text).id, JSON.parse(repeat.text).id);
    const j = await api.wait(c.admin, JSON.parse(first.text).id);
    assert.equal(j.report.imported.length, 1);
  });
  c.requireImport = requireImport;
  c.rejectImport = failed;
}
