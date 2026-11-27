import { z } from 'zod';

// ---------- Space appearance: the `.sotai/` folder in the repository, 14.10.2026 — the orchestrator's contract ----------
// Owner's decision (14.10.2026, after the proposal): HYBRID storage. "Who sees the
// site and where" stays in PostgreSQL (visibility, subdomain/domain, download and
// assistant toggles, indexing, primary host — the publish dialog stays where it is).
// "What we show and how it looks" lives in the repository, in `.sotai/` at the
// CONTENT ROOT (next to `<slug>.sotai` / `.<slug>.sotai`; for a rootPath space that
// is `<rootPath>/.sotai/`):
//   .sotai/site.json        — title, tagline, description, lang, ogImage, favicon, logo (names in assets/)
//   .sotai/site.css         — stylesheet of the public site only (sanitized, never inside the app)
//   .sotai/export.css       — print stylesheet for PDF (replaces <slug>.export.css)
//   .sotai/pdf-header.html  — PDF header (placeholders {{page}} {{pages}} {{title}} {{space}} {{date}}; <img src="logo.png"> from assets/)
//   .sotai/pdf-footer.html  — PDF footer
//   .sotai/assets/          — og.png, favicon.svg, logo.png, *.woff2 … (public while the space is public)
// One settings page edits all of it: /s/<space>/settings (space admins; the
// instance admin sees the publish block only), three tabs: Site, Site appearance
// (CSS), PDF. Every file shows its repo path + "Open in repository"; each save is
// one commit `settings: update .sotai/<files>`; git is an equal editor: etag per
// file, a mismatch is 409. Legacy `<slug>.sotai` `export` section and
// `<slug>.export.css` are still read and are migrated into `.sotai/` on the first
// save of the PDF tab (one commit). The "Powered by Sotai" footer of public sites
// is NOT configurable (owner's decision).
// Security: site.css is sanitized (no @import, no comments, url() only data:image/*
// or an assets/ name rewritten to the site-assets route, size cap), served with
// text/css + nosniff + ETag only while the space is public; no JavaScript, no
// third-party snippets. Assets: allowed extensions only, per-file and per-folder caps.

export const APPEARANCE_DIR = '.sotai';

export const SITE_ASSET_NAME_RE = /^[a-z0-9][a-z0-9._-]{0,63}\.(png|jpe?g|webp|gif|svg|ico|woff2?)$/i;

export const SITE_ASSET_MAX_BYTES = 1024 * 1024;

export const SITE_ASSETS_MAX_TOTAL_BYTES = 5 * 1024 * 1024;

export const SITE_CSS_MAX_BYTES = 256 * 1024;

export const PDF_CHROME_MAX_BYTES = 64 * 1024;

/** `.sotai/site.json`. Unknown keys are kept (passthrough) so hand edits survive a save from the UI. */
export const siteSettingsSchema = z
  .object({
    v: z.literal(1).default(1),
    /** Site name; defaults to the space name when absent. */
    title: z.string().trim().max(80).optional(),
    tagline: z.string().trim().max(160).optional(),
    /** Default meta description of the site (a page's own front matter `description` wins). */
    description: z.string().trim().max(300).optional(),
    /** BCP-47, e.g. "en", "uk", "en-GB". Defaults to the instance default. */
    lang: z.string().regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/).optional(),
    /** File names inside .sotai/assets/. */
    ogImage: z.string().regex(SITE_ASSET_NAME_RE).optional(),
    favicon: z.string().regex(SITE_ASSET_NAME_RE).optional(),
    logo: z.string().regex(SITE_ASSET_NAME_RE).optional(),
  })
  .passthrough();

export type SiteSettings = z.infer<typeof siteSettingsSchema>;

export const appearanceFileSchema = z.enum(['site.json', 'site.css', 'export.css', 'pdf-header.html', 'pdf-footer.html']);

export type AppearanceFile = z.infer<typeof appearanceFileSchema>;

/**
 * PUT /api/spaces/:space/appearance — space admin, cookie-only. All changes land in
 * ONE commit. `etag` is the etag the client last saw for that file (null = it did
 * not exist); a mismatch → 409 `appearance file changed in the repository` with
 * the current state in the body. An empty `content` deletes the file.
 */
export const putAppearanceBodySchema = z.object({
  changes: z
    .array(
      z.object({
        file: appearanceFileSchema,
        content: z.string().max(1024 * 1024),
        etag: z.string().nullable(),
      }),
    )
    .min(1)
    .max(5),
});

export type PutAppearanceBody = z.infer<typeof putAppearanceBodySchema>;

export interface AppearanceFileState {
  file: AppearanceFile;
  /** Repo-relative path, e.g. "docs/.sotai/site.css". */
  path: string;
  exists: boolean;
  /** sha1 of the content as stored (null when the file does not exist). */
  etag: string | null;
  content: string;
  /** 'sotai' = read from .sotai/; 'legacy' = read from the <slug>.sotai export section or <slug>.export.css (moves into .sotai/ on the first save of the PDF tab); 'none' = no content anywhere. */
  source: 'sotai' | 'none';
  /** Sanitizer / validation warnings for the stored content (same rules the server applies when serving). */
  warnings: string[];
}

export interface SiteAssetInfo {
  name: string;
  size: number;
  /** URL the asset is served from on the public site (null while the space is not public). */
  url: string | null;
}

/** GET /api/spaces/:space/appearance (space admin). */
export interface SpaceAppearanceResponse {
  files: AppearanceFileState[];
  assets: SiteAssetInfo[];
  /** Content root relative to the repo root ("" or the space rootPath). */
  /** Base URL of a file in the hosting UI (GitHub/GitLab "blob" on the space's branch), null when unknown; the client appends the repo-relative path. */
  /** True when legacy PDF settings exist and the next save of the PDF tab will migrate them (the UI shows a banner). */
  /** True when the space is public (the CSS preview iframe can load /public/<slug>). */
  isPublic: boolean;
}

/**
 * POST /api/spaces/:space/appearance/assets?name=<file> — raw body (Content-Type of the file) or multipart `file`; name must match
 * SITE_ASSET_NAME_RE; 413 over the caps; 409 when the name exists unless `?replace=1`. Returns SiteAssetInfo. Committed as
 * `settings: add .sotai/assets/<name>`. DELETE /api/spaces/:space/appearance/assets/:name → 204, commit `settings: remove …`.
 *
 * Anonymous (404 unless the space is public):
 *   GET /api/public/spaces/:slug/site.css?v=<etag>     → text/css, sanitized, nosniff, ETag, Cache-Control public max-age=300
 *   GET /api/public/spaces/:slug/site-assets/:name      → the file (SVG with the sandbox CSP), immutable caching keyed by ?v=
 *   GET /robots.txt, GET /sitemap.xml                   → host-dependent (site host: that site; main host: Disallow /s/ /share/ /api/ + sitemaps of path-mode sites)
 *   GET /public/:slug/sitemap.xml                       → the sitemap of a path-mode site (lastmod = page updatedAt; restricted/.agent/_templates excluded)
 * Server-rendered <head> for every public page (SEO): <title> = page title (front matter `title` → H1 → file name) + " · " + site title,
 * meta description = front matter `description` → site description → excerpt, og:* (site_name = site title, image = front matter
 * `image`/`cover` → site ogImage), canonical = canonicalBase + page path, <html lang>, favicon, and `noindex` when indexing is off or the
 * page is `unlisted: true`. A page that does not exist on the site answers 404 (HTML shell with the status), not 200.
 */
export type AppearanceRoutes = never;

