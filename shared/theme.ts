import { z } from 'zod';

const colour = z.string().regex(/^#[0-9a-f]{6}$/i, 'expected #RRGGBB');

export const themePaletteSchema = z.strictObject({
  background: colour,
  surface: colour,
  'surface-muted': colour,
  foreground: colour,
  muted: colour,
  border: colour,
  accent: colour,
  'accent-foreground': colour,
  'accent-muted': colour,
  danger: colour,
  'danger-foreground': colour,
  'danger-muted': colour,
  warning: colour,
  'warning-foreground': colour,
  'warning-muted': colour,
  success: colour,
  'success-foreground': colour,
  'success-muted': colour,
  selection: colour,
  focus: colour,
  overlay: z.string().regex(/^#[0-9a-f]{6}(?:[0-9a-f]{2})?$/i, 'expected #RRGGBB or #RRGGBBAA'),
});

export const themeSchema = z.strictObject({
  name: z.string().regex(/^[^<>\p{Cc}\p{Cf}]*$/u, 'product name cannot contain markup, control or format characters').trim().min(1, 'product name must contain visible text').max(100),
  logo: z.string().min(1),
  darkLogo: z.string().min(1).optional(),
  favicon: z.string().min(1),
  font: z.strictObject({
    family: z.string().regex(/^[a-z][a-z0-9 -]{0,79}$/i, 'expected a font family name'),
    file: z.string().min(1),
  }).optional(),
  light: themePaletteSchema,
  dark: themePaletteSchema,
  og: z.strictObject({ background: colour, foreground: colour }),
});

export type InstanceTheme = z.infer<typeof themeSchema>;

export type ThemePalette = z.infer<typeof themePaletteSchema>;

export type ThemeToken = keyof ThemePalette;

export const DEFAULT_FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
