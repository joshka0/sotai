// @vitest-environment jsdom
import { rootScene } from './scene.steps';
import { beforeAll, expect as expectValue, test } from 'vitest';
import i18next from 'i18next';
import '../../i18n/register';
import { loadLanguage } from '../../../i18n/load';
import { expect, given, role, scene, text } from 'foldkit/scene';
import { readyModel } from '../../sharedLinks/page/acceptance.steps';
import { Message } from './message';
import type { Model } from './model';
import { authenticated, mountApplicationSlots, mountNativeSlot, rootAt } from './acceptance.steps';
import { update } from './update';

beforeAll(async () => { await i18next.changeLanguage('en'); await loadLanguage('de'); });

const t = (key: string, locale = 'en') => String(i18next.getFixedT(locale, 'app')(key));

const arrived = (): Model => update(rootAt('/shared-links'), authenticated()).model;

test('SL-50 arriving at /shared-links starts the Shared links screen, and its title is Shared links · brand', () => {
  const model = arrived();
  expectValue(model.route._tag).toBe('SharedLinks');
  expectValue(model.child._tag).toBe('SharedLinks');
  expectValue(model.title).toBe(`Shared links · ${model.brand}`);
});

test('SL-51 a language change re-titles the document and redraws the mounted screen in that language', () => {
  const model = arrived();

  if (model.child._tag !== 'SharedLinks') throw new Error('the Shared links screen is not mounted');
  const loaded: Model = { ...model, child: { ...model.child, model: readyModel([]) } };
  const german = update(loaded, Message.Bridge({ event: { _tag: 'LocaleChanged', locale: 'de', language: 'de' } })).model;
  expectValue(german.title).toBe(`${t('sharedLinks.title', 'de')} · ${model.brand}`);
  expectValue(t('sharedLinks.title', 'de')).not.toBe('Shared links');
  scene(rootScene, given(german), mountApplicationSlots(), mountNativeSlot(german),
    expect(role('heading', { level: 1, name: t('sharedLinks.title', 'de') })).toExist(),
    expect(text(t('sharedLinks.empty', 'de'))).toExist(), expect(text('No shared links')).not.toExist(),
  );
});
