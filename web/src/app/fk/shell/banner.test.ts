// @vitest-environment jsdom
// FD-65 (docs/foldkit/shell-parity-failures-5.md): the demo banner and the brand of the shell. It took over from the React DemoBanner tests.
import { all, expect as sceneExpect, expectAll, given, role, scene, selector } from 'foldkit/scene';
import { beforeAll, describe, it } from 'vitest';
import type { HtmlBuilder } from 'foldkit/html';
import i18next from 'i18next';
import '../../i18n/register';
import { authenticatedAuth, rootAt } from '../root/acceptance.steps';
import type { Message } from '../root/message';
import type { Model } from '../root/model';
import { update } from '../root/update';
import { bannerView, brandView } from './bannerView';

beforeAll(async () => { await i18next.changeLanguage('en'); });

const inSpace = (demo: { accounts: never[]; resetHours: number | null } | undefined): Model => {
  const auth = authenticatedAuth();

  if (auth.phase._tag !== 'Authenticated') throw new Error('the fixture is signed in');

  return { ...rootAt('/s/demo'), auth: { ...auth, phase: { ...auth.phase, state: { ...auth.phase.state, ...(demo ? { demo } : {}) } } } };
};

const banner = { update, view: (model: Model, h: HtmlBuilder<Message>) => h.div([], [bannerView(model, h) ?? h.span([], [])]) };

const brand = (logo: Model['brandLogo']) => ({ update, view: (model: Model, h: HtmlBuilder<Message>) => h.div([], [brandView({ ...model, brandLogo: logo }, h)]) });

describe('FD-65 the demo banner', () => {
  it('shows only when the session says the instance is a public demo', () => {
    scene(banner, given(inSpace(undefined)), sceneExpect(role('status')).not.toExist());
    scene(banner, given(inSpace({ accounts: [], resetHours: 1 })), sceneExpect(role('status')).toHaveText("Public demo · shared login · data resets every hour · don't enter personal data or API keys"));
  });

  it('names the interval in hours, or says the data is reset regularly when there is none', () => {
    scene(banner, given(inSpace({ accounts: [], resetHours: 6 })), sceneExpect(role('status')).toContainText('data resets every 6 hours'));
    scene(banner, given(inSpace({ accounts: [], resetHours: null })), sceneExpect(role('status')).toHaveText("Public demo · shared login · data is reset regularly · don't enter personal data or API keys"));
  });
});

describe('FD-65 the brand', () => {
  const base = rootAt('/s/demo');

  it('draws both logos, the light one hidden in dark mode and the dark one only there, when the instance has a dark logo', () => {
    scene(brand({ light: '/brand/light.svg', dark: '/brand/dark.svg' }), given(base), expectAll(all.selector('img')).toHaveCount(2),
      sceneExpect(selector('img[src="/brand/light.svg"]')).toHaveClass('dark:hidden'), sceneExpect(selector('img[src="/brand/dark.svg"]')).toHaveClass('dark:inline'));
  });

  it('draws one logo for both colour schemes when there is no dark logo', () => {
    scene(brand({ light: '/brand/light.svg', dark: null }), given(base), expectAll(all.selector('img')).toHaveCount(1), sceneExpect(selector('img[src="/brand/light.svg"]')).not.toHaveClass('dark:hidden'));
  });
});
