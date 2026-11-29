import { expect, test } from 'vitest';
import { Command, given, message, model, story } from 'foldkit/story';
import { Message } from './message';
import type { Model } from './model';
import { update } from './update';
import { idleModel, loadImportJob, makeImportJobFixture, makeReportModelFixture } from './acceptance.steps';

test('a response from an earlier visit to the same job cannot replace the new visit', () => {
  story(update, given(idleModel),
    message(Message.ChangedRoute({ jobId: 'job-a' })),
    Command.expectExact(loadImportJob()),
    Command.resolveAllExact([loadImportJob(), Message.LoadedJob({ jobId: 'job-a', generation: 1, job: makeImportJobFixture() })]),
    message(Message.ChangedRoute({ jobId: 'job-b' })),
    Command.expectExact(loadImportJob('job-b', 2)),
    Command.resolveAllExact([loadImportJob('job-b', 2), Message.LoadedJob({ jobId: 'job-b', generation: 2, job: makeImportJobFixture({ id: 'job-b' }) })]),
    message(Message.ChangedRoute({ jobId: 'job-a' })),
    Command.expectExact(loadImportJob('job-a', 3)),
    Command.resolveAllExact([loadImportJob('job-a', 3), Message.LoadedJob({ jobId: 'job-a', generation: 3, job: makeImportJobFixture({ targetSpace: 'new' }) })]),
    message(Message.LoadedJob({ jobId: 'job-a', generation: 1, job: makeImportJobFixture({ targetSpace: 'old' }) })),
    message(Message.FailedJob({ jobId: 'job-b', generation: 2, text: 'Old refusal' })),
    message(Message.Polled({ jobId: 'job-a', generation: 1 })),
    model((current: Model) => {
      expect(current.generation).toBe(3);
      expect(current.state).toEqual({ _tag: 'Loaded', job: makeReportModelFixture({ targetSpace: 'new' }), pending: false });
    }), Command.expectNone(),
  );
});

test('ignores both mismatched job ids and stale generations independently', () => {
  const loaded: Model = { ...idleModel, jobId: 'job-b', generation: 2, state: { _tag: 'Loaded', job: makeImportJobFixture({ id: 'job-b', status: 'running' }), pending: false } };
  story(update, given(loaded),
    message(Message.LoadedJob({ jobId: 'job-a', generation: 2, job: makeImportJobFixture() })),
    message(Message.FailedJob({ jobId: 'job-b', generation: 1, text: 'Stale error' })),
    message(Message.Polled({ jobId: 'job-a', generation: 2 })),
    message(Message.Polled({ jobId: 'job-b', generation: 1 })),
    model((current: Model) => { expect(current).toEqual(loaded); }), Command.expectNone(),
  );
});
