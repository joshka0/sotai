import { type Html } from 'foldkit/html';
import { SITE_CSS_HOOKS } from '../appearanceLogic';
import { sanitizeDraftCss } from '../sanitizeDraft';
import { assetsPanel } from './assetsView';
import { type Model } from './model';
import { PreviewFrame } from './previewMount';
import { valueOf } from './rules';
import { saveBar } from './saveBarView';
import { codeBox, fileOf, HEADING, SMALL_CAPS, warnings } from './viewParts';
import { type H, type Translate } from './viewTypes';

/** Tab 2: the site's own stylesheet (`.folio/site.css`) next to a live preview of the published site. */
export const appearanceView = (h: H, model: Model, t: Translate): Html => {
  const data = model.appearance._tag === 'Ready' ? model.appearance.data : null;
  // What visitors will get: the same sanitizer as the server's, so the warnings and the preview are the real ones.
  const sanitized = sanitizeDraftCss(valueOf(model, 'site.css'), model.space);

  return h.div([], [
    h.div([h.Class('grid gap-6 lg:grid-cols-2')], [
      h.div([h.Class('min-w-0 space-y-4')], [
        h.section([h.AriaLabelledBy('settings-css')], [
          h.h2([h.Id('settings-css'), h.Class(HEADING)], [t('spaceSettings.appearance.title')]),
          h.p([h.Class('mb-2 mt-1 text-xs text-muted dark:text-muted')], [t('spaceSettings.appearance.intro')]),
          warnings(h, fileOf(model, 'site.css')),
          h.div([h.Class('mt-2')], [codeBox(h, model, {
            file: 'site.css', language: 'css', label: t('spaceSettings.appearance.editorLabel'), lineNumbers: true, className: 'h-[26rem]',
            placeholder: '.sotai-site {\n  --accent: var(--theme-accent);\n}',
          })]),
          sanitized.warnings.length > 0 ? h.div([h.Role('status'), h.Class('mt-2 rounded-md border border-warning bg-warning-muted p-2 text-xs text-warning dark:border-warning dark:bg-warning-muted dark:text-warning')], [
            h.p([h.Class('font-medium')], [t('spaceSettings.appearance.warnings')]),
            h.ul([h.Class('mt-1 list-disc space-y-0.5 pl-5')], sanitized.warnings.map(text => h.li([h.Key(text)], [text]))),
          ]) : null,
        ]),
        h.section([h.AriaLabelledBy('settings-hooks')], [
          h.h3([h.Id('settings-hooks'), h.Class(`mb-1 ${SMALL_CAPS}`)], [t('spaceSettings.appearance.hooks')]),
          h.p([h.Class('mb-2 text-xs text-muted dark:text-muted')], [t('spaceSettings.appearance.hooksHint')]),
          h.ul([h.Class('flex flex-wrap gap-1.5')], SITE_CSS_HOOKS.map(hook => h.li([h.Key(hook)], [
            h.code([h.Class('rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[11px] text-foreground dark:bg-surface-muted dark:text-muted')], [hook])]))),
        ]),
        assetsPanel(h, model, t),
      ]),
      h.section([h.AriaLabelledBy('settings-preview'), h.Class('min-w-0')], [
        h.h3([h.Id('settings-preview'), h.Class(`mb-2 ${SMALL_CAPS}`)], [t('spaceSettings.appearance.preview')]),
        data?.isPublic
          ? h.div([], [
            h.iframe([h.Key('preview-frame'), h.Src(`/public/${encodeURIComponent(model.space)}`), h.Title(t('spaceSettings.appearance.previewTitle')),
              h.OnMount(PreviewFrame({ css: sanitized.css })), h.Class('h-[34rem] w-full rounded-md border border-border bg-surface dark:border-border')], []),
            h.p([h.Class('mt-1.5 text-xs text-muted dark:text-muted')], [t('spaceSettings.appearance.previewHint')]),
          ])
          : data ? h.p([h.Class('rounded-md border border-dashed border-border p-4 text-sm text-muted dark:border-border dark:text-muted')], [t('spaceSettings.appearance.previewNeedsPublic')]) : null,
      ]),
    ]),
    saveBar(h, model, 'appearance', t),
  ]);
};
