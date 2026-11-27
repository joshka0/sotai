import { expect, it } from 'vitest';
import { chooseUiLanguage, toUiLanguage } from './languages';

// Red on this branch: toUiLanguage reads the first two letters of any value.
it('a three-letter language code is not read by its first two letters: est (Estonian) is not Spanish', () => {
  expect(toUiLanguage('est')).not.toBe('es');
  expect(chooseUiLanguage({ browser: ['est', 'pl'] })).not.toBe('es');
});
