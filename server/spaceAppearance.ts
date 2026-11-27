import { query, queryOne } from './db/pool.js';
import { noteSpaceChange, transaction } from './authorization/store.js';
import { putAsset } from './assets.js';
import { readStoredFile } from './content/storedFiles.js';
/** Site and export settings use Postgres rows with etags.
 * Asset bytes use immutable blobs. Saves compare the editor's etags and
 * update all changed settings in one authorization transaction.
 */
import { createHash } from 'node:crypto';
import path from 'node:path';
import {
  APPEARANCE_DIR,
  PDF_CHROME_MAX_BYTES,
  SITE_ASSET_MAX_BYTES,
  SITE_ASSET_NAME_RE,
  SITE_ASSETS_MAX_TOTAL_BYTES,
  SITE_CSS_MAX_BYTES,
  siteSettingsSchema,
  type AppearanceFile,
  type AppearanceFileState,
  type PutAppearanceBody,
  type SiteAssetInfo,
  type SiteSettings,
  type SpaceAppearanceResponse,
} from '../shared/contracts.js';
import { sanitizeSiteCss, siteAssetNameFromRef } from '../shared/siteCss.js';
import { withSpaceLock } from './db/redis.js';
import { badRequest, conflict, HttpError, notFound } from './errors.js';
import { MAX_EXPORT_CSS_BYTES, sanitizeExportCss } from './export/css.js';
import { sanitizeSvgForEmbedding } from './export/headerFooterImages.js';
import { classifyForServing, contentDisposition, SANDBOX_CSP } from './safeServe.js';
import * as storage from './storage.js';

export const APPEARANCE_FILES: readonly AppearanceFile[] = ['site.json', 'site.css', 'export.css', 'pdf-header.html', 'pdf-footer.html'];
const ASSETS_DIR = 'assets';

/** 409 of a save whose etag no longer matches; carries the current state for the response body. */
export class AppearanceConflictError extends HttpError {
  constructor(public current: SpaceAppearanceResponse) {
    super(409, 'appearance settings changed');
  }
}

function sha1(data: string | Buffer): string {
  return createHash('sha1').update(data).digest('hex');
}

function byteLength(s: string): number {
  return Buffer.byteLength(s, 'utf8');
}

// ---------------------------------------------------------------------------
// paths (no symlinks, ever)
// ---------------------------------------------------------------------------


/** Repository-relative POSIX path of a file under `.sotai/` (`docs/.sotai/site.css` for a rootPath space). */
function repoRelPath(space: string, ...parts: string[]): string {
  return path.posix.join(APPEARANCE_DIR, ...parts);
}

type Kind = 'file' | 'dir';




/** A `.sotai/<file>` as text with its etag, or null (missing, a symlink, `.sotai` itself a symlink). Cached by mtime+size. */
async function readSotaiText(space: string, file: string): Promise<{content:string;etag:string}|null> {
  const row=await queryOne<{content:string}>('SELECT content FROM space_settings WHERE space_slug=$1 AND name=$2',[space,file]);
  return row ? {content:row.content,etag:sha1(row.content)} : null;
}
// ---------------------------------------------------------------------------
// assets
// ---------------------------------------------------------------------------

export function isValidAssetName(name: string): boolean {
  return SITE_ASSET_NAME_RE.test(name) && !name.includes('..');
}


interface AssetEntry {
  name: string;
  size: number;
  version: string;
}


/** The files of `.sotai/assets/` that may be served (valid names, plain files), sorted by name. */
async function listAssetEntries(space: string): Promise<AssetEntry[]> {
  const rows=await query<{path:string;size:string;sha256:string}>("SELECT path,size,sha256 FROM space_files WHERE space_slug=$1 AND starts_with(path,'.sotai/assets/') ORDER BY path",[space]);
  return rows.map(r=>({name:r.path.slice('.sotai/assets/'.length),size:Number(r.size),version:r.sha256})).filter(r=>isValidAssetName(r.name));
}
/** URL of an asset on the public site (works on every host of the site: the app answers /api on all of them). */
export function siteAssetUrl(slug: string, name: string, version?: string): string {
  return `/api/public/spaces/${encodeURIComponent(slug)}/site-assets/${encodeURIComponent(name)}${version ? `?v=${version}` : ''}`;
}

/** Size and cache version of one asset, or null when it does not exist / is not servable. */
export async function statSiteAsset(space: string, name: string): Promise<{size:number;version:string}|null> {
  if(!isValidAssetName(name)) return null;
  const row=await queryOne<{size:string;sha256:string}>('SELECT size,sha256 FROM space_files WHERE space_slug=$1 AND path=$2',[space,`.sotai/assets/${name}`]);
  return row ? {size:Number(row.size),version:row.sha256} : null;
}
const FONT_TYPES: Record<string, { magic: string; type: string }> = {
  woff2: { magic: 'wOF2', type: 'font/woff2' },
  woff: { magic: 'wOFF', type: 'font/woff' },
};
const IMAGE_TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  ico: 'image/x-icon',
  svg: 'image/svg+xml',
};

function extOf(name: string): string {
  return name.slice(name.lastIndexOf('.') + 1).toLowerCase();
}

/** The type the bytes really are when they match the name's extension; null for a mislabeled file. */
export function verifiedAssetType(name: string, bytes: Buffer): string | null {
  const ext = extOf(name);
  const font = FONT_TYPES[ext];
  if (font) return bytes.subarray(0, 4).toString('latin1') === font.magic ? font.type : null;
  const expected = IMAGE_TYPES[ext];
  if (!expected) return null;
  const policy = classifyForServing(name, bytes);
  return policy.contentType === expected ? expected : null;
}

export interface ServedAsset {
  bytes: Buffer;
  headers: Record<string, string>;
}

/** An asset with the headers to serve it: images inline (SVG under the sandbox CSP), fonts as font/*, everything nosniff. Null when absent or mislabeled. */
export async function readAsset(space: string, name: string): Promise<ServedAsset | null> {
  if (!(await statSiteAsset(space, name))) return null;
  const bytes = await readStoredFile(space, `.sotai/assets/${name}`);
  const type = verifiedAssetType(name, bytes);
  if (!type) return null;
  const headers: Record<string, string> = {
    'Content-Type': type,
    'X-Content-Type-Options': 'nosniff',
    'Content-Disposition': contentDisposition(true, name),
  };
  if (type === 'image/svg+xml') headers['Content-Security-Policy'] = SANDBOX_CSP;
  // Fonts are fetched in CORS mode; a site host loading them from its own origin needs nothing, other origins get nothing.
  return { bytes, headers };
}

/** `data:` URI of an asset for the PDF renderer (which loads nothing over the network), or null. */
async function assetDataUri(space: string, name: string): Promise<string | null> {
  const asset = await readAsset(space, name).catch(() => null);
  if (!asset) return null;
  const type = asset.headers['Content-Type'];
  // Same treatment as an SVG downloaded for a legacy template (headerFooterImages.ts).
  const bytes = type === 'image/svg+xml' ? Buffer.from(sanitizeSvgForEmbedding(asset.bytes.toString('utf8')), 'utf8') : asset.bytes;
  return `data:${type};base64,${bytes.toString('base64')}`;
}

// ---------------------------------------------------------------------------
// site.json / site.css as the public site uses them
// ---------------------------------------------------------------------------

/** site.json validated field by field: a broken field is dropped, the rest still applies. {} when absent or not JSON. */
function parseSiteSettingsLenient(content: string): SiteSettings {
  let value: unknown;
  try {
    value = JSON.parse(content);
  } catch {
    return {} as SiteSettings;
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {} as SiteSettings;
  let candidate = { ...(value as Record<string, unknown>) };
  for (let attempt = 0; attempt < 10; attempt++) {
    const parsed = siteSettingsSchema.safeParse(candidate);
    if (parsed.success) return parsed.data;
    const bad = new Set(parsed.error.issues.map((i) => String(i.path[0] ?? '')));
    if (bad.size === 0 || bad.has('')) return {} as SiteSettings;
    for (const key of bad) delete candidate[key];
    candidate = { ...candidate };
  }
  return {} as SiteSettings;
}

/** `.sotai/site.json` as the site applies it (invalid fields dropped); {} when there is none. */
export async function readSiteSettings(space: string): Promise<SiteSettings> {
  const file = await readSotaiText(space, 'site.json');
  return file ? parseSiteSettingsLenient(file.content) : ({} as SiteSettings);
}

export interface SiteCss {
  /** Sanitized stylesheet, asset names rewritten to versioned site-assets URLs. */
  css: string;
  /** sha1 of `css` (the ETag of the served file and the `?v=` of its URL). */
  etag: string;
  warnings: string[];
}

const siteCssCache = new Map<string, { key: string; value: SiteCss }>();

/** The sanitized site stylesheet, or null when `.sotai/site.css` does not exist. */
export async function readSiteCss(space: string): Promise<SiteCss | null> {
  const file = await readSotaiText(space, 'site.css');
  if (!file) return null;
  const assets = await listAssetEntries(space);
  const key = `${file.etag}|${assets.map((a) => `${a.name}:${a.version}`).join(',')}`;
  const hit = siteCssCache.get(space);
  if (hit && hit.key === key) return hit.value;
  const versions = new Map(assets.map((a) => [a.name, a.version] as const));
  const { css, warnings } = sanitizeSiteCss(file.content, { assetUrl: (name) => siteAssetUrl(space, name, versions.get(name)) });
  const value: SiteCss = { css, etag: sha1(css), warnings };
  siteCssCache.set(space, { key, value });
  return value;
}

// ---------------------------------------------------------------------------
// PDF: what the renderer reads
// ---------------------------------------------------------------------------

export interface PdfChromeSource {
  /** Raw (unsanitized) print stylesheet, header and footer; undefined when absent everywhere. */
  css?: string;
  headerHtml?: string;
  footerHtml?: string;
  /** Where each one came from. */
  cssSource: 'sotai' | 'none';
  headerSource: 'sotai' | 'none';
  footerSource: 'sotai' | 'none';
}

/** Per file: `.sotai/` first, then the legacy location. */
export async function readPdfChromeSource(space: string): Promise<PdfChromeSource> {
  const [css,header,footer]=await Promise.all([readSotaiText(space,'export.css'),readSotaiText(space,'pdf-header.html'),readSotaiText(space,'pdf-footer.html')]);
  return {css:css?.content,headerHtml:header?.content,footerHtml:footer?.content,cssSource:css?'sotai':'none',headerSource:header?'sotai':'none',footerSource:footer?'sotai':'none'};
}
const IMG_SRC_ATTR_RE = /(<img\b[^>]*?\ssrc\s*=\s*)(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;

/** `<img src="logo.png">` (a `.sotai/assets/` name) → the asset as a `data:` URI; other srcs untouched. */
export async function inlineAssetImages(space: string, html: string): Promise<string> {
  const names = new Set<string>();
  for (const m of html.matchAll(IMG_SRC_ATTR_RE)) {
    const name = siteAssetNameFromRef(m[2] ?? m[3] ?? m[4] ?? '');
    if (name) names.add(name);
  }
  if (names.size === 0) return html;
  const uris = new Map<string, string>();
  for (const name of names) {
    const uri = await assetDataUri(space, name);
    if (uri) uris.set(name, uri);
  }
  return html.replace(IMG_SRC_ATTR_RE, (whole, pre: string, dq?: string, sq?: string, bare?: string) => {
    const name = siteAssetNameFromRef(dq ?? sq ?? bare ?? '');
    const uri = name ? uris.get(name) : undefined;
    return uri ? `${pre}"${uri}"` : whole;
  });
}

const CSS_URL_RE = /url\(\s*(['"]?)([^'")]*)\1\s*\)/gi;

/** `url(logo.png)` / `url(assets/font.woff2)` in an already sanitized print stylesheet → `data:` URIs from `.sotai/assets/`. */
export async function inlineAssetUrlsInCss(space: string, css: string): Promise<string> {
  const names = new Set<string>();
  for (const m of css.matchAll(CSS_URL_RE)) {
    const name = siteAssetNameFromRef(m[2]);
    if (name) names.add(name);
  }
  if (names.size === 0) return css;
  const uris = new Map<string, string>();
  for (const name of names) {
    const uri = await assetDataUri(space, name);
    if (uri) uris.set(name, uri);
  }
  return css.replace(CSS_URL_RE, (whole, _q: string, target: string) => {
    const name = siteAssetNameFromRef(target);
    const uri = name ? uris.get(name) : undefined;
    return uri ? `url("${uri}")` : whole;
  });
}

// ---------------------------------------------------------------------------
// GET /api/spaces/:space/appearance
// ---------------------------------------------------------------------------

function siteJsonWarnings(content: string, assetNames: ReadonlySet<string>): string[] {
  let value: unknown;
  try {
    value = JSON.parse(content);
  } catch (err) {
    return [`site.json is not valid JSON: ${err instanceof Error ? err.message : String(err)}`];
  }
  const parsed = siteSettingsSchema.safeParse(value);
  if (!parsed.success) return parsed.error.issues.map((i) => `${i.path.join('.') || 'site.json'}: ${i.message}`);
  const warnings: string[] = [];
  for (const key of ['ogImage', 'favicon', 'logo'] as const) {
    const name = parsed.data[key];
    if (name && !assetNames.has(name)) warnings.push(`${key}: .sotai/assets/${name} does not exist`);
  }
  return warnings;
}

function exportCssWarnings(content: string): string[] {
  const { removed } = sanitizeExportCss(content);
  const warnings: string[] = [];
  if (removed.truncatedBytes > 0) warnings.push(`export.css is larger than ${Math.round(MAX_EXPORT_CSS_BYTES / 1024)} KB; the rest is cut`);
  if (removed.imports > 0) warnings.push(`@import is not allowed (${removed.imports} removed)`);
  if (removed.externalUrls > 0) warnings.push(`url() to other hosts is not loaded (${removed.externalUrls} replaced with none); use a file of .sotai/assets/`);
  return warnings;
}

function pdfHtmlWarnings(content: string, assetNames: ReadonlySet<string>): string[] {
  const warnings: string[] = [];
  if (byteLength(content) > PDF_CHROME_MAX_BYTES) warnings.push(`larger than ${Math.round(PDF_CHROME_MAX_BYTES / 1024)} KB`);
  if (/<\s*(script|iframe|object|embed|link|meta|base)\b/i.test(content)) warnings.push('script, iframe, object, embed, link, meta and base elements are removed');
  if (/\son[a-z]+\s*=/i.test(content)) warnings.push('on* event attributes are removed');
  const missing = new Set<string>();
  let external = 0;
  for (const m of content.matchAll(IMG_SRC_ATTR_RE)) {
    const src = (m[2] ?? m[3] ?? m[4] ?? '').trim();
    if (/^data:/i.test(src)) continue;
    const name = siteAssetNameFromRef(src);
    if (name) {
      if (!assetNames.has(name)) missing.add(name);
    } else {
      external++;
    }
  }
  if (external > 0) warnings.push(`${external} image(s) are not loaded: upload the file to .sotai/assets/ and use its name, e.g. <img src="logo.png">`);
  for (const name of missing) warnings.push(`.sotai/assets/${name} does not exist`);
  return warnings;
}

interface Inspection {
  response: SpaceAppearanceResponse;
}


async function inspect(space: string): Promise<Inspection> {
  const info = await storage.getSpaceInfo(space);
  if (!info) throw notFound('space');
  const isPublic = info.visibility === 'public';
  const assets = await listAssetEntries(space);
  const assetNames = new Set(assets.map((a) => a.name));
  const files: AppearanceFileState[] = [];
  for (const file of APPEARANCE_FILES) {
    const stored = await readSotaiText(space, file);
    const base = { file, path: repoRelPath(space, file) };
    let content = '';
    let state: Omit<AppearanceFileState, 'warnings' | 'file' | 'path'>;
    if (stored) {
      content = stored.content;
      state = { exists: true, etag: stored.etag, content, source: 'sotai' };
    } else {
      state = { exists: false, etag: null, content, source: 'none' };
    }
    let warnings: string[] = [];
    if (content.trim()) {
      if (file === 'site.json') warnings = siteJsonWarnings(content, assetNames);
      else if (file === 'site.css') warnings = sanitizeSiteCss(content, { assetUrl: (name) => siteAssetUrl(space, name) }).warnings;
      else if (file === 'export.css') warnings = exportCssWarnings(content);
      else warnings = pdfHtmlWarnings(content, assetNames);
    }
    files.push({ ...base, ...state, warnings });
  }
  return {
    response: {
      files,
      assets: assets.map((a) => ({ name: a.name, size: a.size, url: isPublic ? siteAssetUrl(space, a.name, a.version) : null })),
      isPublic,
    },
  };
}

export async function readAppearance(space: string): Promise<SpaceAppearanceResponse> {
  return (await inspect(space)).response;
}

// ---------------------------------------------------------------------------
// writes
// ---------------------------------------------------------------------------

/** A planned change, by path relative to the content root: text/bytes to write, null to delete. */
type Plan = Map<string, string | Buffer | null>;

const DATA_IMG_RE = /(<img\b[^>]*?\ssrc\s*=\s*)(["'])data:(image\/(?:png|jpeg|jpg|gif|webp|svg\+xml));base64,([A-Za-z0-9+/=\s]+)\2/gi;
const DATA_EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/svg+xml': 'svg' };

interface AssetPool {
  /** name -> bytes of every asset (existing on disk + planned), for dedupe and naming. */
  byName: Map<string, Buffer | null>;
  bySha: Map<string, string>;
}

async function loadAssetPool(space: string): Promise<AssetPool> {
  const pool: AssetPool = { byName: new Map(), bySha: new Map() };
  for (const entry of await listAssetEntries(space)) {
    const bytes = await readStoredFile(space, `.sotai/assets/${entry.name}`).catch(() => null);
    pool.byName.set(entry.name, bytes);
    if (bytes) pool.bySha.set(sha1(bytes), entry.name);
  }
  return pool;
}

/**
 * Moves every base64 `<img src="data:image/…">` of a PDF template into
 * `.sotai/assets/pdf-image-N.<ext>` (reusing an identical existing asset) and
 * points the tag at the name. Bytes that are not what their type says stay inline.
 */
function extractDataImages(html: string, pool: AssetPool, plan: Plan): string {
  return html.replace(DATA_IMG_RE, (whole, pre: string, _q: string, mime: string, b64: string) => {
    const bytes = Buffer.from(b64.replace(/\s+/g, ''), 'base64');
    const ext = DATA_EXT[mime.toLowerCase()];
    if (!ext || bytes.length === 0) return whole;
    const digest = sha1(bytes);
    let name = pool.bySha.get(digest);
    if (!name) {
      let n = 1;
      while (pool.byName.has(`pdf-image-${n}.${ext}`)) n++;
      const candidate = `pdf-image-${n}.${ext}`;
      if (!verifiedAssetType(candidate, bytes)) return whole;
      name = candidate;
      pool.byName.set(name, bytes);
      pool.bySha.set(digest, name);
      plan.set(path.posix.join(APPEARANCE_DIR, ASSETS_DIR, name), bytes);
    }
    return `${pre}"${name}"`;
  });
}

function assertAssetTotals(pool: AssetPool): void {
  let total = 0;
  for (const bytes of pool.byName.values()) {
    if (!bytes) continue;
    if (bytes.length > SITE_ASSET_MAX_BYTES) throw new HttpError(413, `an asset is larger than ${SITE_ASSET_MAX_BYTES / 1024 / 1024} MB`);
    total += bytes.length;
  }
  if (total > SITE_ASSETS_MAX_TOTAL_BYTES) throw new HttpError(413, `.sotai/assets/ would exceed ${SITE_ASSETS_MAX_TOTAL_BYTES / 1024 / 1024} MB`);
}

function validateChange(file: AppearanceFile, content: string): void {
  if (file === 'site.json') {
    let value: unknown;
    try {
      value = JSON.parse(content);
    } catch (err) {
      throw badRequest(`site.json is not valid JSON: ${err instanceof Error ? err.message : String(err)}`);
    }
    const parsed = siteSettingsSchema.safeParse(value);
    if (!parsed.success) {
      throw badRequest(`site.json: ${parsed.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`).join('; ')}`);
    }
    return;
  }
  if (file === 'site.css' && byteLength(content) > SITE_CSS_MAX_BYTES) throw new HttpError(413, `site.css is larger than ${SITE_CSS_MAX_BYTES / 1024} KB`);
  if (file === 'export.css' && byteLength(content) > MAX_EXPORT_CSS_BYTES) throw new HttpError(413, `export.css is larger than ${MAX_EXPORT_CSS_BYTES / 1024} KB`);
  if ((file === 'pdf-header.html' || file === 'pdf-footer.html') && byteLength(content) > PDF_CHROME_MAX_BYTES) {
    throw new HttpError(413, `${file} is larger than ${PDF_CHROME_MAX_BYTES / 1024} KB`);
  }
}


/** Applies a plan in one authorization transaction; an asset file write moves the space's index generation on (ADR 0025 R3). Returns the paths. */
async function applyPlan(space: string, plan: Plan): Promise<string[]> {
  return transaction(async () => {
    for(const [rel,value] of plan) {
      if(rel.startsWith('.sotai/assets/')) {
        noteSpaceChange(space);
        if(value===null) await query('DELETE FROM space_files WHERE space_slug=$1 AND path=$2',[space,rel]);
        else {
          const data=Buffer.isBuffer(value)?value:Buffer.from(value);
          const asset=await putAsset(data,{filename:path.posix.basename(rel),mime:''},null);
          await query(`INSERT INTO space_files(space_slug,path,size,mtime,sha256) VALUES($1,$2,$3,now(),$4)
            ON CONFLICT(space_slug,path) DO UPDATE SET size=EXCLUDED.size,mtime=EXCLUDED.mtime,sha256=EXCLUDED.sha256`,[space,rel,data.length,asset.sha256]);
        }
      } else {
        const name=rel.slice('.sotai/'.length);
        if(value===null) await query('DELETE FROM space_settings WHERE space_slug=$1 AND name=$2',[space,name]);
        else await query(`INSERT INTO space_settings(space_slug,name,content) VALUES($1,$2,$3)
          ON CONFLICT(space_slug,name) DO UPDATE SET content=EXCLUDED.content`,[space,name,value.toString()]);
      }
    }
    siteCssCache.delete(space);
    return [...plan.keys()];
  });
}
export interface AppearanceChange {
  file: AppearanceFile;
  content: string;
  etag: string | null;
}

/**
 * PUT /api/spaces/:space/appearance. Etag per file (409 with the current
 * state), validation (400/413), the legacy migration on the first PDF save,
 * then the writes and ONE commit of exactly those paths — all under the
 * space's lock, so the debounced auto-commit cannot slip in between.
 */
export async function writeAppearance(space: string, changes: PutAppearanceBody['changes']): Promise<SpaceAppearanceResponse> {
  if (!(await storage.spaceExists(space))) throw notFound('space');
  const seen = new Set<string>();
  for (const change of changes) {
    if (seen.has(change.file)) throw badRequest(`${change.file} is listed twice`);
    seen.add(change.file);
  }

  return withSpaceLock(space, async () => {
    const { response: current } = await inspect(space);
    for (const change of changes) {
      const state = current.files.find((f) => f.file === change.file)!;
      if (state.etag !== change.etag) throw new AppearanceConflictError(current);
    }

    const plan: Plan = new Map();
    const pool = await loadAssetPool(space);

    const contentFor = (file: AppearanceFile, content: string): string => {
      // Embedded images of a PDF template become assets (also what makes a legacy header with a big inline logo fit the cap).
      return file === 'pdf-header.html' || file === 'pdf-footer.html' ? extractDataImages(content, pool, plan) : content;
    };

    for (const change of changes) {
      const rel = path.posix.join(APPEARANCE_DIR, change.file);
      if (!change.content.trim()) {
        plan.set(rel, null);
        continue;
      }
      const content = contentFor(change.file, change.content);
      validateChange(change.file, content);
      plan.set(rel, content);
    }

    assertAssetTotals(pool);

    await applyPlan(space, plan);
    return (await inspect(space)).response;
  });
}

/** POST /api/spaces/:space/appearance/assets — caps, allowed names, the bytes must be what the extension says. */
export async function uploadAsset(space: string, actor: Pick<import('../shared/contracts.js').User, 'name' | 'email'>, name: string, bytes: Buffer, replace: boolean): Promise<SiteAssetInfo> {
  if (!(await storage.spaceExists(space))) throw notFound('space');
  if (!isValidAssetName(name)) throw badRequest('invalid asset name: letters, digits, dot, dash and underscore, ending in .png .jpg .jpeg .webp .gif .svg .ico .woff or .woff2');
  if (bytes.length === 0) throw badRequest('the file is empty');
  if (bytes.length > SITE_ASSET_MAX_BYTES) throw new HttpError(413, `an asset may be at most ${SITE_ASSET_MAX_BYTES / 1024 / 1024} MB`);
  if (!verifiedAssetType(name, bytes)) throw badRequest(`the file is not a valid .${extOf(name)}`);

  return withSpaceLock(space, async () => {
    const existing = await listAssetEntries(space);
    const same = existing.find((a) => a.name === name);
    if (same && !replace) throw conflict('an asset with this name already exists');
    const total = existing.reduce((sum, a) => sum + (a.name === name ? 0 : a.size), 0) + bytes.length;
    if (total > SITE_ASSETS_MAX_TOTAL_BYTES) throw new HttpError(413, `.sotai/assets/ may hold at most ${SITE_ASSETS_MAX_TOTAL_BYTES / 1024 / 1024} MB`);

    const rel = path.posix.join(APPEARANCE_DIR, ASSETS_DIR, name);
    const touched = await applyPlan(space, new Map([[rel, bytes]]));
    const st = await statSiteAsset(space, name);
    const info = await storage.getSpaceInfo(space);
    return { name, size: bytes.length, url: info?.visibility === 'public' ? siteAssetUrl(space, name, st?.version) : null };
  });
}

/** DELETE /api/spaces/:space/appearance/assets/:name. */
export async function deleteAsset(space: string, actor: Pick<import('../shared/contracts.js').User, 'name' | 'email'>, name: string): Promise<void> {
  if (!(await storage.spaceExists(space))) throw notFound('space');
  if (!isValidAssetName(name)) throw notFound('asset');
  await withSpaceLock(space, async () => {
    if (!(await statSiteAsset(space, name))) throw notFound('asset');
    const rel = path.posix.join(APPEARANCE_DIR, ASSETS_DIR, name);
    const touched = await applyPlan(space, new Map([[rel, null]]));
  });
}

// ---------------------------------------------------------------------------
// other settings files of `.sotai/` (wave 3: properties.json)
// ---------------------------------------------------------------------------

/** A plain file name directly under `.sotai/` that is not one of the appearance files above (those have their own API). */
function isSettingsFileName(file: string): boolean {
  return /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(file) && !file.includes('..') && !(APPEARANCE_FILES as readonly string[]).includes(file);
}

/** `.sotai/<file>` as text with its etag (sha1 of its bytes), or null — same no-symlink rules and cache as the appearance files. */
export async function readSotaiSettingsFile(space: string, file: string): Promise<{ content: string; etag: string } | null> {
  if (!isSettingsFileName(file)) return null;
  return readSotaiText(space, file);
}

/**
 * Writes one `.sotai/<file>` for another settings module (`properties.json`,
 * propertyTypes.ts) exactly the way an appearance save does: under the space's
 * lock, no symlink followed, an atomic write, ONE commit of exactly that path
 * (`settings: update .sotai/<file>`). `build` gets the file as it is now (or
 * null) and returns the new content — or null, or the same content, to leave it:
 * then nothing is written or committed. Returns whether a write happened.
 */
export async function writeSotaiSettingsFile(
  space: string,
  actor: Pick<import('../shared/contracts.js').User, 'name' | 'email'>,
  file: string,
  build: (current: { content: string; etag: string } | null) => string | null,
): Promise<boolean> {
  if (!isSettingsFileName(file)) throw badRequest(`not a settings file: ${file}`);
  return writeSotaiFile(space, actor, file, build);
}

/**
 * The one writer of `.sotai/` files other than the appearance set: settings
 * files (`properties.json`) and the page property sidecars (propsSidecar.ts,
 * `<path>.props.yaml` at any depth). Under the space's lock, no symlink
 * followed (`.sotai/` and every folder under it must be real directories), an
 * atomic write, ONE commit of exactly that path. `build` gets the file as it
 * is now (or null) and returns the new content; null, or the same content,
 * leaves it; '' deletes the file (`settings: remove .sotai/<rel>`) and the
 * folders it leaves empty. `build` may throw (a 409 of the caller): nothing is
 * written then. Returns whether the file changed.
 */
export async function writeSotaiFile(
  space: string,
  actor: Pick<import('../shared/contracts.js').User, 'name' | 'email'>,
  relUnderSotai: string,
  build: (current: { content: string; etag: string } | null) => string | null | Promise<string | null>,
): Promise<boolean> {
  const parts = relUnderSotai.split('/');
  if (parts.some((part) => part === '' || part === '.' || part === '..') || relUnderSotai.startsWith(`${ASSETS_DIR}/`)) {
    throw badRequest(`not a .sotai file: ${relUnderSotai}`);
  }
  if (!(await storage.spaceExists(space))) throw notFound('space');
  return withSpaceLock(space, async () => {
    const current = await readSotaiText(space, relUnderSotai);
    const next = await build(current);
    if (next === null || next === current?.content) return false;
    if (next === '' && !current) return false;
    const rel = path.posix.join(APPEARANCE_DIR, relUnderSotai);
    const touched = await applyPlan(space, new Map([[rel, next === '' ? null : next]]));
    return true;
  });
}


