import { planBoardExportGlyphs, type ExportFont } from '../boardExportGlyphs';

export const EXPORT_FAMILIES: Record<ExportFont, string> = {
  notoSans: 'Board Export Noto Sans',
  notoArabic: 'Board Export Noto Arabic',
  notoEmoji: 'Board Export Noto Emoji',
};

export interface ExportTypography {
  text: (fontFamily: number, text: string) => string;
  family: (family: string) => string;
  font: (font: string) => string;
}

export function exportTypography(faces: readonly { family: string }[]): ExportTypography {
  const loaded = new Set(faces.map(face => face.family));

  const family = (value: string): string => {
    const base = value.split(',').map(part => part.trim())
      .filter(part => part !== 'sans-serif' && part !== 'monospace' && part !== 'Segoe UI Emoji');

    const arabic = loaded.has(EXPORT_FAMILIES.notoArabic) ? [JSON.stringify(EXPORT_FAMILIES.notoArabic)] : [];

    const rest = [EXPORT_FAMILIES.notoEmoji, EXPORT_FAMILIES.notoSans]
      .filter(name => loaded.has(name)).map(name => JSON.stringify(name));

    return [...arabic, ...base, ...rest].join(', ');
  };

  return {
    text(fontFamily, text) {
      const missing = planBoardExportGlyphs([{ fontFamily, text }]).missing;

      return missing.sort((a, b) => b.length - a.length).reduce((value, part) => value.replaceAll(part, '\uFFFD'), text);
    },
    family,
    font(value) {
      const index = value.indexOf('px ');

      return index < 0 ? value : value.slice(0, index + 3) + family(value.slice(index + 3));
    },
  };
}

export function withExportFontContext(context: CanvasRenderingContext2D, typography: ExportTypography): CanvasRenderingContext2D {
  return new Proxy(context, {
    get(target, property) {
      const value: unknown = Reflect.get(target, property, target);

      return typeof value === 'function' ? value.bind(target) : value;
    },
    set(target, property, value: unknown) {
      return Reflect.set(target, property, property === 'font' && typeof value === 'string' ? typography.font(value) : value, target);
    },
  });
}
