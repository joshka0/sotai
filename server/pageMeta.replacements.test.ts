import { describe, expect, it } from 'vitest';
import { JSDOM } from 'jsdom';
import { applyPageMeta, renderIndexHtml } from './pageMeta.js';

const value = "Atlas $& $` $' $$";

const html = '<html lang="en" data-preserved="yes"><head><title>Before</title><link rel="icon" href="/old.svg" /></head><body>After</body></html>';

describe('page metadata replacement data', () => {
  it('keeps title replacement operators literal and leaves body text intact', () => {
    const dom = new JSDOM(applyPageMeta(html, { title: value, description: value, image: '/image.png', imageAlt: value, siteName: value }, 'https://example.com/'));

    try {
      expect(dom.window.document.querySelectorAll('title')[0]?.textContent).toBe(value);
      expect(dom.window.document.querySelectorAll('title')).toHaveLength(1);
      expect(dom.window.document.body.textContent).toBe('After');
    } finally { dom.window.close(); }
  });

  it.each([html, html.replace(' lang="en"', '')])('keeps favicon operators literal while preserving HTML attributes', (source) => {
    const favicon = "https://example.com/$&/$`/$'/$$.svg";

    const dom = new JSDOM(renderIndexHtml(source, 'https://example.com', '/', {
      slug: 'example', name: 'Example', hostMode: false,
      seo: { title: 'Example', description: '', siteName: 'Example', favicon, lang: 'uk', noindex: false },
    }));

    try {
      expect(dom.window.document.querySelectorAll('link[rel="icon"]')[0]?.getAttribute('href')).toBe(favicon);
      expect(dom.window.document.documentElement.getAttribute('lang')).toBe('uk');
      expect(dom.window.document.documentElement.getAttribute('data-preserved')).toBe('yes');
      expect(dom.window.document.body.textContent).toBe('After');
    } finally { dom.window.close(); }
  });
});
