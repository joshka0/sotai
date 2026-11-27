// @vitest-environment jsdom
import { rootScene } from './scene.steps';
import { beforeAll, expect as expectValue, test } from 'vitest';
import i18next from 'i18next';
import '../../i18n/register';
import { click, Command, expect, given, role, scene, text } from 'foldkit/scene';
import { SendAnswer } from '../../oauthConsent/page/command';
import { Message as OAuthMessage } from '../../oauthConsent/page/message';
import { Message } from './message';
import type { Model } from './model';
import { authenticated, mountApplicationSlots, mountNativeSlot, rootAt } from './acceptance.steps';
import { update } from './update';

beforeAll(async () => { await i18next.changeLanguage('en'); });

const arrive = (): Model => update(rootAt('/oauth/consent'), authenticated()).model;

const lifetimeOf = (state: Model) => state.child._tag === 'OAuthConsent' ? state.child.lifetime : -1;

const send = (state: Model, message: OAuthMessage) => Message.OAuthConsent({ lifetime: lifetimeOf(state), message });

const loaded = OAuthMessage.LoadedClient({ clientId: 'mcp-client-7f3a', name: 'Claude Desktop', scopes: ['read'] });

const leave = (state: Model, pathname: string): Model =>
  update(state, Message.LocationChanged({ location: { pathname, search: '', hash: '', key: 'next', state: null } })).model;

test('SC-42 and SC-48 signing in on the consent address starts the screen and titles the document', () => {
  const state = arrive();
  expectValue(state.child._tag).toBe('OAuthConsent');
  expectValue(state.child._tag === 'OAuthConsent' ? state.child.model.client : null).toEqual({ _tag: 'Loading' });
  expectValue(state.title).toBe(`${String(i18next.getFixedT('en', 'app')('oauth.consent.title'))} · ${state.brand}`);
});

test('SC-48 the screen names the signed-in user from the session and Allow runs the lifted answer Command', () => {
  const state = update(arrive(), send(arrive(), loaded)).model;
  scene(rootScene, given(state), mountApplicationSlots(), mountNativeSlot(state),
    expect(text('Signed in as Casey (casey@example.com).')).toExist(),
    expect(role('heading', { level: 1, name: /^Claude Desktop wants to use your / })).toExist(),
    click(role('button', { name: 'Allow' })),
    Command.expectExact(SendAnswer({ accept: true })),
    Command.resolveAllExact([SendAnswer({ accept: true }), OAuthMessage.Answered()]),
    expect(role('button', { name: 'Allow' })).toBeDisabled(), expect(role('button', { name: 'Deny' })).toBeDisabled(),
  );
});

test('SC-93 an answer that arrives after the user left the consent address changes nothing', () => {
  const state = update(arrive(), send(arrive(), loaded)).model;
  const away = leave(state, '/trash');

  for (const late of [OAuthMessage.Answered(), OAuthMessage.FailedAnswer({ failure: { status: 500, message: 'late' } }), loaded]) {
    const result = update(away, send(state, late));
    expectValue(result.model.child._tag).not.toBe('OAuthConsent');
    expectValue(result.commands ?? []).toEqual([]);
  }
});

test('SC-93 a client read from an earlier visit is dropped when the user came back', () => {
  const first = arrive();
  const back = leave(leave(first, '/trash'), '/oauth/consent');
  expectValue(lifetimeOf(back)).not.toBe(lifetimeOf(first));
  const result = update(back, send(first, loaded));
  expectValue(result.model.child._tag === 'OAuthConsent' ? result.model.child.model.client : null).toEqual({ _tag: 'Loading' });
});
