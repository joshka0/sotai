// @vitest-environment jsdom
import { expect, test } from 'vitest';
import { Message } from './message';
import { update } from './update';
import { authenticatedAuth, rootAt, signedInFixture } from './acceptance.steps';
import type { Model } from './model';

const origin = { generation: 1, phase: 'Guest', lifetime: 3, userId: 'owner' };

const focused: Model = { ...rootAt('/invite/token'), routeLifetime: 3, auth: { ...authenticatedAuth(), generation: 2 } };

const accepted = Message.Bridge({ event: { _tag: 'InviteAccepted', origin, url: '/s/docs?keep=1#heading' } });

test('S3A2-23/118 focus admission of the just-invited user keeps the accepted destination', () => {
  const result = update(focused, accepted);
  expect(result.commands?.map(c => [c.name, c.args])).toEqual([['NavigateAcceptedInvite', { origin, url: '/s/docs?keep=1#heading' }]]);
  const landed = update(focused, Message.InviteNavigated({ generation: 2, location: { pathname: '/s/docs', search: '?keep=1', hash: '#heading', key: 'next', state: null } }));
  expect(landed.model.location).toMatchObject({ pathname: '/s/docs', search: '?keep=1', hash: '#heading' });
  expect(landed.commands?.some(c => c.name === 'ReadSession')).toBe(true);
});

for (const [name, model] of [
  ['different principal', { ...focused, auth: { ...focused.auth, phase: { _tag: 'Authenticated', state: { ...signedInFixture, user: { ...signedInFixture.user, id: 'different' } } } } }],
  ['later generation', { ...focused, auth: { ...focused.auth, generation: 3 } }],
  ['later invite visit', { ...focused, routeLifetime: 4 }],
  ['another route', { ...focused, route: { _tag: 'ShareHome', token: 'different' } }],
  ['retiring identity', { ...focused, auth: { ...focused.auth, phase: { _tag: 'Checking' } } }],
] satisfies [string, Model][]) test(`S3A2-23/118 late invite completion cannot navigate a ${name}`, () => {
  expect(update(model, accepted)).toEqual({ model });
});
