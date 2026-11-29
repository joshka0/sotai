// @vitest-environment jsdom
import { rootScene } from './scene.steps';
import { beforeAll, expect as expectValue, test } from 'vitest';
import i18next from 'i18next';
import '../../i18n/register';
import { loadLanguage } from '../../../i18n/load';
import { click, Command, expect, given, role, scene, Subscription, text } from 'foldkit/scene';
import type { HtmlBuilder } from 'foldkit/html';
import { view as notFoundView } from '../../notFound/page/view';
import { Message as SessionMessage } from '../session/message';
import { Navigate } from './commands';
import { NavigationRequest } from './location';
import { Message } from './message';
import type { Model } from './model';
import { authenticated, mountApplicationSlots, mountNativeSlot, observe, publishInputs, rootAt } from './acceptance.steps';
import { update } from './update';

beforeAll(async () => { await i18next.changeLanguage('en'); await loadLanguage('de'); });

const t = (key: string, locale = 'en') => String(i18next.getFixedT(locale, 'app')(key));

/** The root with a signed-in viewer, arrived at an address that no route matches. */
const lost = (path = '/missing'): Model => update(rootAt(path), authenticated()).model;

test('SC-01 an unmatched address shows 404, the generic message and a link home, with no request for access', () => {
  const model = lost();
  scene(rootScene, given(model), mountApplicationSlots(), mountNativeSlot(model),
    expect(text('404')).toExist(), expect(text("This page doesn't exist.")).toExist(),
    expect(role('link', { name: 'Go home' })).toHaveAttr('href', '/'),
    expect(role('button', { name: 'Request access' })).not.toExist(), expect(text('No access')).not.toExist(),
  );
});

test('SC-01 a message the caller gives replaces the generic one', () => {
  const given404 = (h: HtmlBuilder<Message>) => notFoundView(h, (key: string) => t(key), 'Space "eng" not found.', Message.EffectFinished());
  scene({ update, view: (_model: Model, h: HtmlBuilder<Message>) => given404(h) }, given(rootAt()),
    expect(text('Space "eng" not found.')).toExist(), expect(text("This page doesn't exist.")).not.toExist(),
  );
});

test('SC-02 the title is the not found title, follows a language change, and the next route replaces it', () => {
  const model = lost();
  expectValue(model.title).toBe(`${t('routes.notFound.title')} · ${model.brand}`);
  const german = update(model, Message.Bridge({ event: { _tag: 'LocaleChanged', locale: 'de', language: 'de' } })).model;
  expectValue(german.title).toBe(`${t('routes.notFound.title', 'de')} · ${model.brand}`);
  expectValue(german.title).not.toBe(model.title);
  const next = update(german, Message.LocationChanged({ location: { pathname: '/s/eng', search: '', hash: '', key: 'b', state: null } })).model;
  expectValue(next.title).toBe(model.brand);
});

test('SC-03 the link navigates inside the app with no document load', () => {
  const model = lost();
  const home = Navigate({ request: NavigationRequest.Push({ url: '/', state: null }), id: null, lifetime: model.routeLifetime });
  scene(rootScene, given(model), mountApplicationSlots(), mountNativeSlot(model),
    click(role('link', { name: 'Go home' })), Command.expectExact(home),
    Command.resolveAllExact([home, Message.EffectFinished()]), Command.expectNone(),
  );
});

test('SC-91 the 404 text and link follow a language change without a reload', () => {
  const model = lost();
  const next: Model = { ...update(model, Message.Bridge({ event: { _tag: 'LocaleChanged', locale: 'de', language: 'de' } })).model };
  scene(rootScene, given(model), mountApplicationSlots(), mountNativeSlot(model),
    Subscription.emit(Message.Bridge({ event: { _tag: 'LocaleChanged', locale: 'de', language: 'de' } })),
    Command.resolveAllExact([observe(next), SessionMessage.Observed()], [publishInputs(next), Message.EffectFinished()]),
    expect(text(t('routes.notFound.generic', 'de'))).toExist(), expect(text("This page doesn't exist.")).not.toExist(),
    expect(role('link', { name: t('admin.backHome', 'de') })).toExist(),
  );
});
