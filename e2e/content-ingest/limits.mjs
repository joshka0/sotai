import assert from 'node:assert/strict';
import { file, zip } from './fixtures.mjs';

export function limitCases(c, test) {
  const add = (id, covers, name, run) => test(id, covers, name, async () => { await c.requireImport(); await run(); });

  for (const kind of ['folder', 'zip']) add(`I06.limit.${kind}`, ['I06'], `${kind} accepts 32 path components and rejects 33`, async () => {
    const name = `${'dir/'.repeat(31)}last.md`; const files = [file(name, '# Deep')];
    const j = await c.api.import(c.admin, c.space, files, { kind, archive: zip(files) }); assert.equal(j.report.imported.length, 1);
    const tooDeep = [file(`${'dir/'.repeat(32)}last.md`, '# Deep')];
    await c.rejectImport(tooDeep, { kind, archive: zip(tooDeep), expectedReason: 'limit_exceeded' });
  });
  add('I08.pages', ['I07', 'I08'], '2001 Markdown pages exceed the inclusive 2000-page manifest bound', () => c.rejectImport([], {
    kind: 'zip', archive: zip(Array.from({ length: 2001 }, (_, i) => file(`page-${i}.md`, `# Page ${i}`))), expectedReason: 'limit_exceeded',
  }));
  add('I16.limit', ['I16', 'I36'], 'one Markdown file accepts 1 MiB and fails a page one byte above it', async () => {
    const size = 1024 * 1024; const head = '# Large\n';
    const j = await c.api.import(c.admin, c.space, [file('at.md', head + 'a'.repeat(size - head.length)), file('over.md', head + 'a'.repeat(size - head.length + 1)), file('fine.md', '# Fine')]);
    assert.equal(j.report.imported.length, 2); assert.equal(j.report.failed.length, 1);
    assert.equal(j.report.failed[0].reasonCode, 'limit_exceeded');
  });
  add('I07.transfer', ['I07'], 'compressed zip bytes above 50 MiB fail before publication', async () => {
    const bytes = zip([file('unused.bin', Buffer.alloc(50 * 1024 * 1024, 0x61))]);
    await c.rejectImport([], { kind: 'zip', archive: bytes, expectedReason: 'limit_exceeded' }, [413]);
  });
  add('I07.aggregate', ['I07', 'I08'], 'observed folder bytes above 250 MiB fail before publication', async () => {
    const chunk = Buffer.alloc(50 * 1024 * 1024, 0x61);
    const files = Array.from({ length: 5 }, (_, i) => file(`unused-${i}.bin`, chunk)); files.push(file('one-more.bin', Buffer.from('x')));
    await c.rejectImport(files, { expectedReason: 'limit_exceeded' }, [413]);
  });
}
