import { JSDOM } from 'jsdom';
import { expect, it } from 'vitest';
import { markdownToHtml } from './print.js';
import { sanitizePrintHtml } from './printSanitize.js';

it('LR7 preserves old classes, aliases and literal text before and after print sanitization', async () => {
  const oldClasses = 'folio-status folio-status--green folio-bg-blue folio-hl-yellow';
  const bothForms = `${oldClasses} sotai-status sotai-status--green sotai-bg-blue sotai-hl-yellow`;
  const unrelated = 'portfolio-x myfolio-x folio Folio-status FOLIO-BG-blue';
  const code = '<span class="folio-status">Open</span>';
  const markdown = [
    'Use folio-status.',
    `<span class="${oldClasses} ${unrelated}">Open</span> <mark class="${bothForms}">Note</mark>`,
    `<table><tr><td class="${oldClasses}">Cell</td></tr></table>`,
    `\`${code}\``,
    `\`\`\`\n${code}\n\`\`\``,
  ].join('\n\n');
  const rendered = await markdownToHtml(markdown);
  const sanitized = await sanitizePrintHtml(rendered);

  for (const [stage, html] of [['rendered', rendered], ['sanitized', sanitized]]) {
    const dom = new JSDOM(html);

    try {
      const { body } = dom.window.document;
      const expected = { span: `${bothForms} ${unrelated}`, mark: bothForms, td: bothForms };

      for (const [tag, classes] of Object.entries(expected)) {
        const actual = body.querySelector(tag)?.getAttribute('class')?.split(/\s+/).filter(Boolean).sort();
        expect.soft(actual, `${stage} ${tag} classes`).toEqual(classes.split(' ').sort());
      }

      expect.soft(body.querySelector('p')?.textContent, `${stage} prose`).toBe('Use folio-status.');
      expect.soft(body.querySelector('p code')?.textContent, `${stage} inline code`).toBe(code);
      expect.soft(body.querySelector('pre code')?.textContent, `${stage} fenced code`).toBe(`${code}\n`);
    } finally {
      dom.window.close();
    }
  }
});
