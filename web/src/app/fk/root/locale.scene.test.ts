// @vitest-environment jsdom
import { rootScene } from './scene.steps';
import { test } from 'vitest';
import i18next from 'i18next';
import { Command, expect, given, Mount, role, scene, Subscription } from 'foldkit/scene';
import { UI_LANGUAGES } from '../../../i18n/languages';
import { readyTrashModel } from '../../trash/page/acceptance.steps';
import { Publish } from './commands';
import { Message } from './message';
import type { Model } from './model';
import { islandInputs, mountApplicationSlots, mountNativeSlot, rootAt } from './acceptance.steps';

test.each(UI_LANGUAGES)('S3A1-26 later %s locale inputs update the mounted native child without replacing its slot', locale => {
  const previous = UI_LANGUAGES.find(language => language !== locale) ?? locale;
  const initial: Model = { ...rootAt(), locale: previous, language: previous, routeLifetime: 2, session: { branch: 1, reporter: 1, subject: 'owner', isAdmin: false }, child: { _tag: 'Trash', lifetime: 2, model: readyTrashModel({ locale: previous }) } };
  const next = { ...initial, locale, language: locale, revision: 2 };
  scene(rootScene, given(initial), mountApplicationSlots(), mountNativeSlot(initial),
    Subscription.emit(Message.Bridge({ event: { _tag: 'LocaleChanged', locale, language: locale } })),
    Command.resolveAllExact([Publish({ inputs: islandInputs(next) }), Message.EffectFinished()]),
    expect(role('heading', { level: 1, name: String(i18next.getFixedT(locale, 'app')('trash.title')) })).toExist(), Mount.expectNone(), Command.expectNone(),
  );
});
