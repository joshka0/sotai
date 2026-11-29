/**
 * Mounting React subtrees inside CodeMirror widgets. Roots are keyed by their
 * host element so a widget can re-render in place (`updateDOM`) instead of being
 * torn down, and unmounting is deferred because React refuses to unmount
 * synchronously from inside a commit.
 */
import type { ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';

interface Host {
  root: Root;
  closing: boolean;
  next: { node: ReactNode } | null;
}

const roots = new WeakMap<HTMLElement, Host>();

const closing = new Set<Promise<void>>();

export function mountReact(host: HTMLElement, node: ReactNode): void {
  let entry = roots.get(host);

  if (entry?.closing) {
    entry.next = { node };

    return;
  }

  if (!entry) {
    entry = { root: createRoot(host), closing: false, next: null };
    roots.set(host, entry);
  }

  entry.root.render(node);
}

export function unmountReact(host: HTMLElement): void {
  const entry = roots.get(host);

  if (!entry) return;
  entry.next = null;

  if (entry.closing) return;
  entry.closing = true;

  const done = new Promise<void>((resolve, reject) => {
    setTimeout(() => {
      try {
        entry.root.unmount();

        if (roots.get(host) === entry) roots.delete(host);

        if (entry.next) mountReact(host, entry.next.node);
        resolve();
      } catch (error) { reject(error); }
    });
  });

  closing.add(done);
  void done.then(() => closing.delete(done), () => undefined);
}

export async function waitForReactHostReleases(): Promise<void> {
  while (closing.size) await Promise.all([...closing]);
}
