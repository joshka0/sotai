/**
 * Stored pages keep the HTML classes of the old product name, and the style sheets name only `sotai-*`. Rendering adds
 * the current class beside each old one, and the old class stays.
 */
import type { Root } from 'hast';
import { visit } from 'unist-util-visit';

const OLD_PREFIX = 'folio-';
const CURRENT_PREFIX = 'sotai-';

/** Rehype plugin. Runs after rehype-raw, so raw HTML is already elements, and before sanitizing. */
export function rehypeLegacyMarkerClasses() {
  return (tree: Root) => {
    visit(tree, 'element', (element) => {
      const classes = element.properties.className;

      if (!Array.isArray(classes)) return;
      const names = new Set(classes.map(String));
      const before = names.size;

      // A name added here starts with the current prefix, so this loop passes over it.
      for (const name of names) {
        if (name.startsWith(OLD_PREFIX)) names.add(CURRENT_PREFIX + name.slice(OLD_PREFIX.length));
      }

      if (names.size > before) element.properties.className = [...names];
    });
  };
}
