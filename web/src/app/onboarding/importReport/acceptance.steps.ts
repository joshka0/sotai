import { Effect, Layer } from 'effect';
import { Port, Runtime, Subscription as RuntimeSubscription } from 'foldkit';
import { Command, Subscription, expect, expectAll, inside, role, testId, all } from 'foldkit/scene';
import type { ImportJob } from '@shared/contracts';
import { LoadImportJob } from './command';
import { Message } from './message';
import { Model } from './model';
import { update } from './update';
import { view } from './view';
import { subscriptions } from './subscriptions';
import { ImportJobs } from './importJobs';
import { NavigationEffect } from '../../fk/uiEffects';
import { requestNavigation } from '../../fk/root/navigation';
import { NavigationRequest } from '../../fk/root/location';

export function makeImportJobFixture(overrides: Partial<ImportJob> = {}): ImportJob {
  return {
    id: 'job-a', status: 'done', total: 99, done: 97,
    currentTitle: null, error: null, targetSpace: 'eng', sourceKind: 'confluence', reasonCode: null, warnings: [],
    report: {
      counts: { imported: 2, skipped: 1, failed: 1, attachments: 0, bytes: 0 },
      imported: [
        { id: 'welcome', title: 'Welcome', url: '/s/eng/p/welcome' },
        { id: 'guide', title: 'Guide', url: '/s/eng/p/guide?mode=read#intro' },
      ],
      skipped: [{ title: 'Archive', reason: 'Already imported', reasonCode: 'unsupported_file' }],
      failed: [{ title: 'Restricted', reason: 'Source refused access', reasonCode: 'forbidden' }],
    },
    ...overrides,
  };
}

// The view model keeps report rows and display fields. Wire-only ingest
// metadata remains in makeImportJobFixture for request-boundary checks.
export function makeReportModelFixture(overrides: Partial<ImportJob> = {}): import('./model').ImportJob {
  const { sourceKind: _sourceKind, reasonCode: _reasonCode, ...job } = makeImportJobFixture(overrides);

  return { ...job, report: job.report === undefined ? undefined : {
    imported: job.report.imported, skipped: job.report.skipped, failed: job.report.failed,
  } };
}

export const idleModel: Model = {
  subject: 'owner', locale: 'en', jobId: '', generation: 0, state: { _tag: 'Idle' },
};

export const importedPages = testId('import-pages');

export const openImportReport = (jobId = 'job-a') => Subscription.emit(Message.ChangedRoute({ jobId }));

export const pollImportReport = (jobId = 'job-a', generation = 1) =>
  Subscription.emit(Message.Polled({ jobId, generation }));

export const loadImportJob = (jobId = 'job-a', generation = 1, locale = 'en') =>
  LoadImportJob({ jobId, generation, locale });

export const resolveImportJob = (job: ImportJob, generation = 1, locale = 'en') =>
  Command.resolveAllExact([
    loadImportJob(job.id, generation, locale),
    Message.LoadedJob({ jobId: job.id, generation, job }),
  ]);

export const failNextPoll = (text: string, jobId = 'job-a', generation = 1) =>
  Command.resolveAllExact([
    loadImportJob(jobId, generation),
    Message.FailedJob({ jobId, generation, text }),
  ]);

export const reportCounts = (imported: number, skipped: number, failed: number) => [
  expect(testId('import-imported-count')).toHaveText(String(imported)),
  expect(testId('import-skipped-count')).toHaveText(String(skipped)),
  expect(testId('import-failed-count')).toHaveText(String(failed)),
];

export const welcomeAndGuide = () => inside(importedPages,
  expectAll(all.role('link')).toHaveCount(2),
  expect(role('link', { name: 'Welcome' })).toHaveAttr('href', '/s/eng/p/welcome'),
  expect(role('link', { name: 'Guide' })).toHaveAttr('href', '/s/eng/p/guide?mode=read#intro'),
);

let nextRuntimeId = 0;

export function startImportReport(jobId = 'job-a', locale = 'en') {
  const wrapper = document.createElement('div');
  const container = document.createElement('div');
  container.id = `acceptance-report-${++nextRuntimeId}`;
  wrapper.append(container);
  document.body.append(wrapper);
  const inbound = Port.inbound(Message);
  const ports = { inbound: { message: inbound } };

  const handle = Runtime.embed(Runtime.makeElement({
    Model, init: () => update({ ...idleModel, locale }, Message.ChangedRoute({ jobId })),
    update, view, subscriptions: { ...subscriptions, ...RuntimeSubscription.make<Model, Message>()(() => ({ input: Port.subscriptionEntry(inbound, message => message) })) },
    resources: Layer.merge(ImportJobs.layer, Layer.succeed(NavigationEffect, NavigationEffect.of({
      navigate: url => Effect.promise(() => requestNavigation(NavigationRequest.Push({ url, state: null }))),
    }))), ports, container,
  }));

  return {
    changeRoute: (jobId: string) => handle.ports.message.send(Message.ChangedRoute({ jobId })),
    dispose: () => { handle.dispose(); wrapper.remove(); },
  };
}
