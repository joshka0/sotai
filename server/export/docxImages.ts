import { readStoredFile } from '../content/storedFiles.js';
import { normalizeFilePath } from '../content/filePath.js';
import type { Image, Root } from 'mdast';
import { ImageRun } from 'docx';
import { visit } from 'unist-util-visit';
import { rasterizeSvg } from './pdf.js';
import { fitImage, probeImage, splitAltSize } from './imageSize.js';

const CONTENT_WIDTH_PX = 620;

export interface DocxContext {
  space: string;
  baseUrl: string;
  /** Images already read/rasterized, keyed by their resolved absolute path. */
  imageCache: Map<string, LoadedImage | null>;
}

interface LoadedImage {
  data: Buffer;
  /** What docx embeds it as — the library takes png, jpg, gif, bmp (WebP and SVG are converted to PNG first). */
  type: 'png' | 'jpg' | 'gif' | 'bmp';
  /** Natural size in CSS pixels. */
  width: number;
  height: number;
}

/** Loaded images by their mdast node, filled by `prepareImages` before rendering so the synchronous inline renderer can embed them. */
const resolvedImages = new WeakMap<object, LoadedImage | null>();

async function loadImage(ctx: DocxContext, url: string): Promise<LoadedImage | null> {
  const prefixes = [`${ctx.baseUrl}/files/${ctx.space}/`, `/files/${ctx.space}/`];
  const prefix = prefixes.find((p) => url.startsWith(p));

  if (!prefix) return null; // remote images are not fetched — same policy as the PDF path

  let relPath: string;

  try {
    relPath = decodeURIComponent(url.slice(prefix.length).split('#')[0].split('?')[0]);
  } catch {
    return null;
  }

  if (!normalizeFilePath(relPath)) return null;
  const abs = relPath;

  const cached = ctx.imageCache.get(abs);

  if (cached !== undefined) return cached;

  let result: LoadedImage | null = null;

  try {
    if (/\.svg$/i.test(relPath)) {
      // R23 addendum 3: SVG in DOCX is unreliable, so the board goes through
      // the same chromium the PDF path already needs, at 2x for legible labels.
      const svg = (await readStoredFile(ctx.space, relPath)).toString('utf8');
      const png = await rasterizeSvg(svg.replace(/^(?:\s*<!--\s*sotai-[a-z-]+:[^>]*-->)+\s*/i, ''));

      if (png) {
        const size = probeImage(png) ?? { width: CONTENT_WIDTH_PX, height: 400 };
        result = { data: png, type: 'png', width: size.width, height: size.height };
      }
    } else {
      const data = await readStoredFile(ctx.space, relPath);
      const probe = probeImage(data);

      if (probe && probe.type !== 'webp') {
        result = { data, type: probe.type, width: probe.width, height: probe.height };
      } else if (probe) {
        // WebP: docx cannot embed it and no image library is installed, so chromium (already needed for PDF) decodes it.
        const w = Math.min(probe.width, 4000);
        const h = Math.max(1, Math.round((probe.height * w) / Math.max(1, probe.width)));

        const png = await rasterizeSvg(
          `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><image width="${w}" height="${h}" href="data:image/webp;base64,${data.toString('base64')}"/></svg>`,
          w,
        );

        if (png) result = { data: png, type: 'png', width: probe.width, height: probe.height };
      }
    }
    // Anything else (AVIF, TIFF, ...) stays null: the caller prints a visible placeholder rather than dropping it.
  } catch {
    result = null;
  }

  ctx.imageCache.set(abs, result);

  return result;
}

/** Resolves every image in the tree up front (the inline renderer is synchronous). */
export async function prepareImages(tree: Root, ctx: DocxContext): Promise<void> {
  const images: Image[] = [];
  visit(tree, 'image', (node: Image) => {
    images.push(node);
  });

  for (const node of images) resolvedImages.set(node, await loadImage(ctx, node.url));
}

export function imageRunFor(node: Image): ImageRun | null {
  const loaded = resolvedImages.get(node);

  if (!loaded) return null;
  const { width, height } = splitAltSize(node.alt);

  return new ImageRun({
    type: loaded.type,
    data: loaded.data,
    transformation: fitImage(loaded, { width, height }, CONTENT_WIDTH_PX),
    altText: { name: 'image', description: splitAltSize(node.alt).alt || 'image', title: splitAltSize(node.alt).alt || 'image' },
  });
}

export function imageName(node: Image): string {
  const alt = splitAltSize(node.alt).alt;

  if (alt) return alt;

  try {
    return decodeURIComponent(node.url.split('#')[0].split('?')[0].split('/').pop() || node.url);
  } catch {
    return node.url;
  }
}

