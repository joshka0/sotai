import { Predicate } from 'effect';
import { type Html } from 'foldkit/html';
import { defineView } from 'foldkit/submodel';
import { failureText } from '../../fk/failure';
import { tabs } from '../../fk/kit/tabs';
import { TAB_KEYS, type SettingsTab } from '../appearanceLogic';
import { appearanceView } from './appearanceView';
import { assetInput, dialogView } from './assetsView';
import { Message } from './message';
import { SettingsTabs, type Model } from './model';
import { pdfView } from './pdfView';
import { publicationView } from './publicationView';
import { screenOf, spaceName, tabDirty } from './rules';
import { saveBar } from './saveBarView';
import { seoView } from './seoView';
import { type H, type ViewInputs } from './viewTypes';
import { button } from '../../fk/kit/button';

/** Spike (malleable UI): the agent's staged values on this tab. The person keeps or reverts them; Save stays theirs. */
const stageBar = (h: H, t: ViewInputs['t'], count: number): Html => h.div([
  h.Key('agent-stage'), h.Id('sotai-agent-stage'),
  h.Class('mb-3 flex items-center gap-2 rounded-md border border-accent/40 bg-accent/5 px-3 py-2 text-sm'),
], [
  h.span([h.Class('min-w-0 flex-1')], [t('agentSurface.stage.filledSettings', { count })]),
  button(h, { variant: 'ghost', size: 'sm', onClick: Message.ChoseStage({ keep: false }), attributes: [h.DataAttribute('agent-action', 'revert')] }, [t('agentSurface.stage.revert')]),
  button(h, { variant: 'secondary', size: 'sm', onClick: Message.ChoseStage({ keep: true }), attributes: [h.DataAttribute('agent-action', 'keep')] }, [t('agentSurface.stage.keep')]),
]);

const frame = (h: H, className: string, children: ReadonlyArray<Html | string | null>): Html => h.div([h.Class(className)], children);

/** A viewer below admin: the page is not theirs. The link goes back to the space. */
const noAccess = (h: H, model: Model, t: ViewInputs['t']): Html => {
  const to = `/s/${encodeURIComponent(model.space)}`;

  return frame(h, 'flex h-full flex-col items-center justify-center gap-3 p-8 text-center', [
    h.p([h.Class('text-sm text-muted dark:text-muted')], [t('spaceSettings.noAccess')]),
    h.a([h.Href(to), h.OnClick(Message.OpenedLink({ url: to })), h.Class('text-sm text-accent underline underline-offset-2 dark:text-accent')], [t('spaceSettings.backToSpace')]),
  ]);
};

/**
 * The Site tab holds the publication card, and the SEO form with its save bar when the repository files can be read. A space
 * admin who may not read them (a 403) still sees the publication card. While the files load, or after a failed read, it is empty.
 */
const siteTab = (h: H, model: Model, t: ViewInputs['t']): Html | null => {
  if (Predicate.isTagged(model.appearance, 'Forbidden')) return publicationView(h, model, t);

  if (!Predicate.isTagged(model.appearance, 'Ready')) return null;

  return h.div([h.Class('space-y-6')], [publicationView(h, model, t), seoView(h, model, t), saveBar(h, model, 'site', t)]);
};

const tabBody = (h: H, model: Model, tab: SettingsTab, t: ViewInputs['t']): Html | null => {
  if (tab === 'site') return siteTab(h, model, t);

  if (!Predicate.isTagged(model.appearance, 'Ready')) return null;

  return tab === 'appearance' ? appearanceView(h, model, t) : pdfView(h, model, t);
};

/**
 * `/s/:space/settings`: "Site & PDF" for space admins. The publication summary (kept in Sotai), the SEO form, the public
 * site's stylesheet with a live preview, and the PDF header, footer and print CSS. Files live in `.folio/` in the
 * repository and are saved one tab at a time, one commit per save. The tab is the address's `?tab=`.
 */
export const view = defineView<Model, Message, ViewInputs>((model, { t, tab, staged }, h: H) => {
  const screen = screenOf(model);

  if (screen === 'Loading') return frame(h, 'p-8 text-sm text-muted', [t('ui.loading')]);

  if (screen === 'NoAccess') return noAccess(h, model, t);
  const appearance = model.appearance;

  return frame(h, 'mx-auto w-full max-w-6xl p-4 md:p-6', [
    assetInput(h, t),
    h.div([h.Class('mb-4')], [
      h.h1([h.Class('text-lg font-semibold text-foreground dark:text-foreground')], [t('spaceSettings.title')]),
      h.p([h.Class('break-words text-sm text-muted dark:text-muted')], [spaceName(model)]),
    ]),
    h.div([h.Class('mb-5 max-w-full overflow-x-auto')], [tabs(h, {
      bundle: SettingsTabs, model: model.tabs, toParentMessage: message => Message.GotTabs({ message }),
      tabs: TAB_KEYS, selected: tab, ariaLabel: t('spaceSettings.title'),
      tabLabel: key => `${t(`spaceSettings.tabs.${key}`)}${tabDirty(model, key) ? ' •' : ''}`,
    })]),
    Predicate.isTagged(appearance, 'Loading') ? h.p([h.Class('text-sm text-muted')], [t('ui.loading')]) : null,
    Predicate.isTagged(appearance, 'Failed') || Predicate.isTagged(appearance, 'Forbidden') ? h.p([h.Role('status'), h.Class('mb-4 text-sm text-danger dark:text-danger')], [
      Predicate.isTagged(appearance, 'Forbidden') ? t('spaceSettings.filesForbidden') : failureText(t, appearance.failure, 'spaceSettings.loadFailed'), ' ',
      ...(Predicate.isTagged(appearance, 'Failed') ? [h.button([h.Type('button'), h.OnClick(Message.PressedRetry()), h.Class('underline underline-offset-2')], [t('auth.retry')])] : []),
    ]) : null,
    staged ? stageBar(h, t, staged) : null,
    tabBody(h, model, tab, t),
    dialogView(h, model, t),
  ]);
});
