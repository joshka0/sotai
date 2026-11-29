import { randomUUID } from 'node:crypto';
import type { Element, Parents, Root } from 'hast';
import { renderAsync } from 'pele/lazy';
import { visit } from 'unist-util-visit';
import { escapeHtml } from './css.js';
import { architectureIcon } from '../../shared/diagramIcons.js';

// Match MermaidBlock's label measurement and SVG font.
const DIAGRAM_FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Run after text transforms so diagram labels and Pele errors stay literal. */
export function rehypePele() {
  return async (tree: Root): Promise<void> => {
    const diagrams: Array<{ source: string; index: number; parent: Parents }> = [];
    visit(tree, 'element', (node: Element, index, parent) => {
      if (node.tagName !== 'pre' || node.children.length !== 1 || index === undefined || !parent) return;
      const code = node.children[0];

      if (code.type !== 'element' || code.tagName !== 'code' || !Array.isArray(code.properties.className)) return;

      if (!code.properties.className.includes('language-mermaid') || code.children.some((child) => child.type !== 'text')) return;
      // remark-rehype adds one trailing newline to a code block.
      const source = code.children.map((child) => child.type === 'text' ? child.value : '').join('').replace(/\n$/, '');
      diagrams.push({ source, index, parent });
    });

    if (diagrams.length === 0) return;
    const prefix = `sotai-export-${randomUUID()}`;

    for (const [n, { source, index, parent }] of diagrams.entries()) {
      let html: string;

      try {
        const { svg } = await renderAsync(source, {
          idPrefix: `${prefix}-${n}`,
          fontFamily: DIAGRAM_FONT,
          // The print document must not load assets from diagram source.
          links: false,
          images: false,
          icons: architectureIcon,
        });

        html = `<div class="sotai-diagram">${svg}</div>`;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        html = `<div class="sotai-diagram-error"><p>${escapeHtml(message)}</p><pre><code class="language-mermaid">${escapeHtml(source)}</code></pre></div>`;
      }

      parent.children[index] = { type: 'raw', value: html };
    }
  };
}
