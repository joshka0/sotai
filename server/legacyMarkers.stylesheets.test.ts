import Fastify from 'fastify';
import { JSDOM } from 'jsdom';
import { expect, it } from 'vitest';
import { readSetting, setting, textPage } from './content/fixture.js';
import { closeRedis } from './db/redis.js';
import { setUpTestSchema } from './db/testSchema.js';
import { buildPrintHtml, markdownToHtml } from './export/print.js';
import { createSpace, setSpaceVisibility } from './fixture.js';
import { registerPublicSiteRoutes } from './publicSiteRoutes.js';
import { requireEntry } from './storage.js';

const markdown = ':status[Ready]{color=green}\n';
const header = '<header data-sotai-site-part="header" data-example=".folio-status">Guide</header>';
const quotedValue = '".folio-status [data-folio-site-part=header] café"';
const css = [
  '.folio-status { --status-test: yes; }',
  '[data-folio-site-part="header"] { --header-test: yes; }',
  `[data-example=".folio-status"] { content: ${quotedValue}; --literal-test: .folio-status; }`,
  '',
].join('\r\n');

function expectStylesheet(html: string) {
  const { window } = new JSDOM(html);

  try {
    const { document } = window;
    document.body.innerHTML = header + document.body.innerHTML;
    const styles = Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('\n');
    const rules = Array.from(styles.matchAll(/([^{}]+)\{([^{}]+)\}/g), ([, selector, declarations]) => ({
      selector: selector.trim(),
      declarations,
    }));
    const status = document.body.querySelector('.sotai-status');
    const siteHeader = document.body.querySelector('[data-sotai-site-part="header"]');
    expect(status?.textContent).toBe('Ready');
    expect(siteHeader?.textContent).toBe('Guide');

    const statusRule = rules.find((rule) => /--status-test\s*:\s*yes/.test(rule.declarations));
    const headerRule = rules.find((rule) => /--header-test\s*:\s*yes/.test(rule.declarations));
    expect.soft(statusRule && status?.matches(statusRule.selector), `status selector: ${statusRule?.selector}`).toBe(true);
    expect.soft(headerRule && siteHeader?.matches(headerRule.selector), `header selector: ${headerRule?.selector}`).toBe(true);

    const literalRule = rules.find((rule) => rule.declarations.includes('--literal-test'));
    expect.soft(literalRule && siteHeader?.matches(literalRule.selector), 'quoted string in an unrelated selector').toBe(true);
    expect.soft(literalRule?.declarations, 'quoted declaration').toContain(quotedValue);
    expect.soft(literalRule?.declarations, 'unquoted declaration').toMatch(/--literal-test\s*:\s*\.folio-status\s*;/);
  } finally {
    window.close();
  }
}

it.each(['site.css', 'export.css'])('LR13 %s serves matching selectors and keeps the stored bytes and literal values', async (file) => {
  const teardown = await setUpTestSchema();
  const app = Fastify();

  try {
    const { slug } = await createSpace('Legacy stylesheets', null);
    await setting(slug, file, css);

    if (file === 'site.css') {
      await setSpaceVisibility(slug, 'public');
      registerPublicSiteRoutes(app);
      const response = await app.inject({ method: 'GET', url: `/api/public/spaces/${slug}/site.css` });
      expect(response.statusCode, response.body).toBe(200);
      expectStylesheet(`<style>${response.body}</style>${await markdownToHtml(markdown)}`);
    } else {
      const id = await textPage(slug, 'guide.md', markdown);
      const entry = await requireEntry(id);
      expectStylesheet(await buildPrintHtml({ entry, markdown, baseUrl: 'https://example.com' }));
    }

    const stored = await readSetting(slug, file);
    expect.soft(stored && Buffer.from(stored.content)).toEqual(Buffer.from(css));
  } finally {
    await app.close();
    await closeRedis();
    await teardown();
  }
}, 60_000);
