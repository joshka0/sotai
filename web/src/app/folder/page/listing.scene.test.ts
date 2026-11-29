// @vitest-environment jsdom
import { beforeAll, test } from 'vitest';
import i18next from 'i18next';
import type { HtmlBuilder } from 'foldkit/html';
import { click, Command, expect, given, role, scene, text } from 'foldkit/scene';
import { folderScreen } from './acceptance.steps';
import { RetryTree } from './command';
import { Message } from './message';
import type { Model } from './model';
import { update } from './update';
import { view } from './view';
import { loadLanguage } from '../../../i18n/load';

beforeAll(async () => { await i18next.changeLanguage('en'); await loadLanguage('de'); });

/** The viewer's language here is German, a language the app downloads on demand; the texts come from its bundle. */
const de = (key: string) => String(i18next.getFixedT('de', 'app')(key));

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const inGerman = (h: HtmlBuilder<Message>, model: Model) => view(model, { t: (key, values) => String(i18next.getFixedT('de', 'app')(key, values)) }, h);

const deScene = { update, view: (model: Model, h: HtmlBuilder<Message>) => inGerman(h, model) };

test('FV-11 the load failure and its retry are drawn in the viewer’s language, and Retry asks for the tree again', async () => {
  const model = { ...(await folderScreen('notes')), listing: { _tag: 'Failed' } } as Model;
  scene(deScene, given(model),
    expect(text(new RegExp(`^${escaped(de('routes.folder.loadFailed'))}`))).toExist(),
    click(role('button', { name: de('auth.retry') })),
    Command.expectExact(RetryTree({ space: 'eng' })),
    Command.resolveAllExact([RetryTree({ space: 'eng' }), Message.EffectFinished()]),
  );
});

test('FV-11 loading and the empty folder are drawn in the viewer’s language', async () => {
  scene(deScene, given({ ...(await folderScreen('notes')), listing: { _tag: 'Loading' } } as Model), expect(text(de('ui.loading'))).toExist());
  scene(deScene, given(await folderScreen('empty')), expect(text(de('routes.folder.empty'))).toExist());
});
