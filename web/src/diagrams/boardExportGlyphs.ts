import coverage from './native/fonts/coverage.json';
import type { BoardFontText } from './boardFontSelection';

export type ExportFont = keyof typeof coverage.export;

export interface ExportGlyphPlan {
  fonts: Record<ExportFont, string>;
  missing: string[];
}

const board = new Map(Object.entries(coverage.board).map(([id, ranges]) => [Number(id), ranges]));

const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

const ignorable = /[\p{Default_Ignorable_Code_Point}\n\r\t]/u;

const emoji = /[\p{Extended_Pictographic}\p{Regional_Indicator}]|[#*0-9]\uFE0F?\u20E3/u;

const arabic = /\p{Script_Extensions=Arabic}/u;

function covers(ranges: number[][] | undefined, point: number): boolean {
  if (!ranges) return false;
  let first = 0;
  let last = ranges.length - 1;

  while (first <= last) {
    const middle = Math.floor((first + last) / 2);
    const [start, end] = ranges[middle];

    if (point < start) last = middle - 1;
    else if (point > end) first = middle + 1;
    else return true;
  }

  return false;
}

export function planBoardExportGlyphs(texts: readonly BoardFontText[]): ExportGlyphPlan {
  const chosen: Record<ExportFont, Set<string>> = {
    notoSans: new Set(), notoArabic: new Set(), notoEmoji: new Set(),
  };

  const missing = new Set<string>();

  for (const { fontFamily, text } of texts) {
    const base = fontFamily === 5 ? [board.get(5), board.get(100)] : [board.get(fontFamily)];

    for (const { segment } of segmenter.segment(text)) {
      const points = [...segment].filter(character => !ignorable.test(character));

      if (!points.length) continue;
      const coversAll = (ranges: number[][] | undefined) => points.every(character => covers(ranges, character.codePointAt(0) ?? -1));

      const names: ExportFont[] = emoji.test(segment) ? ['notoEmoji', 'notoSans', 'notoArabic']
        : arabic.test(segment) ? ['notoArabic', 'notoSans', 'notoEmoji'] : ['notoSans', 'notoArabic', 'notoEmoji'];

      const preferred = (emoji.test(segment) || arabic.test(segment)) && coversAll(coverage.export[names[0]]) ? names[0] : null;

      if (!preferred && base.some(coversAll)) continue;
      const face = preferred ?? names.find(name => coversAll(coverage.export[name]));

      if (face) for (const character of segment) chosen[face].add(character);
      else {
        const unavailable = points.filter(character => {
          const point = character.codePointAt(0) ?? -1;

          return !base.some(ranges => covers(ranges, point)) && !names.some(name => covers(coverage.export[name], point));
        });

        if (unavailable.length) for (const character of unavailable) missing.add(character);
        else missing.add(segment);
      }
    }
  }

  return {
    fonts: {
      notoSans: [...chosen.notoSans].join(''),
      notoArabic: [...chosen.notoArabic].join(''),
      notoEmoji: [...chosen.notoEmoji].join(''),
    },
    missing: [...missing],
  };
}
