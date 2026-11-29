import { beforeAll, test } from 'vitest';
import i18next from 'i18next';
import { all, Command, expect, expectAll, given, inside, nth, role, scene, Subscription, testId, text } from 'foldkit/scene';
import { Message } from './message';
import { update } from './update';
import { view } from './view';
import { idleModel, makeImportJobFixture, openImportReport, resolveImportJob, pollImportReport, failNextPoll, reportCounts } from './acceptance.steps';
import { UI_LANGUAGES } from '../../../i18n/languages';
import '../../i18n/register';

beforeAll(async () => { await i18next.changeLanguage('en'); });

for (const locale of UI_LANGUAGES) for (const hasReport of [false, true]) test(`merged job error retains localized label and report rows (${locale}, report=${hasReport})`, () => {
  const t = i18next.getFixedT(locale, 'app');
  scene({ update, view }, given({ ...idleModel, locale }), openImportReport(),
    resolveImportJob(makeImportJobFixture({ status: 'error', error: 'Server import stopped', ...(hasReport ? {} : { report: undefined }) }), 1, locale),
    expect(role('alert')).toHaveText(String(t('importReport.error', { error: 'Server import stopped' }))),
    expect(role('status')).not.toExist(),
    ...(hasReport ? reportCounts(2, 1, 1) : [expect(testId('import-pages')).not.toExist()]),
    ...(hasReport ? [expect(text('Restricted: Source refused access')).toExist(), expect(text('Archive: Already imported')).toExist()] : []),
    pollImportReport(), Command.expectNone());
});

for (const locale of UI_LANGUAGES) test(`merged report sections and warnings keep order, duplicates and stable identifiers (${locale})`, () => {
  const t = i18next.getFixedT(locale, 'app');
  scene({ update, view }, given({ ...idleModel, locale }), openImportReport(),
    resolveImportJob(makeImportJobFixture({ warnings: ['First warning', 'Second warning', 'First warning'] }), 1, locale),
    expect(role('heading', { name: String(t('importReport.failed')), level: 2 })).toExist(),
    expect(role('heading', { name: String(t('importReport.skipped')), level: 2 })).toExist(),
    expect(role('heading', { name: String(t('importReport.warnings')), level: 2 })).toExist(),
    inside(testId('import-skipped'), expectAll(all.role('listitem')).toHaveCount(1), expect(text('Archive: Already imported')).toExist()),
    inside(testId('import-warnings'), expectAll(all.role('listitem')).toHaveCount(3), expect(nth(all.role('listitem'), 0)).toHaveText('First warning'), expect(nth(all.role('listitem'), 1)).toHaveText('Second warning'), expect(nth(all.role('listitem'), 2)).toHaveText('First warning')),
    Command.expectNone());
});

test.each([undefined, []])('empty or absent warning list %j shows no warning heading or rows; empty sections have no headings', warnings => {
  scene({ update, view }, given(idleModel), openImportReport(),
    resolveImportJob(makeImportJobFixture({ warnings, report: { imported: [], skipped: [], failed: [], counts: { imported: 0, skipped: 0, failed: 0, attachments: 0, bytes: 0 } } })),
    expect(role('heading', { name: 'Warnings', level: 2 })).not.toExist(), expect(testId('import-warnings')).not.toExist(),
    expect(role('heading', { name: 'Failed pages', level: 2 })).not.toExist(), expect(role('heading', { name: 'Skipped files', level: 2 })).not.toExist(),
    ...reportCounts(0, 0, 0), Command.expectNone());
});

test('poll failure retains active job error and warnings; a later route and late messages cannot expose them', () => {
  const job = makeImportJobFixture({ status: 'error', error: 'Specific job error', warnings: ['Specific job warning'] });
  // A refresh may already be in flight when a terminal job arrives.
  const loaded = { ...idleModel, jobId: 'job-a', generation: 1, state: { _tag: 'Loaded' as const, job, pending: true } };
  const errorText = String(i18next.getFixedT('en', 'app')('importReport.error', { error: job.error }));
  scene({ update, view }, given(loaded),
    Command.expectNone(),
    Subscription.emit(Message.FailedJob({ jobId: 'job-a', generation: 1, text: 'Refresh unavailable' })),
    expect(text(errorText)).toExist(), expect(text('Specific job warning')).toExist(), expect(text('Refresh unavailable')).toExist(),
    Subscription.emit(Message.LoadedJob({ jobId: 'wrong', generation: 1, job: makeImportJobFixture({ id: 'wrong', error: 'Foreign error', warnings: ['Foreign warning'] }) })),
    expect(text(errorText)).toExist(), expect(text('Specific job warning')).toExist(), expect(text('Foreign warning')).not.toExist(),
    openImportReport('job-b'),
    expect(text('Specific job warning')).not.toExist(), expect(text(errorText)).not.toExist(),
    failNextPoll('Not found.', 'job-b', 2),
    expect(role('alert')).toHaveText('Not found.'),
    Subscription.emit(Message.LoadedJob({ jobId: 'job-a', generation: 1, job })),
    expect(text('Specific job warning')).not.toExist(), expect(text(errorText)).not.toExist(),
    expect(role('alert')).toHaveText('Not found.'), Command.expectNone());
});
