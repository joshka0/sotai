import { describe, expect, it } from 'vitest';
import neutral from '../../themes/sotai/theme.json';
import { themeSchema } from '../../shared/theme.js';
import { validateContrast } from './contrast.js';

describe('theme text boundaries', () => {
  for (const name of [' ', '\u00a0', '\u200b', 'Atlas\u202eWiki', 'Atlas\u0085Wiki']) {
    it(`rejects invisible or control name ${JSON.stringify(name)}`, () => {
      const result = themeSchema.safeParse({ ...neutral, name });
      expect(result.success).toBe(false);

      if (!result.success) expect(result.error.issues[0].path).toEqual(['name']);
    });
  }

  it('trims a visible Unicode product name', () => {
    expect(themeSchema.parse({ ...neutral, name: '  Atlas Équipe  ' }).name).toBe('Atlas Équipe');
  });
});

describe('state text on UI surfaces', () => {
  for (const state of ['accent', 'danger', 'warning', 'success'] as const) {
    for (const surface of ['background', 'surface', 'surface-muted'] as const) {
      it(`rejects low-contrast ${state} text on ${surface}`, () => {
        // Gray text passes on white, but fails on the selected light-gray panel.
        const palette = { ...neutral.light, background: '#ffffff', surface: '#ffffff', 'surface-muted': '#ffffff', [surface]: '#eeeeee', [state]: '#757575', [`${state}-foreground`]: '#ffffff', [`${state}-muted`]: '#ffffff' };
        expect(() => validateContrast(palette, 'light')).toThrow(`light.${state} on light.${surface}`);
      });
    }
  }

  it('accepts both shipped Sotai palettes', () => {
    expect(() => validateContrast(neutral.light, 'light')).not.toThrow();
    expect(() => validateContrast(neutral.dark, 'dark')).not.toThrow();
  });
});
