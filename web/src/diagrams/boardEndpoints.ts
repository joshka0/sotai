/**
 * Picks which REST endpoints a board talks to: the authenticated per-page
 * routes normally, or the public per-token share routes when a share link is
 * in play. Pure and dependency-free so it's trivial to unit test in
 * isolation from the fetch/Excalidraw/React plumbing that consumes it.
 *
 * A share link has a read endpoint and no save endpoint.
 */
export interface BoardEndpointsInput {
  pageId: string;
  shareToken?: string;
}

export interface BoardEndpoints {
  /** GET this to load the board. */
  loadUrl: string;
  /** PUT { svg } here to save. Null for viewer links. */
  saveUrl: string | null;
}

export function getBoardEndpoints({ pageId, shareToken }: BoardEndpointsInput): BoardEndpoints {
  if (shareToken) {
    const token = encodeURIComponent(shareToken);

    return { loadUrl: `/api/share/${token}`, saveUrl: null };
  }

  const id = encodeURIComponent(pageId);

  return { loadUrl: `/api/pages/${id}`, saveUrl: `/api/pages/${id}` };
}
