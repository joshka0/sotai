import type { ThemePalette, ThemeToken } from '../../shared/theme.js';

function luminance(hex: string): number {
  const channel = (offset: number) => {
    const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;

    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };

  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

export function contrastRatio(a: string, b: string): number {
  const x = luminance(a), y = luminance(b);

  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

export function validateContrast(palette: ThemePalette, mode: string): void {
  const check = (foreground: ThemeToken, background: ThemeToken, minimum: number) => {
    const ratio = contrastRatio(palette[foreground], palette[background]);

    if (ratio < minimum) throw new Error(`${mode}.${foreground} on ${mode}.${background}: contrast ${ratio.toFixed(2)}:1 is below ${minimum}:1`);
  };

  for (const surface of ['background', 'surface', 'surface-muted'] as const) {
    for (const text of ['foreground', 'muted', 'accent', 'danger', 'warning', 'success'] as const) check(text, surface, 4.5);

    for (const border of ['border', 'focus'] as const) check(border, surface, 3);
  }

  for (const state of ['accent', 'danger', 'warning', 'success'] as const) {
    check(`${state}-foreground`, state, 4.5);
    check(state, `${state}-muted`, 4.5);
  }

  check('foreground', 'selection', 4.5);
}
