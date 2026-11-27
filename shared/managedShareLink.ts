import type { ShareLinkInfo } from './contracts.js';

/** A live share link that the caller may revoke, as `GET /api/me/share-links` lists it for the **Shared links** page. */
export interface ManagedShareLink extends ShareLinkInfo {
  page: { id: string; title: string; space: string; spaceName: string };
  createdByName: string;
  /** ISO time after which the link stops working; null when it never expires. */
  expiresAt: string | null;
  /** Whether a guest can open the link now. False when its creator lost the right to share the page, or the page was restricted later. */
  works: boolean;
}

export interface ManagedShareLinksResponse {
  shares: ManagedShareLink[];
}
