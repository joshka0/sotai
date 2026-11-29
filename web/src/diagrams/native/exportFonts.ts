import { init, subset } from 'hb-subset-wasm';
import wasmUrl from 'hb-subset-wasm/hb-subset.wasm?url&no-inline';
import sansUrl from '@expo-google-fonts/noto-sans/400Regular/NotoSans_400Regular.ttf?url&no-inline';
import arabicUrl from '@expo-google-fonts/noto-sans-arabic/400Regular/NotoSansArabic_400Regular.ttf?url&no-inline';
import emojiUrl from '@expo-google-fonts/noto-emoji/400Regular/NotoEmoji_400Regular.ttf?url&no-inline';
import type { ExportFont, ExportGlyphPlan } from '../boardExportGlyphs';
import { abortable } from './abortable';
import { EXPORT_FAMILIES } from './exportTypography';

const assets: Record<ExportFont, { family: string; url: string }> = {
  notoSans: { family: EXPORT_FAMILIES.notoSans, url: sansUrl },
  notoArabic: { family: EXPORT_FAMILIES.notoArabic, url: arabicUrl },
  notoEmoji: { family: EXPORT_FAMILIES.notoEmoji, url: emojiUrl },
};

const names: ExportFont[] = ['notoSans', 'notoArabic', 'notoEmoji'];

export interface ExportSubset {
  family: string;
  bytes: ArrayBuffer;
  range: string;
  face: FontFace;
}

function localUrl(value: string, doc: Document): URL {
  const result = new URL(value, doc.baseURI);

  if (result.origin !== new URL(doc.baseURI).origin) throw new Error('Board export font asset is unavailable');

  return result;
}

let initialization: Promise<void> | null = null;

function initialize(doc: Document): Promise<void> {
  if (initialization) return initialization;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);

  const attempt = (async () => {
    const response = await fetch(localUrl(wasmUrl, doc), { credentials: 'same-origin', signal: controller.signal });

    if (!response.ok) throw new Error('Board export subsetter is unavailable');
    await init(await response.arrayBuffer());
  })().finally(() => clearTimeout(timer));

  initialization = attempt;
  void attempt.catch(() => { if (initialization === attempt) initialization = null; });

  return attempt;
}

function unicodeRange(text: string): string {
  const points = [...new Set([...text].map(character => character.codePointAt(0) ?? -1))].filter(point => point >= 0).sort((a, b) => a - b);
  const ranges: [number, number][] = [];

  for (const point of points) {
    const previous = ranges.at(-1);

    if (previous && previous[1] + 1 === point) previous[1] = point;
    else ranges.push([point, point]);
  }

  return ranges.map(([first, last]) => `U+${first.toString(16)}${first === last ? '' : `-${last.toString(16)}`}`).join(',');
}

export function createExportFontLoader(doc: Document, signal: AbortSignal) {
  const sources = new Map<ExportFont, Promise<ArrayBuffer>>();

  const source = (name: ExportFont): Promise<ArrayBuffer> => {
    const previous = sources.get(name);

    if (previous) return previous;

    const request = (async () => {
      const response = await fetch(localUrl(assets[name].url, doc), { credentials: 'same-origin', signal });

      if (!response.ok) throw new Error('Board export font is unavailable');

      return await response.arrayBuffer();
    })();

    sources.set(name, request);

    return request;
  };

  return async (plan: ExportGlyphPlan): Promise<ExportSubset[]> => {
    const selected = names.filter(name => plan.fonts[name]);

    if (!selected.length) return [];
    await abortable(initialize(doc), signal);
    const output: ExportSubset[] = [];

    for (const name of selected) {
      const data = await abortable(source(name), signal);
      const result = await abortable(subset(data, { text: plan.fonts[name], layoutFeatures: '*' }), signal);
      const bytes = new ArrayBuffer(result.byteLength);
      new Uint8Array(bytes).set(result);
      const range = unicodeRange(plan.fonts[name]);
      const face = new FontFace(assets[name].family, bytes, { unicodeRange: range });
      await abortable(face.load(), signal);

      if (signal.aborted) throw new DOMException('Board export font loading was cancelled', 'AbortError');
      output.push({ family: assets[name].family, bytes, range, face });
    }

    return output;
  };
}

export function withExportFonts<T>(doc: Document, fonts: readonly ExportSubset[], render: () => T): T {
  for (const font of fonts) doc.fonts.add(font.face);

  try { return render(); }
  finally { for (const font of fonts) doc.fonts.delete(font.face); }
}

export function inlineExportFonts(fonts: readonly ExportSubset[]): string {
  return fonts.map(font => {
    const bytes = new Uint8Array(font.bytes);
    const chunks: string[] = [];

    for (let index = 0; index < bytes.length; index += 8192) chunks.push(String.fromCharCode(...bytes.subarray(index, index + 8192)));

    return `@font-face{font-family:${JSON.stringify(font.family)};src:url(data:font/ttf;base64,${btoa(chunks.join(''))}) format('truetype');unicode-range:${font.range};}`;
  }).join('\n');
}
