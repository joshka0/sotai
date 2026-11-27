import { selectBoardFonts, type BoardFontAsset, type BoardFontText } from '../boardFontSelection';
import { abortable } from './abortable';

const urls = import.meta.glob<string>('./fonts/assets/*/*.woff2', { eager: true, query: '?url&no-inline', import: 'default' });

const loadedByDocument = new WeakMap<Document, Map<string, LoadedFont>>();

export interface LoadedFont { asset: BoardFontAsset; bytes: ArrayBuffer }

function check(signal: AbortSignal): void {
  if (signal.aborted) throw new DOMException('Board font loading was cancelled', 'AbortError');
}

function base64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunks: string[] = [];

  for (let index = 0; index < bytes.length; index += 8192) {
    chunks.push(String.fromCharCode(...bytes.subarray(index, index + 8192)));
  }

  return btoa(chunks.join(''));
}

async function loadFont(asset: BoardFontAsset, doc: Document, signal: AbortSignal): Promise<LoadedFont> {
  check(signal);
  let loaded = loadedByDocument.get(doc);

  if (!loaded) { loaded = new Map(); loadedByDocument.set(doc, loaded); }

  const cached = loaded.get(asset.file);

  if (cached) return cached;
  const location = urls[`./fonts/assets/${asset.file}`];

  if (!location || new URL(location, doc.baseURI).origin !== new URL(doc.baseURI).origin) {
    throw new Error('Board font asset is unavailable');
  }

  const response = await abortable(fetch(location, { credentials: 'same-origin', signal }), signal);

  if (!response.ok) throw new Error('Board font asset could not be loaded');
  const bytes = await abortable(response.arrayBuffer(), signal);
  check(signal);
  const descriptors: FontFaceDescriptors = { weight: asset.weight };

  if (asset.range) descriptors.unicodeRange = asset.range;
  const face = new FontFace(asset.family, bytes, descriptors);
  await abortable(face.load(), signal);
  check(signal);
  const existing = loaded.get(asset.file);

  if (existing) return existing;
  doc.fonts.add(face);
  const result = { asset, bytes };
  loaded.set(asset.file, result);

  return result;
}

export function loadBoardFonts(texts: readonly BoardFontText[], doc: Document, signal: AbortSignal): Promise<LoadedFont[]> {
  return loadAssets(selectBoardFonts(texts), doc, signal);
}

async function loadAssets(assets: readonly BoardFontAsset[], doc: Document, signal: AbortSignal): Promise<LoadedFont[]> {
  const results: LoadedFont[] = new Array(assets.length);
  let next = 0;

  const worker = async () => {
    while (next < assets.length) {
      const index = next++;
      results[index] = await loadFont(assets[index], doc, signal);
    }
  };

  await Promise.all(Array.from({ length: Math.min(4, assets.length) }, worker));
  check(signal);

  return results;
}

export function inlineBoardFonts(fonts: readonly LoadedFont[]): string {
  return fonts.map(({ asset, bytes }) => {
    const range = asset.range ? `unicode-range:${asset.range};` : '';

    return `@font-face{font-family:${JSON.stringify(asset.family)};src:url(data:font/woff2;base64,${base64(bytes)}) format('woff2');font-weight:${asset.weight};${range}}`;
  }).join('\n');
}
