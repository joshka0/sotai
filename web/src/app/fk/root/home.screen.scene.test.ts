// @vitest-environment jsdom
import { rootScene } from './scene.steps';
import { beforeAll, expect as expectValue, test } from 'vitest';
import i18next from 'i18next';
import '../../i18n/register';
import { loadLanguage } from '../../../i18n/load';
import { Command, given, message, model, story } from 'foldkit/story';
import { expect as sceneExpect, given as sceneGiven, scene, text } from 'foldkit/scene';
import { Message as HomeMessage, type Listing } from '../../home/page/message';
import { Navigate } from './commands';
import { NavigationRequest } from './location';
import { Message } from './message';
import type { Model } from './model';
import { authenticated, mountApplicationSlots, mountNativeSlot, rootAt } from './acceptance.steps';
import { update } from './update';

beforeAll(async () => { await i18next.changeLanguage('en'); await loadLanguage('de'); });

/** The root with a signed-in viewer on `/`: the home screen waits for the space list. */
const home = (): Model => update(rootAt('/'), authenticated()).model;

const lifetimeOf = (state: Model) => state.child._tag === 'Home' ? state.child.lifetime : -1;

const listed = (state: Model, listing: Listing) => Message.Home({ lifetime: lifetimeOf(state), message: HomeMessage.ListChanged({ listing }) });

const redirect = (state: Model, space: string) => Navigate({
  request: NavigationRequest.Replace({ url: `/s/${space}`, state: null, preserveState: false }), id: null, lifetime: lifetimeOf(state),
});

const listOf = (state: Model) => state.child._tag === 'Home' ? state.child.model.list : null;

test('SC-32 signing in on / starts the home screen in Loading', () => {
  const state = home();
  expectValue(state.child._tag).toBe('Home');
  expectValue(listOf(state)).toEqual({ _tag: 'Loading' });
});

test('SC-31 the redirect replaces the history entry, and a later list does not redirect again', () => {
  const state = home();
  const wiki = listed(state, { _tag: 'Ready', target: 'wiki', firstRun: false });
  story(update, given(state), message(wiki), Command.expectExact(redirect(state, 'wiki')),
    Command.resolveAll([redirect(state, 'wiki'), Message.EffectFinished()]),
    message(listed(state, { _tag: 'Ready', target: 'eng', firstRun: false })), Command.expectNone(),
    model((result: Model) => { expectValue(listOf(result)).toEqual({ _tag: 'Redirecting', space: 'wiki' }); }),
  );
});

test.each<[string, boolean]>([['an empty list on the first run', true], ['an empty list after the first run', false]])(
  'SC-34 %s redirects nowhere and keeps firstRun for the empty screen', (_name, firstRun) => {
    const state = home();
    story(update, given(state), message(listed(state, { _tag: 'Ready', target: null, firstRun })), Command.expectNone(),
      model((result: Model) => { expectValue(listOf(result)).toEqual({ _tag: 'Empty', firstRun }); }));
  });

test('SC-33 a failed list is neither a redirect nor an empty list', () => {
  const state = home();
  story(update, given(state), message(listed(state, { _tag: 'Failed' })), Command.expectNone(),
    model((result: Model) => { expectValue(listOf(result)).toEqual({ _tag: 'Failed' }); }));
});

test('SC-33 a list that fails after an empty one shows the failure again', () => {
  const state = home();
  const empty = update(state, listed(state, { _tag: 'Ready', target: null, firstRun: true })).model;
  expectValue(listOf(update(empty, listed(state, { _tag: 'Failed' })).model)).toEqual({ _tag: 'Failed' });
});

test('SC-35 a list result that arrives after the user left / does not navigate', () => {
  const state = home();
  const away = update(state, Message.LocationChanged({ location: { pathname: '/trash', search: '', hash: '', key: 'b', state: null } })).model;
  const late = update(away, listed(state, { _tag: 'Ready', target: 'wiki', firstRun: false }));
  expectValue(late.commands ?? []).toEqual([]);
  expectValue(late.model.child._tag).not.toBe('Home');
  expectValue(late.model.location.pathname).toBe('/trash');
});

test('SC-35 and SC-93 a list result from an earlier visit to / is dropped when the user came back', () => {
  const first = home();
  const away = update(first, Message.LocationChanged({ location: { pathname: '/trash', search: '', hash: '', key: 'b', state: null } })).model;
  const back = update(away, Message.LocationChanged({ location: { pathname: '/', search: '', hash: '', key: 'c', state: null } })).model;
  expectValue(back.child._tag).toBe('Home');
  expectValue(lifetimeOf(back)).not.toBe(lifetimeOf(first));
  const late = update(back, listed(first, { _tag: 'Ready', target: 'wiki', firstRun: false }));
  expectValue(late.commands ?? []).toEqual([]);
  expectValue(listOf(late.model)).toEqual({ _tag: 'Loading' });
});

test('SC-32 while the list loads the screen says so and shows neither the empty screens nor an error', () => {
  const state = home();
  scene(rootScene, sceneGiven(state), mountApplicationSlots(), mountNativeSlot(state),
    sceneExpect(text('Loading…')).toExist(), sceneExpect(text(/Could not reach/)).not.toExist(),
  );
});

test('SC-33 a failed list shows the connection error', () => {
  const state = home();
  const failed = update(state, listed(state, { _tag: 'Failed' })).model;
  scene(rootScene, sceneGiven(failed), mountApplicationSlots(), mountNativeSlot(failed),
    sceneExpect(text(/^Could not reach the .+ server\. Make sure the server is running, then reload the page\.$/)).toExist(),
    sceneExpect(text('Loading…')).not.toExist(),
  );
});

test.each<[string, boolean]>([['first run', true], ['later', false]])(
  'SC-34 an empty list on a %s draws nothing in the native slot', (_name, firstRun) => {
    const state = home();
    const empty = update(state, listed(state, { _tag: 'Ready', target: null, firstRun })).model;
    scene(rootScene, sceneGiven(empty), mountApplicationSlots(), mountNativeSlot(empty),
      sceneExpect(text('Loading…')).not.toExist(), sceneExpect(text(/Could not reach/)).not.toExist(),
    );
  });

test('SC-91 the connection error follows a language change without a reload', () => {
  const state = home();
  const failed = update(state, listed(state, { _tag: 'Failed' })).model;
  const german = update(failed, Message.Bridge({ event: { _tag: 'LocaleChanged', locale: 'de', language: 'de' } })).model;
  const expected = String(i18next.getFixedT('de', 'app')('routes.root.connectionError', { productName: failed.brand }));
  scene(rootScene, sceneGiven(german), mountApplicationSlots(), mountNativeSlot(german),
    sceneExpect(text(expected)).toExist(), sceneExpect(text(/Could not reach/)).not.toExist(),
  );
});
