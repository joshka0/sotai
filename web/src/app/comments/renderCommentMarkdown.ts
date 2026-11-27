import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkBreaks from 'remark-breaks';
import remarkRehype from 'remark-rehype';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import rehypeStringify from 'rehype-stringify';
import type { Element, Root } from 'hast';

/**
 * A comment body is Markdown written by another person, so it is rendered by a
 * pipeline of its own, much narrower than the page renderer (markdown/pipeline.ts):
 *
 *  - no `allowDangerousHtml` and no rehype-raw: raw HTML in the source is dropped
 *    by remark-rehype, never parsed into elements;
 *  - rehype-sanitize on top, with GitHub's default schema minus images (a remote
 *    image in a comment would be a tracking pixel): scripts, event handlers, styles
 *    and `javascript:` links cannot survive it;
 *  - every link opens in a new tab with `noopener noreferrer`.
 */
const schema = { ...defaultSchema, tagNames: (defaultSchema.tagNames ?? []).filter((name) => name !== 'img') };

/** Sanitizing strips `target` and `rel`; the links get them back, after it. */
function externalLinks() {
  return (tree: Root): void => {
    const visit = (node: Root | Element): void => {
      for (const child of node.children) {
        if (child.type !== 'element') continue;

        if (child.tagName === 'a') child.properties = { ...child.properties, target: '_blank', rel: ['noopener', 'noreferrer'] };
        visit(child);
      }
    };

    visit(tree);
  };
}

const processor = unified().use(remarkParse).use(remarkGfm).use(remarkBreaks).use(remarkRehype).use(rehypeSanitize, schema).use(externalLinks).use(rehypeStringify);

/** The comment's Markdown as sanitized HTML. */
export function renderCommentMarkdown(source: string): string {
  return String(processor.processSync(source));
}
