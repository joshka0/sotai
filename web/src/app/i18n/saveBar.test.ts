import { readFileSync } from 'node:fs';
import i18next from 'i18next';
import { expect, test } from 'vitest';
import { UI_LANGUAGES } from '../../i18n/languages';

test.each(UI_LANGUAGES)('%s save errors keep their own punctuation', async language => {
  const bundle = JSON.parse(readFileSync(new URL(`./saveBar/${language}.json`, import.meta.url), 'utf8'));
  const i18n = i18next.createInstance();
  await i18n.init({ lng: language, resources: { [language]: { translation: bundle } } });

  for (const reason of ['Try again.', 'Retry?', '再試行してください。', 'Repository locked']) {
    const text = i18n.t('spaceSettings.bar.notSaved', { reason });
    expect(text).toContain(reason);
    expect(text).not.toMatch(/[.!?。！？][.。]/);
  }
});
