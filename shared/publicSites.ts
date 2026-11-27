import { z } from 'zod';
import type { PageDoc } from './pageModel.js';
import type { SpaceVisibility } from './spaceAccess.js';

// ---------- Public sites (published spaces), 13.10.2026 — the orchestrator's contract ----------
// A space with visibility 'public' is served to anonymous visitors (no session) as
// a read-only site. Three ways to reach it, all served by the same app process:
//   path:      <PUBLIC_URL>/public/<slug>[/p/<id>]          — always, once public
//   subdomain: https://<subdomain>.<PUBLIC_SITES_DOMAIN>/[p/<id>]  — when the operator set PUBLIC_SITES_DOMAIN and the admin chose a label
//   domain:    https://<custom domain>/[p/<id>]              — when the admin set a custom domain (DNS CNAME -> instance host, proxy routes the host to the app)
// The server resolves subdomain/domain by the Host header; on a match the SPA's
// index.html carries <meta name="sotai-public-site" content="<slug>"> and the SPA
// mounts the public site at '/'. Visitors see what an implicit viewer sees: the
// page tree, pages read-only, search limited to this space. Download (md/pdf/docx)
// and the AI assistant ("Ask" over this space, using the space/instance shared key)
// are opt-in per space. Notifications, presence, comments, editing: never.
// Anonymous read routes live under /api/public/** (registered OUTSIDE the session
// scope) and never touch request.authUser; files come from /files/<space>/<path>
// (allowed for a public space's non-restricted pages) and /a/<sha>/<name>.

export const PUBLIC_SITE_PATH_PREFIX = '/public';

/** DNS label: lowercase letters, digits, hyphen, 1–63 chars, not starting/ending with a hyphen. */
export const publicSubdomainSchema = z.string().trim().toLowerCase().regex(/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/, 'invalid subdomain');

/** Bare hostname, lowercase, no scheme/port/path, at least two labels. */
export const publicDomainSchema = z.string().trim().toLowerCase().regex(/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,62}$/, 'invalid domain');

/** PUT /api/spaces/:space/public-settings — space admin or instance admin, cookie-only. Visibility itself is changed via PATCH /api/spaces/:space. */
export const publicPrimaryHostSchema = z.enum(['auto', 'path', 'subdomain', 'domain']);

export type PublicPrimaryHost = z.infer<typeof publicPrimaryHostSchema>;

export const updateSpacePublicSettingsBodySchema = z.object({
  subdomain: publicSubdomainSchema.nullable(),
  domain: publicDomainSchema.nullable(),
  allowDownload: z.boolean(),
  allowAssistant: z.boolean(),
  /** 14.10.2026: may search engines index the site? false → `noindex` on every page and `Disallow: /` in robots.txt. Default true. */
  indexing: z.boolean().default(true),
  /** 14.10.2026: which address is canonical. 'auto' = domain if set, else subdomain if set, else path. */
  primaryHost: publicPrimaryHostSchema.default('auto'),
});

export type SpacePublicSettings = z.infer<typeof updateSpacePublicSettingsBodySchema>;

/** GET/PUT /api/spaces/:space/public-settings. */
export interface SpacePublicSettingsResponse {
  visibility: SpaceVisibility;
  settings: SpacePublicSettings;
  /** Absolute URLs where the site answers. `path` always (live once visibility is public); `subdomain`/`domain` only when configured (and, for subdomain, when the instance has PUBLIC_SITES_DOMAIN). */
  urls: { path: string; subdomain: string | null; domain: string | null };
  /** PUBLIC_SITES_DOMAIN of this instance; null = subdomain publishing is not available here. */
  sitesDomain: string | null;
  /** Host of PUBLIC_URL — what a custom domain's CNAME should point to. */
  mainHost: string;
}

/**
 * GET /api/public/site (resolved by the Host header; 404 when the host is not a
 * published site) and GET /api/public/spaces/:slug (404 unless visibility is public).
 */
export interface PublicSiteInfo {
  space: string;
  name: string;
  allowDownload: boolean;
  allowAssistant: boolean;
  /** How the site is being reached: 'path' = main host under /public/<slug>; 'host' = subdomain or custom domain, routes at '/'. */
  mode: 'path' | 'host';
  /** The space's root page (index) to open at the site root; null when the space has none (the SPA then shows the tree). */
  homePageId: string | null;
  /** Absolute PUBLIC_URL of the instance — the "Sign in" link. */
  instanceUrl: string;
  /** 14.10.2026, from .sotai/site.json (see "Space appearance" below); null when not set. */
  title: string | null;
  tagline: string | null;
  lang: string | null;
  /** Absolute/relative URLs served by GET /api/public/spaces/:slug/site-assets/:name; null when the file is not configured. */
  logoUrl: string | null;
  faviconUrl: string | null;
  /** URL of the sanitized site stylesheet (GET /api/public/spaces/:slug/site.css?v=<hash>), null when the space has no site.css. */
  cssUrl: string | null;
  /** The canonical absolute URL of the site root (according to primaryHost). */
  canonicalBase: string;
  indexing: boolean;
}

/**
 * Anonymous read routes (all GET, no session, 404 unless the space is public):
 *   GET /api/public/spaces/:slug/tree               → { tree: TreeNode[] }  (restricted, .agent, _templates excluded)
 *   GET /api/public/spaces/:slug/pages/:id          → PublicPagePayload       (same PageDoc as GET /api/pages/:id; 404 for restricted/.agent/other space)
 *   GET /api/public/spaces/:slug/resolve?path=      → { id: string }         (relative .md links)
 *   GET /api/public/spaces/:slug/search?q=          → { hits: SearchHit[] }  (this space only)
 *   GET /api/public/spaces/:slug/pages/:id/export.(md|pdf|docx)?children=0|1 → file; 404 unless allowDownload
 * Files: GET /files/:space/<path> for a public space's non-restricted page files and the files they reference.
 * Collab: WS /collab/<pageId> admits an anonymous viewer (read-only) for a public space's non-restricted page (tables render live).
 */
export interface PublicPagePayload {
  page: PageDoc;
  spaceName: string;
}

