// @vitest-environment jsdom
/**
 * A brand change reaches the tab title of the screen on view: each native screen with its own title keeps that title and
 * names the new brand, without a navigation.
 */
import { beforeAll, expect, test } from 'vitest';
import i18next from 'i18next';
import '../../i18n/register';
import { Message } from './message';
import type { Model } from './model';
import { authenticated, rootAt } from './acceptance.steps';
import { update } from './update';

beforeAll(async () => { await i18next.changeLanguage('en'); });

const t = (key: string) => String(i18next.getFixedT('en', 'app')(key));

const rebrand = (model: Model, name: string): Model =>
  update(model, Message.Bridge({ event: { _tag: 'ThemeChanged', name, logo: '', darkLogo: null } })).model;

test.each([
  ['/shared-links', 'sharedLinks.title'],
  ['/missing', 'routes.notFound.title'],
  ['/oauth/consent', 'oauth.consent.title'],
  ['/trash', 'trash.title'],
])('the title on %s follows a brand change', (path, key) => {
  const model = update(rootAt(path), authenticated()).model;
  expect(model.title).toBe(`${t(key)} · ${model.brand}`);
  expect(rebrand(model, 'Acme Wiki').title).toBe(`${t(key)} · Acme Wiki`);
});
