import { describe, expect, it } from 'vitest';
import { JSDOM } from 'jsdom';
import { renderHeaderFooterTemplate } from './css.js';

describe('export template replacement data', () => {
  it('keeps replacement operators literal in title, space and date', () => {
    const value = "Atlas $& $` $' $$";
    const dom = new JSDOM(renderHeaderFooterTemplate('<div>{{title}}|{{space}}|{{date}}</div>', { title: value, space: value, date: value }));

    try { expect(dom.window.document.body.textContent).toBe([value, value, value].join('|')); }
    finally { dom.window.close(); }
  });

  it('does not interpret placeholders inside inserted page data', () => {
    const html = renderHeaderFooterTemplate('<div>{{title}}</div>', { title: '{{space}} {{date}}', space: 'Private space', date: '2026-10-26' });
    expect(html).toBe('<div>{{space}} {{date}}</div>');
  });
});
