import manifest from './native/fonts/manifest.json';

export interface BoardFontText { fontFamily: number; text: string }

export type BoardFontAsset = (typeof manifest)[number];

type Interval = readonly [number, number];

const fonts = manifest.map(asset => ({
  asset,
  ranges: asset.range?.split(',').map((part): Interval => {
    const [first, last = first] = part.trim().slice(2).split('-');

    return [Number.parseInt(first, 16), Number.parseInt(last, 16)];
  }) ?? null,
}));

export function selectBoardFonts(texts: readonly BoardFontText[]): BoardFontAsset[] {
  const characters = new Map<number, Set<number>>();

  const collect = (family: number, text: string) => {
    let points = characters.get(family);

    if (!points) { points = new Set(); characters.set(family, points); }

    for (const character of text) {
      const code = character.codePointAt(0);

      if (code !== undefined) points.add(code);
    }
  };

  for (const { fontFamily, text } of texts) {
    if (!text) continue;
    collect(fontFamily, text);

    if (fontFamily === 5) collect(100, text);
  }

  return fonts.filter(({ asset, ranges }) => {
    const points = characters.get(asset.id);

    if (!points?.size) return false;

    if (!ranges) return true;

    for (const code of points) {
      if (ranges.some(([start, end]) => code >= start && code <= end)) return true;
    }

    return false;
  }).map(({ asset }) => asset);
}
