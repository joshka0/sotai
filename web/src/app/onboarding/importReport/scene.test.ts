import { beforeAll, describe, test } from 'vitest';
import i18next from 'i18next';
import { all, click, Command, expect, expectAll, given, inside, role, scene, text } from 'foldkit/scene';
import '../../i18n/register';
import { Navigate } from './command';
import { Message } from './message';
import { update } from './update';
import { view } from './view';
import {
  failNextPoll, idleModel, importedPages, loadImportJob, makeImportJobFixture,
  openImportReport, pollImportReport, reportCounts, resolveImportJob, welcomeAndGuide,
} from './acceptance.steps';

beforeAll(async () => { await i18next.changeLanguage('en'); });

describe('import report user stories', () => {
  test('opens the requested report, then follows each imported page and the destination', () => {
    scene({ update, view }, given(idleModel),
      openImportReport(),
      expect(role('heading', { name: 'Import report', level: 1 })).toExist(),
      expect(role('status')).toHaveText('Working…'),
      expect(importedPages).not.toExist(),
      Command.expectExact(loadImportJob()),
      resolveImportJob(makeImportJobFixture()),
      ...reportCounts(2, 1, 1), welcomeAndGuide(),
      expect(role('status')).not.toExist(),
      expect(role('alert')).not.toExist(),
      Command.expectNone(),
      inside(importedPages, click(role('link', { name: 'Welcome' }))),
      Command.expectExact(Navigate({ url: '/s/eng/p/welcome' })),
      Command.resolveAllExact([Navigate({ url: '/s/eng/p/welcome' }), Message.SentNavigation()]),
      inside(importedPages, click(role('link', { name: 'Guide' }))),
      Command.expectExact(Navigate({ url: '/s/eng/p/guide?mode=read#intro' })),
      Command.resolveAllExact([Navigate({ url: '/s/eng/p/guide?mode=read#intro' }), Message.SentNavigation()]),
      expect(role('link', { name: 'Back to workspace' })).toHaveAttr('href', '/s/eng'),
      click(role('link', { name: 'Back to workspace' })),
      Command.expectExact(Navigate({ url: '/s/eng' })),
      Command.resolveAllExact([Navigate({ url: '/s/eng' }), Message.SentNavigation()]),
      Command.expectNone(),
    );
  });

  test('keeps every failed and skipped row with its title and reason after a failed import', () => {
    scene({ update, view }, given(idleModel), openImportReport(),
      resolveImportJob(makeImportJobFixture({ status: 'error', error: 'Import stopped' })),
      ...reportCounts(2, 1, 1), welcomeAndGuide(),
      expect(text('Restricted: Source refused access')).toExist(),
      expect(text('Archive: Already imported')).toExist(),
      expectAll(all.role('listitem')).toHaveCount(4), Command.expectNone(),
      pollImportReport(), Command.expectNone(),
    );
  });

  test('shows zero for empty arrays and creates no report rows', () => {
    scene({ update, view }, given(idleModel), openImportReport(),
      resolveImportJob(makeImportJobFixture({ report: { counts: { imported: 0, skipped: 0, failed: 0, attachments: 0, bytes: 0 }, imported: [], skipped: [], failed: [] } })),
      ...reportCounts(0, 0, 0),
      expectAll(all.role('listitem')).toHaveCount(0),
      expectAll(all.role('link')).toHaveCount(1), Command.expectNone(),
    );
  });

  test('returns home when the job has no target space', () => {
    scene({ update, view }, given(idleModel), openImportReport(),
      resolveImportJob(makeImportJobFixture({ targetSpace: null })),
      expect(role('link', { name: 'Back to workspace' })).toHaveAttr('href', '/'),
      click(role('link', { name: 'Back to workspace' })),
      Command.expectExact(Navigate({ url: '/' })),
      Command.resolveAllExact([Navigate({ url: '/' }), Message.SentNavigation()]),
      Command.expectNone(),
    );
  });

  test.each(['queued', 'running'] as const)('%s jobs show a later poll update and stop on completion', status => {
    scene({ update, view }, given(idleModel), openImportReport(),
      resolveImportJob(makeImportJobFixture({ status, report: undefined })),
      expect(role('status')).toHaveText('Working…'), Command.expectNone(),
      pollImportReport(), Command.expectExact(loadImportJob()),
      resolveImportJob(makeImportJobFixture()),
      ...reportCounts(2, 1, 1), welcomeAndGuide(), Command.expectNone(),
      pollImportReport(), Command.expectNone(),
    );
  });

  test('a failed poll keeps the loaded counts and links beside the alert', () => {
    scene({ update, view }, given(idleModel), openImportReport(),
      resolveImportJob(makeImportJobFixture({ status: 'running' })),
      ...reportCounts(2, 1, 1), welcomeAndGuide(), Command.expectNone(),
      pollImportReport(), failNextPoll('The network is unavailable.'),
      expect(role('alert')).toHaveText('The network is unavailable.'),
      ...reportCounts(2, 1, 1), welcomeAndGuide(),
      expect(text('Archive: Already imported')).toExist(),
      expect(text('Restricted: Source refused access')).toExist(),
      expect(role('link', { name: 'Back to workspace' })).toHaveAttr('href', '/s/eng'),
      Command.expectNone(),
    );
  });

  test('clears the previous report while another job loads and when that request fails', () => {
    scene({ update, view }, given(idleModel), openImportReport(),
      resolveImportJob(makeImportJobFixture()), welcomeAndGuide(), Command.expectNone(),
      openImportReport('job-b'), expect(importedPages).not.toExist(),
      expect(text('Restricted: Source refused access')).not.toExist(),
      Command.expectExact(loadImportJob('job-b', 2)),
      failNextPoll('Not found.', 'job-b', 2),
      expect(role('alert')).toHaveText('Not found.'),
      expect(role('status')).not.toExist(), expect(importedPages).not.toExist(),
      Command.expectNone(), pollImportReport('job-b', 2), Command.expectNone(),
    );
  });

  test.each(['done', 'error'] as const)('%s without a report shows an alert instead of endless progress', status => {
    scene({ update, view }, given(idleModel), openImportReport(),
      resolveImportJob(makeImportJobFixture({ status, report: undefined })),
      expect(role('alert')).toHaveText('Something went wrong.'),
      expect(role('status')).not.toExist(), expect(importedPages).not.toExist(),
      Command.expectNone(), pollImportReport(), Command.expectNone(),
    );
  });
});
