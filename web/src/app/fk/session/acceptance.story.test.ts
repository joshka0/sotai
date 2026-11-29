// @vitest-environment jsdom
import { describe, expect, test } from 'vitest';
import { Effect } from 'effect';
import { SessionApi, SessionState, SessionRequestFailed } from '../api/session';
import { SignOut } from './command';
import { Message } from './message';
import type { Model } from './model';
import { init, update } from './update';
import { Schema } from 'effect';

const state = { user: { id: 'first', name: 'First', email: 'first@example.com', isAdmin: false, createdAt: '2026-01-01T00:00:00.000Z' },
  memberships: { docs: 'editor' as const }, signIn: { microsoft: true, bootstrap: false } };

const admitted = (): Model => ({ generation: 7, sequence: 11, pending: false, phase: { _tag: 'Authenticated', state } });

const retire = (reason: 'Logout' | 'Unauthorized' = 'Logout') => update(admitted(), Message[reason]({ generation: 7 })).model;

const send = (model: Model, message: Message) => update(model, message).model;

test('S3A2-02/03/09 boot has no private principal and only the authoritative read', () => {
  const boot = init(false);
  expect(boot.model).toEqual({ generation: 0, sequence: 1, pending: true, phase: { _tag: 'Checking' } });
  expect(boot.commands?.map(c => [c.name, c.args])).toEqual([['ReadSession', { sequence: 1 }]]);
  const guest = send(boot.model, Message.Read({ sequence: 1, state: { ...state, user: null, demo: { accounts: [], resetHours: 24 } } }));
  expect(guest.phase).toEqual({ _tag: 'Guest', state: { ...state, user: null, demo: { accounts: [], resetHours: 24 } } });
});

test('S3A2-05/06 only the newest concurrent refresh result can enter', () => {
  let current = admitted();
  current = send(current, Message.Refresh({ generation: 7 }));
  current = send(current, Message.Refresh({ generation: 7 }));
  expect(current.sequence).toBe(13);
  expect(send(current, Message.Read({ sequence: 12, state: { ...state, user: null } }))).toBe(current);
  expect(send(current, Message.ReadFailed({ sequence: 12 }))).toBe(current);
  const fresh = send(current, Message.Read({ sequence: 13, state: { ...state, user: { ...state.user, name: 'Renamed' } } }));
  expect(fresh.generation).toBe(7); expect(fresh.pending).toBe(false);
  expect(fresh.phase).toMatchObject({ _tag: 'Authenticated', state: { user: { name: 'Renamed' } } });
});

test('S3A2-04/05 malformed or failed boot stays failed until explicit retry', () => {
  const failed = send(init(false).model, Message.ReadFailed({ sequence: 1 }));
  expect(failed.phase._tag).toBe('Failed');
  const retry = update(failed, Message.Refresh({ generation: 0 }));
  expect(retry.model.phase._tag).toBe('Checking'); expect(retry.model.sequence).toBe(2);
  expect(retry.commands?.map(c => c.name)).toEqual(['ReadSession']);
});

test.each([{}, { ...state, user: { id: 'broken' } }, { ...state, memberships: { docs: 'owner-of-everything' } }])('S3A2-04 auth decoder rejects malformed wire state %j', raw => {
  expect(() => Schema.decodeUnknownSync(SessionState)(raw)).toThrow();
});

for (const reason of ['Logout', 'Unauthorized'] as const) test(`S3A2-34/35/45/51/54 ${reason} waits for release before read or sign-out`, () => {
  const result = update(admitted(), Message[reason]({ generation: 7 }));
  expect(result.model.phase).toEqual({ _tag: 'Retiring', generation: 7, reason, released: false, failed: false, recovery: 'retry' });
  expect(result.commands?.map(c => [c.name, c.args])).toEqual([['ReleaseSession', { generation: 7 }]]);

  for (const msg of [Message.Logout({ generation: 7 }), Message.Unauthorized({ generation: 7 }), Message.Refresh({ generation: 7 }),
    Message.Read({ sequence: 11, state }), Message.SignOutSettled({ generation: 7 }), Message.Released({ generation: 6 })]) {
    expect(update(result.model, msg)).toEqual({ model: result.model });
  }

  const released = update(result.model, Message.Released({ generation: 7 }));
  expect(released.commands?.map(c => c.name)).toEqual([reason === 'Logout' ? 'SignOut' : 'ReadSession']);

  if (reason === 'Logout') {
    expect(released.model.phase).toMatchObject({ _tag: 'Retiring', released: true });
    expect(update(released.model, Message.Released({ generation: 7 }))).toEqual({ model: released.model });
    const settled = update(released.model, Message.SignOutSettled({ generation: 7 }));
    expect(settled.model.phase._tag).toBe('Checking'); expect(settled.commands?.map(c => c.name)).toEqual(['ReadSession']);
  }
});

test('S3A2-13/17/18/25/26/29 same-principal changes refresh roles and profile without retirement', () => {
  const pending = send(admitted(), Message.Refresh({ generation: 7 }));
  const result = update(pending, Message.Read({ sequence: 12, state: { ...state, memberships: { docs: 'viewer' }, user: { ...state.user, isAdmin: true, username: 'newname' } } }));
  expect(result.model.generation).toBe(7); expect(result.model.phase).toMatchObject({ _tag: 'Authenticated', state: {
    user: { id: 'first', isAdmin: true, username: 'newname' }, memberships: { docs: 'viewer' },
  } }); expect(result.commands ?? []).toEqual([]);
  expect(send(result.model, Message.UserConfirmed({ generation: 6, user: { ...state.user, name: 'Old callback' } }))).toBe(result.model);
  expect(send(result.model, Message.UserConfirmed({ generation: 7, user: { ...state.user, id: 'other' } }))).toBe(result.model);
});

test.each([null, { ...state.user, id: 'second' }])('S3A2-51/54/56 identity change %j requires release and a new authoritative read', user => {
  const current = send(admitted(), Message.Refresh({ generation: 7 }));
  const retiring = update(current, Message.Read({ sequence: 12, state: { ...state, user } }));
  expect(retiring.model.phase).toMatchObject({ _tag: 'Retiring', reason: 'IdentityChanged', released: false });
  expect(retiring.commands?.map(c => c.name)).toEqual(['ReleaseSession']);
  const checking = send(retiring.model, Message.Released({ generation: 7 }));
  expect(checking.sequence).toBe(14);
  expect(send(checking, Message.Read({ sequence: 12, state: { ...state, user } }))).toBe(checking);
  const next = send(checking, Message.Read({ sequence: 14, state: { ...state, user } }));
  expect(next.generation).toBe(8); expect(next.phase._tag).toBe(user ? 'Authenticated' : 'Guest');
});

test('S3A2-33/46/55 old 401, refresh, logout, release and sign-out cannot affect a later generation', () => {
  const current = admitted();

  for (const msg of [Message.Refresh({ generation: 6 }), Message.Logout({ generation: 6 }), Message.Unauthorized({ generation: 6 }),
    Message.Released({ generation: 6 }), Message.SignOutSettled({ generation: 6 }), Message.ReleaseFailed({ generation: 6, recovery: 'retry' })]) {
    expect(update(current, msg)).toEqual({ model: current });
  }
});

for (const recovery of ['retry', 'volatile', 'uncertain', 'reload'] as const) describe(`S3A2-121/123/127/128 ${recovery} recovery`, () => {
  const failed = () => send(retire(), Message.ReleaseFailed({ generation: 7, recovery }));
  test('keeps the admission gate closed and starts no sign-out or auth read', () => {
    const current = failed(); expect(current.phase).toMatchObject({ _tag: 'Retiring', failed: true, recovery });
    expect(update(current, Message.Read({ sequence: 12, state }))).toEqual({ model: current });
  });
  test('serializes retry and restricts discard to memory-only retention failure', () => {
    const current = failed();
    const retry = update(current, Message.RetryRelease({ generation: 7 }));
    expect(retry.commands?.map(c => c.name) ?? []).toEqual(recovery === 'reload' ? [] : ['ReleaseSession']);
    expect(update(retry.model, Message.RetryRelease({ generation: 7 }))).toEqual({ model: retry.model });
    const discard = update(current, Message.DiscardRelease({ generation: 7 }));
    expect(discard.commands?.map(c => c.name) ?? []).toEqual(recovery === 'volatile' ? ['ReleaseSession'] : []);

    if (recovery === 'volatile') expect(discard.model.phase).toMatchObject({ _tag: 'Retiring', reason: 'Logout', failed: false });
  });
});

test('S3A2-117/125 previous-root failure survives until explicit serialized retry completes', () => {
  const boot = init(true); expect(boot.model.phase._tag).toBe('AwaitingPrevious');
  const failed = send(boot.model, Message.PreviousReleaseFailed({ sequence: 1, recovery: 'retry' }));
  expect(failed.phase).toEqual({ _tag: 'PreviousReleaseFailed', recovery: 'retry' });
  const retry = update(failed, Message.RetryPreviousRelease());
  expect(retry.model.phase._tag).toBe('RetryingPrevious'); expect(retry.commands?.map(c => c.name)).toEqual(['RetryPreviousSessionRelease']);
  expect(update(retry.model, Message.RetryPreviousRelease())).toEqual({ model: retry.model });
  expect(send(retry.model, Message.PreviousReleased({ sequence: 1 }))).toBe(retry.model);
  const done = update(retry.model, Message.PreviousReleased({ sequence: 2 }));
  expect(done.model.phase._tag).toBe('Checking'); expect(done.commands?.map(c => c.name)).toEqual(['ReadSession']);
});

test('S3A2-53 failed sign-out is settled, then re-read; it never fabricates guest state', async () => {
  const result = await Effect.runPromise(SignOut({ generation: 7 }).effect.pipe(Effect.provideService(SessionApi, {
    read: () => Effect.fail(new SessionRequestFailed({ cause: 'not used' })), signOut: () => Effect.fail(new SessionRequestFailed({ cause: 'network unavailable' })),
  })));

  expect(result).toEqual(Message.SignOutSettled({ generation: 7 }));
  const released = send(retire(), Message.Released({ generation: 7 }));
  const reading = send(released, result); expect(reading.phase._tag).toBe('Checking');
  const confirmed = send(reading, Message.Read({ sequence: reading.sequence, state }));
  expect(confirmed.phase._tag).toBe('Authenticated'); expect(confirmed.generation).toBe(8);
});
