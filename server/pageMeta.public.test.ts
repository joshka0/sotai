import { describe, expect, it } from 'vitest';
import { renderIndexHtml, type PublicSiteMeta } from './pageMeta.js';

describe('public fallback preview image', () => {
  it('describes the published site in both shell and resolved page metadata', () => {
    const shell: PublicSiteMeta = { slug: 'field-guide', name: 'Field Guide', hostMode: false };

    const page: PublicSiteMeta = {
      ...shell,
      seo: { title: 'Birds · Field Guide', description: 'Bird notes', siteName: 'Field Guide', noindex: false },
    };

    for (const site of [shell, page]) {
      const html = renderIndexHtml('<html><head><title>App</title></head><body></body></html>', 'https://example.com', '/public/field-guide', site);
      expect(html).toContain('<meta property="og:image:alt" content="Field Guide" />');
      expect(html).toContain('<meta name="twitter:image:alt" content="Field Guide" />');
    }
  });
});
