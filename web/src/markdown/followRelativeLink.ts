import type { PageMeta } from '@shared/contracts';
import type { MarkdownPublicSite } from './publicSite';

export async function followRelativeLink({ event, anchor, shareToken, publicSite, space, navigate, showNotFound, showShareUnavailable }: {
  event: { preventDefault: () => void };
  anchor: HTMLAnchorElement;
  shareToken?: string;
  publicSite?: MarkdownPublicSite;
  space: string;
  navigate: (url: string) => void;
  showNotFound: (path: string) => void;
  showShareUnavailable: () => void;
}): Promise<void> {
  // An extensionless link (`../getting-started`, `../LICENSE`) may name a page
  // or a plain file: the page wins when one resolves, otherwise the raw-file
  // link the anchor carries (relativeLinks.ts) opens exactly as it always did.
  const fileFallback = anchor.hasAttribute('data-sotai-file');

  // A share guest cannot resolve pages at all: the file link, as before.
  if (shareToken && fileFallback) return;
  event.preventDefault();
  const relPath = anchor.getAttribute('data-sotai-link') ?? '';

  const notFound = () => {
    if (!anchor.isConnected) return;

    if (fileFallback) window.open(anchor.href, '_blank', 'noopener,noreferrer');
    else showNotFound(relPath);
  };

  // Public site: a relative page link resolves through the anonymous route
  // (the session-only /api/resolve below would 401) and lands on the site's URL
  // for that page, in path or host mode alike.
  if (publicSite) {
    try {
      const pageId = await publicSite.resolvePath(relPath);

      if (anchor.isConnected) navigate(publicSite.pageUrl(pageId));
    } catch {
      notFound();
    }

    return;
  }

  // Round 8: a share link grants access to exactly the ONE page it was
  // created for — /api/resolve requires a real session (server-side
  // session.requireSpaceRole) and would just 401 for an anonymous guest.
  // Never make that call from the public route; shareToken's presence IS
  // "we're rendering on /share/:token" (SharedPageView always passes it).
  if (shareToken) {
    showShareUnavailable();

    return;
  }

  try {
    const res = await fetch(`/api/resolve?space=${encodeURIComponent(space)}&path=${encodeURIComponent(relPath)}`);

    if (!res.ok) throw new Error('unresolved');
    const meta = (await res.json()) as PageMeta;

    if (anchor.isConnected) navigate(`/s/${meta.space}/p/${meta.id}`);
  } catch {
    notFound();
  }
}
