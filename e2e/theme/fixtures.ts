import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './stack.ts';
import { sha, save } from './evidence.ts';

export const keys = [
  'background',
  'surface',
  'surface-muted',
  'foreground',
  'muted',
  'border',
  'accent',
  'accent-foreground',
  'accent-muted',
  'danger',
  'danger-foreground',
  'danger-muted',
  'warning',
  'warning-foreground',
  'warning-muted',
  'success',
  'success-foreground',
  'success-muted',
  'selection',
  'focus',
  'overlay',
] as const;

export const surfaces = ['background', 'surface', 'surface-muted'] as const;

export const states = ['accent', 'danger', 'warning', 'success'] as const;

export type Mode = 'light' | 'dark';

export type Palette = Record<(typeof keys)[number], string>;

export type Theme = {
  name: string;
  logo: string;
  darkLogo: string;
  favicon: string;
  font?: { family: string; file: string };
  light: Palette;
  dark: Palette;
  og: { background: string; foreground: string };
};

export type Fixture = { key: string; file: string; theme: Theme };

function palette(brand: boolean, dark: boolean): Palette {
  const background = dark ? (brand ? '#130c22' : '#111111') : brand ? '#faf5ff' : '#ffffff';
  const surface = dark ? (brand ? '#211330' : '#191919') : brand ? '#fff9f0' : '#fafafa';
  const surfaceMuted = dark ? (brand ? '#291938' : '#222222') : brand ? '#f0e4fa' : '#eeeeee';
  const foreground = dark ? '#ffffff' : '#111111';
  const accent = dark ? (brand ? '#e1aaff' : '#b0d4ff') : brand ? '#650090' : '#003f80';

  return {
    background,
    surface,
    'surface-muted': surfaceMuted,
    foreground,
    muted: dark ? '#cccccc' : '#444444',
    border: dark ? '#999999' : '#666666',
    accent,
    'accent-foreground': dark ? '#111111' : '#ffffff',
    'accent-muted': dark ? '#25152e' : '#f2e4ff',
    danger: dark ? '#ffaaaa' : '#900020',
    'danger-foreground': dark ? '#111111' : '#ffffff',
    'danger-muted': dark ? '#300b18' : '#ffeef0',
    warning: dark ? '#ffe080' : '#604000',
    'warning-foreground': dark ? '#111111' : '#ffffff',
    'warning-muted': dark ? '#2c2200' : '#fff4cc',
    success: dark ? '#99edb5' : '#005524',
    'success-foreground': dark ? '#111111' : '#ffffff',
    'success-muted': dark ? '#072b14' : '#e0ffe9',
    selection: dark ? '#45334d' : '#dec7ee',
    focus: accent,
    overlay: '#00000080',
  };
}

export function contrast(a: string, b: string) {
  const luminance = (s: string) => {
    const linear = [1, 3, 5].map((i) => Number.parseInt(s.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));

    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
  };

  const x = luminance(a),
    y = luminance(b);

  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

export function pairs(): [(typeof keys)[number], (typeof keys)[number], number][] {
  const result: ReturnType<typeof pairs> = [];

  for (const surface of surfaces) {
    for (const text of ['foreground', 'muted'] as const) result.push([text, surface, 4.5]);

    for (const ui of ['border', 'focus'] as const) result.push([ui, surface, 3]);
  }

  for (const state of states) {
    for (const surface of surfaces) result.push([state, surface, 4.5]);
    result.push([`${state}-foreground`, state, 4.5], [state, `${state}-muted`, 4.5]);
  }

  result.push(['foreground', 'selection', 4.5]);

  return result;
}

export function stateSurfaceFailure(source: Palette, state: (typeof states)[number], surface: (typeof surfaces)[number]): Palette {
  const palette = { ...source };

  for (const surface of surfaces) palette[surface] = '#000000';

  for (const role of ['foreground', 'muted', 'border', 'focus'] as const) palette[role] = '#767676';

  for (const state of states) {
    palette[state] = '#767676';
    palette[`${state}-foreground`] = '#000000';
    palette[`${state}-muted`] = '#000000';
  }

  palette.selection = '#000000';
  palette[state] = '#f87171';
  palette[surface] = '#ffffff';
  assert.deepEqual(
    pairs().filter(([a, b, min]) => contrast(palette[a], palette[b]) < min),
    [[state, surface, 4.5]],
    'state/surface mutant must fail only its target pair',
  );

  return palette;
}

export function generate(folder: string): Fixture[] {
  assert.equal(contrast('#000000', '#ffffff'), 21, 'contrast observer control');
  assert.equal(contrast('#555555', '#555555'), 1, 'contrast failure control');
  const fixtures: Fixture[] = [];

  for (const [key, brand] of [
    ['neutral', false],
    ['brand', true],
  ] as const) {
    const dir = path.join(folder, key);
    fs.mkdirSync(dir, { recursive: true });

    const theme: Theme = {
      name: brand ? 'Test Atlas' : 'Sotai',
      logo: 'logo.svg',
      darkLogo: 'logo-dark.svg',
      favicon: 'favicon.svg',
      light: palette(brand, false),
      dark: palette(brand, true),
      og: { background: brand ? '#650090' : '#ffffff', foreground: brand ? '#ffffff' : '#111111' },
    };

    for (const [asset, fill] of [
      ['logo.svg', brand ? '#650090' : '#111111'],
      ['logo-dark.svg', brand ? '#e1aaff' : '#eeeeee'],
      ['favicon.svg', brand ? '#005524' : '#666666'],
    ]) {
      fs.writeFileSync(
        path.join(dir, asset),
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><title>${key}-${asset}</title><path fill="${fill}" d="M4 4h40v40H4z"/><circle fill="#ffffff" cx="24" cy="24" r="10"/></svg>`,
      );
    }

    if (brand) {
      const fontDir = path.join(ROOT, 'node_modules/@excalidraw/excalidraw/dist/prod/fonts/Excalifont');
      const font = fs.readdirSync(fontDir).find((name) => name.includes('a88b72a24fb54c9f94e3b5fdaa7481c9') && name.endsWith('.woff2'));
      assert.ok(font, 'installed Excalidraw font fixture');
      fs.copyFileSync(path.join(fontDir, font), path.join(dir, 'font.woff2'));
      theme.font = { family: 'GateBrand', file: 'font.woff2' };
    }

    for (const mode of ['light', 'dark'] as const)
      for (const [a, b, min] of pairs()) assert.ok(contrast(theme[mode][a], theme[mode][b]) >= min, `${key}/${mode} fixture ${a}/${b} fails ${min}`);
    const file = path.join(dir, 'theme.json');
    fs.writeFileSync(file, JSON.stringify(theme, null, 2));
    fixtures.push({ key, theme, file });
  }

  save(
    path.dirname(folder),
    'fixtures.json',
    fixtures.map((f) => ({
      key: f.key,
      theme: f.theme,
      assets: Object.fromEntries(fs.readdirSync(path.dirname(f.file)).map((name) => [name, sha(fs.readFileSync(path.join(path.dirname(f.file), name)))])),
    })),
  );

  return fixtures;
}

export const markdown =
  '# Theme content sentinel\n\nStored body 742901. [Example](https://example.com).\n\n:status[Approved]{color=green}\n\n| Cell | Choice |\n| --- | --- |\n| <span class="sotai-bg-yellow">Yellow cell</span> | Plain |\n\n> [!warning] Caution\n> Preserved callout.\n';
