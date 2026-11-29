// @vitest-environment jsdom
/** The kit Kbd (HeroUI): a real <kbd> whose command key is written for the reader's platform. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('Kbd', () => {
  describe.each([
    ['MacIntel', '⌘K'],
    ['iPhone', '⌘K'],
    ['iPad', '⌘K'],
    ['Win32', 'Ctrl K'],
    ['Linux x86_64', 'Ctrl K'],
  ])('on %s', (platform, text) => {
    let Kbd: typeof import('./Kbd')['Kbd'];
    beforeEach(async () => {
      vi.resetModules();
      vi.stubGlobal('navigator', { platform, userAgent: platform });
      ({ Kbd } = await import('./Kbd'));
    });
    it(`it reads ${text}`, () => {
      const { container } = render(<Kbd mod="K" />);
      const kbd = container.querySelector('kbd');
      expect(kbd).toBeTruthy();
      expect(kbd!.textContent).toBe(text);
    });
  });
});
