import { test } from 'vitest';
import i18next from 'i18next';
import { Command, expect, given, role, scene, text } from 'foldkit/scene';
import { UI_LANGUAGES } from '../../../i18n/languages';
import '../../i18n/register';
import { update } from './update';
import { view } from './view';
import { idleModel, makeImportJobFixture, openImportReport, resolveImportJob } from './acceptance.steps';

test.each(UI_LANGUAGES)('renders report states using the current %s locale', locale => {
  const t = i18next.getFixedT(locale, 'app');
  scene({ update, view }, given({ ...idleModel, locale }), openImportReport(),
    expect(role('heading', { name: String(t('onboarding.report.title')), level: 1 })).toExist(),
    expect(role('status')).toHaveText(String(t('onboarding.working'))),
    resolveImportJob(makeImportJobFixture(), 1, locale),
    expect(text(String(t('onboarding.report.imported')))).toExist(),
    expect(text(String(t('onboarding.report.skipped')))).toExist(),
    expect(text(String(t('onboarding.report.failed')))).toExist(),
    expect(role('link', { name: String(t('onboarding.report.back')) })).toHaveAttr('href', '/s/eng'),
    Command.expectNone(),
  );
});
