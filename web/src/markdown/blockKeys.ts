import type { Root, Element, ElementContent } from 'hast';

/**
 * Stamps every block element of a rendered segment with the identity that
 * Reading's DOM patch (HtmlSegment.tsx) matches on (ADR 0024):
 *
 * - `data-block-hash`: a hash of the element and everything inside it. An
 *   equal hash means the old node can stay as it is.
 * - `data-block-key`: which old node a new one is. A leaf block (no block
 *   inside it) is its hash, so an edited leaf is a new node. A container (a
 *   collapsible section, a list, a callout) is its tag and anchor id, so an
 *   edit inside it patches the container and keeps its untouched children.
 *
 * An occurrence number keeps two equal blocks from claiming one old node.
 * Runs after rehypeSanitize: the values are hashes, tags and heading ids only.
 */
const BLOCK_TAGS = new Set([
  'address', 'article', 'aside', 'blockquote', 'details', 'dd', 'div', 'dl', 'dt', 'figure',
  'footer', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'li', 'ol', 'p', 'pre',
  'section', 'summary', 'table', 'ul',
]);

/**
 * Only Reading needs the keys; other callers' HTML stays plain. An options
 * object, because unified treats a bare `true` option as no options.
 */
export function rehypeBlockKeys({ enabled }: { enabled: boolean }) {
  if (!enabled) return;

  return (tree: Root) => {
    stamp(tree.children as ElementContent[], new Map());
  };
}

function stamp(children: ElementContent[], seen: Map<string, number>): void {
  for (const node of children) {
    if (node.type !== 'element') continue;
    const hash = hashNode(node);
    const container = node.children.some((child) => child.type === 'element' && BLOCK_TAGS.has(child.tagName));

    if (container) stamp(node.children, seen);
    const base = container ? `${node.tagName}:${anchorOf(node)}` : `${node.tagName}:${hash}`;
    const occurrence = seen.get(base) ?? 0;
    seen.set(base, occurrence + 1);
    node.properties.dataBlockHash = hash;
    node.properties.dataBlockKey = `${base}:${occurrence}`;
  }
}

/** A collapsible section is its heading's slug; anything else with an id is that id. */
function anchorOf(node: Element): string {
  const slug = node.properties.dataCollapseSlug ?? node.properties.id;

  return typeof slug === 'string' ? slug : '';
}

/** FNV-1a over the node's JSON (source positions left out), as 8 hex digits. */
function hashNode(node: Element): string {
  const text = JSON.stringify(node, (key, value) => (key === 'position' ? undefined : value));
  let hash = 0x811c9dc5;

  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }

  return (hash >>> 0).toString(16).padStart(8, '0');
}
