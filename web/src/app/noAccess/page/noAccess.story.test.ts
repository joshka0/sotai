import { expect, test } from 'vitest';
import { Command, given, message, model, story } from 'foldkit/story';
import { RequestAccess } from './command';
import { Message } from './message';
import type { Model } from './model';
import { init, update } from './update';

const start = (membership: Model['membership'], space: string | null = 'secret'): Model => init({ space, page: false, membership }).model;

test('SC-15 a second RequestAccess while one is pending sends no second request', () => {
  const pending = update(start('NotMember'), Message.RequestAccess());
  expect(pending.commands).toHaveLength(1);
  expect(pending.model.request._tag).toBe('Pending');
  const second = update(pending.model, Message.RequestAccess());
  expect(second.commands ?? []).toHaveLength(0);
  expect(second.model).toEqual(pending.model);
});

test.each<[string, Model]>([
  ['loading memberships', start('Loading')],
  ['a member', start('Member')],
  ['no space', start('NotMember', null)],
])('SC-13 RequestAccess sends nothing for %s', (_name, initial) => {
  story(update, given(initial), message(Message.RequestAccess()), Command.expectNone(),
    model((result: Model) => { expect(result.request._tag).toBe('Idle'); }));
});

test('SC-15 a request that was answered cannot be sent again', () => {
  story(update, given(start('NotMember')),
    message(Message.RequestAccess()), Command.resolveAll([RequestAccess({ space: 'secret' }), Message.Requested()]),
    message(Message.RequestAccess()), Command.expectNone(),
    model((result: Model) => { expect(result.request._tag).toBe('Sent'); }),
  );
});
