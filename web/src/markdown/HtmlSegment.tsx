import { useLayoutEffect, useRef } from 'react';

/**
 * One HTML segment of a rendered page. React owns only this div: its inside
 * is patched to each new HTML by block keys (blockKeys.ts, ADR 0024), so a
 * block whose `data-block-hash` did not change keeps its node, and with it the
 * reader's selection, focus and what the effects in index.tsx drew into it.
 * A changed block arrives fresh; those effects run after this one and apply
 * their state to it.
 */
export function HtmlSegment({ html }: { html: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!ref.current) return;
    const next = document.createElement('template');
    next.innerHTML = html;
    patchChildren(ref.current, next.content);
  }, [html]);

  return <div className="sotai-md-segment" ref={ref} />;
}

const KEY = 'data-block-key';

const HASH = 'data-block-hash';

/**
 * Makes `from`'s children equal `to`'s. An old child whose key comes back
 * stays the same node: untouched when its hash is equal, else patched in
 * place. New blocks are inserted before the kept ones, never the other way
 * round: moving a kept node (as morphdom does on an insert, ADR 0024) drops a
 * selection inside it.
 */
function patchChildren(from: Element, to: ParentNode): void {
  const oldByKey = new Map<string, Element>();

  for (const child of Array.from(from.children)) {
    const key = child.getAttribute(KEY);

    if (key) oldByKey.set(key, child);
  }

  const kept = new Set<Node>();

  const wanted = Array.from(to.childNodes).map((node) => {
    const key = node instanceof Element ? node.getAttribute(KEY) : null;
    const old = key ? oldByKey.get(key) : undefined;

    if (!old || !(node instanceof Element)) return node;
    oldByKey.delete(key!);
    kept.add(old);

    if (old.getAttribute(HASH) !== node.getAttribute(HASH)) {
      copyAttributes(old, node);
      patchChildren(old, node);
    }

    return old;
  });

  for (const child of Array.from(from.childNodes)) if (!kept.has(child)) child.remove();
  let cursor = from.firstChild;

  for (const node of wanted) {
    if (node === cursor) cursor = cursor.nextSibling;
    else from.insertBefore(node, cursor);
  }
}

function copyAttributes(target: Element, source: Element): void {
  for (const { name } of Array.from(target.attributes)) if (!source.hasAttribute(name)) target.removeAttribute(name);

  for (const { name, value } of Array.from(source.attributes)) if (target.getAttribute(name) !== value) target.setAttribute(name, value);
}
