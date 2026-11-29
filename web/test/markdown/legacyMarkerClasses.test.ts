// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { renderMarkdownToHtml } from '../../src/markdown/pipeline';

const legacyClasses = ['folio-status', 'folio-status--green', 'folio-bg-blue', 'folio-hl-yellow'];

const currentClasses = ['sotai-status', 'sotai-status--green', 'sotai-bg-blue', 'sotai-hl-yellow'];

const tags = ['span', 'td', 'mark'];

const classes = legacyClasses.join(' ');

const legacyMarkdown = `<span class="${classes}">Open</span> <mark class="${classes}">Note</mark>

<table><tr><td class="${classes}">Cell</td></tr></table>`;

function render(markdown: string): HTMLElement {
  const view = document.createElement('div');
  view.className = 'sotai-markdown';
  view.innerHTML = renderMarkdownToHtml(markdown, { space: 'notes', pagePath: 'agenda.md' });

  return view;
}

function classTokens(view: HTMLElement, selector: string): string[] {
  const element = view.querySelector(selector);
  if (!element) throw new Error(`Rendering dropped ${selector}`);

  return (element.getAttribute('class') ?? '').split(/\s+/).filter(Boolean);
}

it('LR2 adds the current form of each old class to span, td and mark', () => {
  const view = render(legacyMarkdown);

  for (const tag of tags) {
    expect.soft(classTokens(view, tag), tag).toEqual(expect.arrayContaining(currentClasses));
  }
});

it('LR3 keeps the old classes for custom stylesheets', () => {
  const view = render(legacyMarkdown);

  for (const tag of tags) {
    expect.soft(classTokens(view, tag), tag).toEqual(expect.arrayContaining(legacyClasses));
  }
});

it('LR4 keeps one copy of each class when both forms are already present', () => {
  const view = render('<span class="sotai-status folio-status folio-bg-blue sotai-bg-blue">Open</span>');
  expect(classTokens(view, 'span').sort()).toEqual(['folio-bg-blue', 'folio-status', 'sotai-bg-blue', 'sotai-status']);
});

it('LR5 preserves class names that lack the exact folio- prefix', () => {
  const unrelated = 'portfolio-x myfolio-x folio Folio-status FOLIO-BG-blue';
  const view = render(`<span class="folio-status ${unrelated}">Open</span>`);
  const otherClasses = classTokens(view, 'span').filter((token) => token !== 'folio-status' && token !== 'sotai-status');
  expect(otherClasses.sort()).toEqual(unrelated.split(' ').sort());
});

it('LR6 preserves prose and HTML examples in inline and fenced code', () => {
  const tag = '<span class="folio-status">Open</span>';
  const view = render(`Use folio-status.\n\n\`${tag}\`\n\n\`\`\`\n${tag}\n\`\`\`\n\n${tag}`);
  expect(view.querySelector('p')?.textContent).toBe('Use folio-status.');
  expect(view.querySelector('p code')?.textContent).toBe(tag);
  expect(view.querySelector('pre code')?.textContent).toBe(`${tag}\n`);
});

it('LR8 paints a raw HTML cell with an old class like a cell with the current class', () => {
  const view = render('<table><tr><td class="folio-bg-blue">Old</td><td class="sotai-bg-blue">Current</td><td>Plain</td></tr></table>');
  const stylesheet = document.createElement('style');
  stylesheet.textContent = readFileSync(`${import.meta.dirname}/../../src/markdown/markdown.css`, 'utf8');
  document.head.append(stylesheet);
  document.body.append(view);

  try {
    const [old, current, plain] = view.querySelectorAll('td');
    expect(getComputedStyle(current).backgroundColor).not.toBe(getComputedStyle(plain).backgroundColor);
    expect(getComputedStyle(old).backgroundColor).toBe(getComputedStyle(current).backgroundColor);
  } finally {
    view.remove();
    stylesheet.remove();
  }
});
