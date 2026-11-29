import { describe, expect, it, vi } from 'vitest';
import { JSDOM } from 'jsdom';

const fixture = vi.hoisted(() => ({ title: "Atlas $& $` $' $$", body: 'Literal $& and $$', name: "Brand $& $` $' $$" }));

vi.mock('./export/shareScope.js', () => ({ resolveShareScope: async () => ({ root: { id: 'page', kind: 'doc', title: fixture.title, body: fixture.body } }) }));

vi.mock('./theme/index.js', () => ({ productName: () => fixture.name }));

import { renderShareIndexHtml } from './shareMeta.js';

describe('share metadata replacement data', () => {
  it('keeps title, description and URL operators literal', async () => {
    const source = '<html><head><title>Before</title><meta name="description" content="Before" /><meta property="og:url" content="https://example.com/" /></head><body>After</body></html>';
    const url = "https://example.com/share/$&/$`/$'/$$";
    const dom = new JSDOM(await renderShareIndexHtml(source, '/share/token', url));

    try {
      const document = dom.window.document;
      expect(document.querySelectorAll('title')[0]?.textContent).toBe(`${fixture.title} · ${fixture.name}`);
      expect(document.querySelectorAll('meta[name="description"]')[0]?.getAttribute('content')).toBe(fixture.body);
      expect(document.querySelectorAll('meta[property="og:url"]')[0]?.getAttribute('content')).toBe(url);
      expect(document.body.textContent).toBe('After');
    } finally { dom.window.close(); }
  });
});
