import { test } from 'vitest';
import i18next from 'i18next';
import { Command, expect, given, role, scene, text } from 'foldkit/scene';
import { UI_LANGUAGES } from '../../../i18n/languages';
import { dateLocale } from '../../formatDate';
import { folder, makeTrashListFixture, readyTrashModel, trashScene } from './acceptance.steps';

test.each(UI_LANGUAGES)('TR-11 renders trash labels and dates in the current %s locale', locale => {
  const t = i18next.getFixedT(locale, 'app');
  scene(trashScene, given(readyTrashModel({ locale, list: { _tag: 'Ready', data: makeTrashListFixture({ items: [folder], total: 1 }), refreshing: false, failed: false } })),
    expect(role('heading', { level: 1, name: String(t('trash.title')) })).toExist(),
    expect(text(String(t('trash.kinds.folder')))).toExist(),
    expect(text(String(t('trash.unknownUser')))).toExist(),
    expect(text(new Date(folder.deletedAt).toLocaleString(dateLocale(locale)))).toExist(), Command.expectNone(),
  );
});
