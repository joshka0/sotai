// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import rehypeStringify from 'rehype-stringify';
import { locateInRendered } from './reading-anchors';
import { collectRenderedText } from './reading-text';

const markdown = unified().use(remarkParse).use(remarkRehype).use(rehypeStringify);

function renderedText(source: string): string {
  const host = document.createElement('div');
  host.innerHTML = String(markdown.processSync(source));

  return collectRenderedText(host).text;
}

describe('Reading marks for image alt text', () => {
  it.each([
    ['inline', '![cat](https://example.com/image.png)'],
    ['with title', '![cat](https://example.com/image.png "pet")'],
    ['reference', '![cat][pet]\n\n[pet]: https://example.com/image.png'],
    ['collapsed reference', '![cat][]\n\n[cat]: https://example.com/image.png'],
    ['shortcut reference', '![cat]\n\n[cat]: https://example.com/image.png'],
    ['nested label', '![a [cat]](https://example.com/image.png)'],
    ['escaped label', String.raw`![a \[cat\]](https://example.com/image.png)`],
  ])('never marks an entity-decoded paragraph for %s image alt', (_name, image) => {
    const source = `${image}\n\nc&#97;t`;
    const from = source.indexOf('cat');
    expect(locateInRendered(source, { from, to: from + 3 }, renderedText(source))).toBeNull();
  });

  it('marks the visible literal occurrence after hidden image alt text', () => {
    const source = '![cat](https://example.com/image.png)\n\ncat';
    const text = renderedText(source);
    const from = source.lastIndexOf('cat');
    expect(locateInRendered(source, { from, to: from + 3 }, text)).toEqual({ from: text.lastIndexOf('cat'), to: text.lastIndexOf('cat') + 3 });
  });
});
