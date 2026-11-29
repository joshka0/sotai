// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { given, message, model, story, Command } from 'foldkit/story';
import { LoadImportJob } from '../../onboarding/importReport/command';
import { Message as ImportMessage } from '../../onboarding/importReport/message';
import { makeImportJobFixture, makeReportModelFixture } from '../../onboarding/importReport/acceptance.steps';
import { Message as TrashMessage } from '../../trash/page/message';
import { plan, restoreResult, readyTrashModel } from '../../trash/page/acceptance.steps';
import { Message as SessionMessage } from '../session/message';
import { Message } from './message';
import type { Model } from './model';
import { update } from './update';
import { authenticated, authenticatedAuth, locationAt, rootAt, withdrawReporter } from './acceptance.steps';

const session = { branch: 1, reporter: 1, subject: 'owner', isAdmin: false };

const report = (status: 'running' | 'done' = 'running'): Model => ({
  ...rootAt('/import/job-a'), auth: authenticatedAuth(), routeLifetime: 2, revision: 2, session,
  child: { _tag: 'ImportReport', lifetime: 2, model: {
    subject: 'owner', locale: 'en', jobId: 'job-a', generation: 1,
    state: { _tag: 'Loaded', pending: false, job: makeReportModelFixture({ status }) },
  } },
});

const send = (state: Model, msg: Message) => update(state, msg).model;

test('S3A1-31/33 unknown, public and stale session reads cannot start private work', () => {
  for (const initial of [rootAt('/import/job-a'), rootAt('/trash')]) {
    story(update, given(initial), message(authenticated({ sequence: 0 })), message(withdrawReporter(4)),
      message(authenticated({ sequence: 4 })), message(authenticated({ sequence: 3 })),
      model((current: Model) => { expect(current.child).toEqual({ _tag: 'None' }); expect(current.session).toBeNull(); }), Command.expectNone());
  }

  const publicModel = send(rootAt('/public/eng'), authenticated());
  expect(publicModel.session).toBeNull(); expect(publicModel.child).toEqual({ _tag: 'None' });
});

test('S3A1-33/42 a current session initializes the exact report once', () => {
  const admitted = update(rootAt('/import/job-a', '?keep=1', '#heading'), authenticated());
  expect(admitted.commands?.filter(command => command.name === LoadImportJob.name)).toHaveLength(1);
  expect(admitted.model.child).toEqual({ _tag: 'ImportReport', lifetime: 2, model: {
    subject: 'owner', locale: 'en', jobId: 'job-a', generation: 1, state: { _tag: 'Loading' },
  } });
  const loaded = send(admitted.model, Message.ImportReport({ lifetime: 2, message: ImportMessage.LoadedJob({ jobId: 'job-a', generation: 1, job: makeImportJobFixture() }) }));
  const duplicate = update(loaded, authenticated());
  expect(duplicate.model).toBe(loaded); expect(duplicate.commands ?? []).toEqual([]);
  expect(loaded.child).toEqual(report('done').child);
});

test.each(['Unauthorized', 'Logout'] as const)('S3A1-34 %s removes a loaded child before accepting late work', kind => {
  const initial = report();
  const removed = send(initial, Message.Session({ message: SessionMessage[kind]({ generation: 1 }) }));
  expect(removed.child).toEqual({ _tag: 'None' }); expect(removed.session).toBeNull();
  expect(removed.routeLifetime).toBe(3); expect(removed.revision).toBe(3); expect(removed.title).toBe(initial.brand);

  const late = send(send(send(removed, Message.ImportReport({ lifetime: 2, message: ImportMessage.Polled({ jobId: 'job-a', generation: 1 }) })),
    Message.ImportReport({ lifetime: 2, message: ImportMessage.LoadedJob({ jobId: 'job-a', generation: 1, job: makeImportJobFixture({ targetSpace: 'retired' }) }) })), authenticated());

  expect(late).toBe(removed);
});

test.each([{ subject: 'other', isAdmin: false }, { subject: 'owner', isAdmin: true }])('S3A1-35 subject/admin replacement uses current authorization: %j', change => {
  const initial = report();
  const refreshing = send(initial, Message.Session({ message: SessionMessage.Refresh({ generation: 1 }) }));
  let next = send(refreshing, authenticated({ sequence: 2, ...change }));

  if (change.subject !== 'owner') {
    expect(next.child).toEqual({ _tag: 'None' }); expect(next.session).toBeNull();
    next = send(next, Message.Session({ message: SessionMessage.Released({ generation: 1 }) }));
    next = send(next, authenticated({ sequence: 4, ...change }));
    expect(next.child._tag).toBe('ImportReport'); expect(next.routeLifetime).toBe(4);
    expect(next.session).toEqual({ branch: 1, reporter: 2, ...change });
    expect(send(send(next, withdrawReporter(1)), authenticated({ sequence: 1 }))).toBe(next);
  } else {
    expect(next.session).toEqual({ ...session, isAdmin: true }); expect(next.child).toEqual(initial.child);
  }
});

test('S3A1-36 private-public-private crossing rejects old session reads', () => {
  const publicRoot = send(report(), Message.LocationChanged({ location: locationAt('/public/eng') }));
  expect(publicRoot.branch).toBe(2); expect(publicRoot.routeLifetime).toBe(3);
  expect(publicRoot.session).toBeNull(); expect(publicRoot.child).toEqual({ _tag: 'None' });
  const privateRoot = send(publicRoot, Message.LocationChanged({ location: locationAt('/trash') }));
  expect(privateRoot.branch).toBe(3); expect(privateRoot.routeLifetime).toBe(4);
  expect(send(send(privateRoot, authenticated({ sequence: 99 })), withdrawReporter(99))).toBe(privateRoot);
});

test('S3A1-43/46 A-B-A rejects old report polls, results, errors and navigation', () => {
  const initial = report();
  const left = send(initial, Message.LocationChanged({ location: locationAt('/s/eng') }));
  const reentered = send(left, Message.LocationChanged({ location: initial.location }));
  const current = send(reentered, Message.ImportReport({ lifetime: 4, message: ImportMessage.LoadedJob({ jobId: 'job-a', generation: 1, job: makeImportJobFixture({ targetSpace: 'current' }) }) }));
  story(update, given(current),
    message(Message.ImportReport({ lifetime: 2, message: ImportMessage.LoadedJob({ jobId: 'job-a', generation: 1, job: makeImportJobFixture({ targetSpace: 'retired' }) }) })),
    message(Message.ImportReport({ lifetime: 2, message: ImportMessage.FailedJob({ jobId: 'job-a', generation: 1, text: 'Old failure' }) })),
    message(Message.ImportReport({ lifetime: 2, message: ImportMessage.Polled({ jobId: 'job-a', generation: 1 }) })),
    message(Message.Bridge({ event: { _tag: 'NativeNavigation', lifetime: 2, url: '/s/retired' } })),
    model((value: Model) => { expect(value).toBe(current); expect(value.child).toEqual({ _tag: 'ImportReport', lifetime: 4, model: {
      subject: 'owner', locale: 'en', jobId: 'job-a', generation: 1, state: { _tag: 'Loaded', pending: false, job: makeReportModelFixture({ targetSpace: 'current' }) },
    } }); }), Command.expectNone());
});

test('S3A1-46 retired trash mutation/list/settings messages cannot change a new visit', () => {
  const initial: Model = { ...rootAt(), auth: authenticatedAuth(), session, routeLifetime: 8, child: { _tag: 'Trash', lifetime: 8, model: readyTrashModel() } };
  story(update, given(initial),
    message(Message.Trash({ lifetime: 2, message: TrashMessage.Restored({ item: plan, result: restoreResult }) })),
    message(Message.Trash({ lifetime: 2, message: TrashMessage.Emptied({ removed: 12 }) })),
    message(Message.Trash({ lifetime: 2, message: TrashMessage.LoadedList({ generation: 1, data: { items: [], spaces: [], total: 0 } }) })),
    message(Message.Trash({ lifetime: 2, message: TrashMessage.LoadedSettings({ generation: 1, retentionDays: 1 }) })),
    model((current: Model) => { expect(current).toBe(initial); }), Command.expectNone());
});

test('S3A1-25/30 routine search preserves the child lifetime and rejects stale metadata', () => {
  const initial = report('done');
  const next = send(initial, Message.LocationChanged({ location: locationAt('/import/job-a', '?row=r', '#heading') }));
  expect(next.child).toBe(initial.child); expect(next.routeLifetime).toBe(2); expect(next.revision).toBe(3);
  expect(next.location.search).toBe('?row=r'); expect(next.location.hash).toBe('#heading');
  expect(send(send(next, Message.Bridge({ event: { _tag: 'TitleChanged', routeLifetime: 1, title: 'Old title' } })),
    Message.Bridge({ event: { _tag: 'SiteLanguageChanged', routeLifetime: 1, language: 'sv' } }))).toBe(next);
});

test('S3A1-42 trash initialization uses current subject, admin, locale and URL search', () => {
  const initial = { ...rootAt('/trash', '?space=wiki&keep=1'), locale: 'sv', language: 'sv' };
  let next = send(initial, authenticated({ isAdmin: true }));
  expect(next.child._tag).toBe('Trash');
  next = send(next, Message.Trash({ lifetime: 2, message: TrashMessage.LoadedList({ generation: 1, data: { items: [], spaces: ['wiki'], total: 0 } }) }));
  next = send(next, Message.Trash({ lifetime: 2, message: TrashMessage.LoadedSettings({ generation: 0, retentionDays: 30 }) }));

  if (next.child._tag !== 'Trash') throw new Error('Trash child not admitted');
  expect(next.child.model).toMatchObject({ subject: 'owner', locale: 'sv', isAdmin: true, search: '?space=wiki&keep=1', generation: 1, retentionDays: 30,
    filters: { space: 'wiki', kind: '', from: '', to: '', offset: 0 } });
  expect(next.child.model.dialog.id).toBe('foldkit-trash-acceptance-2');
});

test('S3A1-61 retired Command completion leaves current child unchanged and starts no effects', () => {
  const initial = report();
  story(update, given(initial), message(Message.Retired({ lifetime: 1 })), message(Message.Retired({ lifetime: 2 })),
    model((current: Model) => { expect(current).toBe(initial); }), Command.expectNone());
});
