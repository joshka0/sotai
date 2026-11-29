import assert from 'node:assert/strict';
import { file, PNG } from './fixtures.mjs';
import { sha } from './api.mjs';

export function conversionCases(c, test) {
  const { api } = c;
  const add = (id, covers, name, run) => test(id, covers, name, async () => { await c.requireImport(); await run(); });
  add('I26', ['I23', 'I24', 'I26', 'I27', 'I28', 'I29'], 'parsed local links, wikilinks and embeds resolve without rewriting code or unrelated pages', async () => {
    const unrelated = await api.create(c.admin, c.space, 'Missing', '# Missing\nUnrelated destination content.');
    const literal = '`[literal](../target.md)`\n\n```md\n[[Target]]\n![literal](../dot.png)\n```';

    const j = await api.import(c.admin, c.space, [
      file('notes/start.md', `# Start\n\n[Label](../target.md#heading)\n[[../target|Alias]]\n[[../target#Heading|Heading alias]]\n![[../target]]\n[[Missing]]\n[Outside](../../outside.md)\n[[Duplicate]]\n\n${literal}\n`),
      file('target.md', '# Target\n\n## Heading\nBlock ^block\n'), file('a/Duplicate.md', '# Duplicate'), file('b/Duplicate.md', '# Duplicate'),
    ]);

    assert.equal(j.report.imported.length, 4); const pages = await api.imported(c.admin, j); const start = pages.find(p => p.title === 'Start'); assert.ok(start);
    assert.ok(start.content.includes('[Label](../target.md#heading)')); assert.match(start.content, /\[Alias\]\([^)]*target\.md\)/);
    assert.ok(start.content.includes(literal), 'code spans/fences changed'); assert.ok(!start.content.includes('[[Missing]]'));
    assert.ok(!start.content.includes('[[Duplicate]]')); assert.ok(start.content.includes('`Missing`')); assert.ok(start.content.includes('`Duplicate`'));
    assert.ok(j.warnings.length >= 3); assert.ok(!start.content.includes(unrelated.id)); c.note({ content: start.content, warnings: j.warnings });
  });
  add('I25', ['I25', 'I30', 'I31', 'I33'], 'inline, reference and sanitized HTML images share one validated attachment', async () => {
    const remote = 'https://example.invalid/do-not-fetch.png';
    const body = `# Images\n\n![Inline](media/dot.png)\n![Reference][dot]\n\n[dot]: media/dot.png\n\n<img src="media/dot.png" onerror="globalThis.importExecuted=true">\n<img srcset="missing.png 1x">\n<script>globalThis.importExecuted=true</script>\n\n[Safe](https://example.com/docs)\n![Remote](${remote})\n[Bad](javascript:alert(1))\n[Local](file:///etc/passwd)\n`;
    const before = Number(c.stack.sql('SELECT count(*) FROM assets'));
    const j = await api.import(c.admin, c.space, [file('images.md', body), file('media/dot.png', PNG), file('copy.png', PNG)]);
    assert.equal(j.report.imported.length, 1); assert.equal(j.report.counts.attachments, 1);
    assert.equal(Number(c.stack.sql('SELECT count(*) FROM assets')) - before, 0, 'the fixture hash was already stored; equal bytes must reuse it');
    const [p] = await api.imported(c.admin, j); assert.ok((p.content.match(new RegExp(sha(PNG), 'g')) ?? []).length >= 3);
    assert.ok(p.content.includes(remote)); assert.ok(p.content.includes('https://example.com/docs'));
    assert.ok(!/javascript:|file:\/\//i.test(p.content)); assert.ok(j.warnings.length > 0);
    await c.browser.withPage(c.admin, p, 'Reading', async page => {
      assert.equal(await page.evaluate(() => 'importExecuted' in globalThis), false);
      assert.equal(await page.locator('.sotai-editor__reading script, .sotai-editor__reading [onerror]').count(), 0);
    });
  });
  add('I31.data', ['I31', 'I32'], 'bounded image data URLs become asset links and other data URLs are removed', async () => {
    const j = await api.import(c.admin, c.space, [file('data.md', `# Data\n![Dot](data:image/png;base64,${PNG.toString('base64')})\n[Text](data:text/html;base64,PHNjcmlwdD4=)\n`)]);
    const [p] = await api.imported(c.admin, j); assert.ok(p.content.includes(sha(PNG))); assert.ok(!p.content.includes('base64,')); assert.ok(j.warnings.length > 0);
  });
  add('I32', ['I32', 'J02', 'J03'], 'missing required image fails its page and descendants but independent pages continue', async () => {
    const j = await api.import(c.admin, c.space, [file('parent.md', '# Parent\n![Missing](missing.png)'), file('parent/child.md', '# Child'), file('fine.md', '# Fine')]);
    assert.equal(j.status, 'done'); assert.deepEqual(j.report.imported.map(p => p.title), ['Fine']);
    assert.equal(j.report.failed.length, 1); assert.equal(j.report.skipped.length, 1); assert.equal(j.report.skipped[0].reasonCode, 'parent_failed');
  });
  add('J03', ['J03', 'I32'], 'cycles resolve and a failed forward target produces a warning on the committed referrer', async () => {
    const j = await api.import(c.admin, c.space, [file('a.md', '# A\n[B](b.md)\n[Bad](bad.md)'), file('b.md', '# B\n[A](a.md)'), file('bad.md', '# Bad\n![Missing](missing.png)')]);
    assert.deepEqual(j.report.imported.map(p => p.title).sort(), ['A', 'B']); assert.equal(j.report.failed.length, 1);
    assert.ok(j.warnings.length > 0); const pages = await api.imported(c.admin, j);
    assert.ok(pages.find(p => p.title === 'A').content.includes('(b.md)')); assert.ok(pages.find(p => p.title === 'B').content.includes('(a.md)'));
  });
}
