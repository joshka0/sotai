import { describe, expect, it, vi } from 'vitest';
import { JSDOM } from 'jsdom';

const fixture = vi.hoisted(() => ({ name: "Atlas $& $` $' $$" }));

vi.mock('./index.js', () => ({
  activeTheme: () => ({ theme: { name: fixture.name, favicon: '/favicon.svg', light: { background: '#ffffff' } } }),
  productName: () => fixture.name,
}));

import { applyThemeHead } from './head.js';

describe('theme head replacement data', () => {
  it('keeps replacement operators literal without copying the document into the head', () => {
    const html = '<html><head><title>Before</title></head><body><p>After</p></body></html>';
    const dom = new JSDOM(applyThemeHead(html));

    try {
      const document = dom.window.document;
      expect(document.querySelectorAll('meta[name="application-name"]')[0]?.getAttribute('content')).toBe(fixture.name);
      expect(document.querySelectorAll('title')).toHaveLength(1);
      expect(document.body.textContent).toBe('After');
    } finally { dom.window.close(); }
  });
});
