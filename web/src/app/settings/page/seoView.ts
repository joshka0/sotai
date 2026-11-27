import { type Html } from 'foldkit/html';
import { select } from '../../fk/kit/select';
import { icon } from '../../sidebar/page/icons';
import {
  canonicalBaseOf, COMMON_LANGUAGES, DESCRIPTION_SOFT_LIMIT, parseSiteJson, robotsAndSitemapUrls, siteFieldErrors, siteString, truncate,
} from '../appearanceLogic';
import { assetPicker } from './assetsView';
import { Message } from './message';
import { type Model } from './model';
import { spaceName, valueOf } from './rules';
import { OTHER_LANGUAGE } from './update';
import { CAPTION, fileOf, FIELD, glyph, HEADING, LINK, SECTION, warnings } from './viewParts';
import { type H, type Translate } from './viewTypes';

const hostOf = (address: string): string => {
  try { return new URL(address).host; } catch { return address; }
};

const circle = (h: H, url: string | null): Html => url
  ? h.img([h.Src(url), h.Alt(''), h.Class('h-5 w-5 rounded-full bg-surface-muted object-contain')])
  : h.span([h.AriaHidden(true), h.Class('h-5 w-5 rounded-full bg-surface-muted dark:bg-surface-muted')], []);

/** What the home page looks like in a search result and in a link card, from the values being edited. */
const preview = (h: H, t: Translate, config: { address: string; title: string; description: string; faviconUrl: string | null; ogImageUrl: string | null }): Html => {
  const host = hostOf(config.address);

  return h.div([h.DataAttribute('testid', 'seo-preview'), h.Class('grid gap-4 md:grid-cols-2')], [
    h.figure([], [
      h.figcaption([h.Class('mb-1.5 text-xs font-medium text-muted dark:text-muted')], [t('spaceSettings.seo.previewSearch')]),
      h.div([h.Class('rounded-lg border border-border bg-surface p-3 dark:border-border dark:bg-surface')], [
        h.div([h.Class('flex items-center gap-2')], [circle(h, config.faviconUrl), h.div([h.Class('min-w-0 leading-tight')], [
          h.p([h.Class('truncate text-xs text-foreground dark:text-foreground')], [host]), h.p([h.Class('truncate text-[11px] text-muted')], [config.address]),
        ])]),
        h.p([h.Class('mt-1.5 truncate text-lg leading-snug text-accent')], [truncate(config.title, 60)]),
        h.p([h.Class('mt-0.5 text-sm leading-snug text-muted dark:text-muted')], [config.description ? truncate(config.description, 160) : t('spaceSettings.seo.previewNoDescription')]),
      ]),
    ]),
    h.figure([], [
      h.figcaption([h.Class('mb-1.5 text-xs font-medium text-muted dark:text-muted')], [t('spaceSettings.seo.previewSocial')]),
      h.div([h.Class('overflow-hidden rounded-lg border border-border bg-surface dark:border-border dark:bg-surface')], [
        h.div([h.Class('flex aspect-[1.91/1] items-center justify-center bg-surface-muted text-muted dark:bg-surface-muted')], [
          config.ogImageUrl ? h.img([h.Src(config.ogImageUrl), h.Alt(''), h.Class('h-full w-full object-cover')]) : h.span([h.AriaLabel(t('spaceSettings.seo.previewNoImage')), h.Role('img')], [icon(h, 'image', 'size-7')]),
        ]),
        h.div([h.Class('p-3')], [
          h.p([h.Class('text-[11px] uppercase tracking-wide text-muted')], [host]),
          h.p([h.Class('mt-0.5 truncate text-sm font-semibold text-foreground dark:text-foreground')], [config.title]),
          config.description ? h.p([h.Class('mt-0.5 line-clamp-2 text-xs text-muted dark:text-muted')], [config.description]) : null,
        ]),
      ]),
    ]),
  ]);
};

/** The SEO form: how the site shows in search results and link cards (`.sotai/site.json`). */
export const seoView = (h: H, model: Model, t: Translate): Html => {
  const raw = valueOf(model, 'site.json');
  const parsed = parseSiteJson(raw);
  const values = parsed.ok ? parsed.value : {};
  const errors = parsed.ok ? siteFieldErrors(values) : {};
  const locked = !parsed.ok;
  const name = spaceName(model);
  const response = model.publication._tag === 'Ready' ? model.publication.response : null;
  const assets = model.appearance._tag === 'Ready' ? model.appearance.data.assets : [];
  const assetUrl = (file: string) => assets.find(asset => asset.name === file)?.url ?? null;
  const description = siteString(values, 'description');
  const lang = siteString(values, 'lang');
  const otherLang = model.otherLanguage || (lang !== '' && !COMMON_LANGUAGES.some(item => item.code === lang));
  const links = response ? robotsAndSitemapUrls(response) : null;

  const input = (id: string, key: string, label: string, max: number, placeholder: string): Html => h.div([], [
    h.label([h.For(id), h.Class(CAPTION)], [label]),
    h.input([h.Id(id), h.Type('text'), h.Value(siteString(values, key)), h.Maxlength(max), h.Placeholder(placeholder), h.Disabled(locked), h.AriaInvalid(Boolean(errors[key])),
      h.OnInput(value => Message.EditedSite({ key, value })), h.Class(FIELD)]),
  ]);

  return h.section([h.AriaLabelledBy('settings-seo'), h.Class(SECTION)], [
    h.h2([h.Id('settings-seo'), h.Class(HEADING)], [t('spaceSettings.seo.title')]),
    h.p([h.Class('mb-3 mt-1 text-xs text-muted dark:text-muted')], [t('spaceSettings.seo.intro')]),
    warnings(h, fileOf(model, 'site.json')),
    locked ? h.p([h.Class('mt-2 text-xs text-danger dark:text-danger')], [t('spaceSettings.seo.invalidJson')]) : null,
    h.div([h.Class('mt-4 grid gap-4 md:grid-cols-2')], [
      input('seo-title', 'title', t('spaceSettings.seo.siteTitle'), 80, name),
      input('seo-tagline', 'tagline', t('spaceSettings.seo.tagline'), 160, ''),
      h.div([h.Class('md:col-span-2')], [
        h.label([h.For('seo-description'), h.Class(CAPTION)], [t('spaceSettings.seo.description')]),
        h.textarea([h.Id('seo-description'), h.Rows(3), h.Maxlength(300), h.Value(description), h.Disabled(locked), h.AriaInvalid(Boolean(errors['description'])),
          h.OnInput(value => Message.EditedSite({ key: 'description', value })), h.Class('kit-well w-full resize-y px-3 py-2 text-body outline-none disabled:opacity-50')]),
        h.p([h.Class(`mt-1 text-xs ${description.length > DESCRIPTION_SOFT_LIMIT ? 'text-warning dark:text-warning' : 'text-muted dark:text-muted'}`)], [
          h.span([h.DataAttribute('testid', 'seo-description-count')], [t('spaceSettings.seo.descriptionCount', { count: description.length, limit: DESCRIPTION_SOFT_LIMIT })]),
          ' · ', t('spaceSettings.seo.descriptionHint'),
        ]),
      ]),
      h.div([], [
        select(h, {
          id: 'seo-lang', label: t('spaceSettings.seo.lang'), value: otherLang ? OTHER_LANGUAGE : lang, className: 'w-full', isDisabled: locked,
          options: [{ value: '', label: t('spaceSettings.seo.langDefault') }, ...COMMON_LANGUAGES.map(item => ({ value: item.code, label: item.label })), { value: OTHER_LANGUAGE, label: t('spaceSettings.seo.langOther') }],
          onChange: value => Message.ChoseLanguage({ value }),
        }),
        otherLang ? h.div([h.Class('mt-1.5')], [
          h.input([h.Id('seo-lang-custom'), h.Type('text'), h.Value(lang), h.AriaLabel(t('spaceSettings.seo.langCustom')), h.Placeholder('en-GB'), h.Attribute('autocapitalize', 'none'), h.Attribute('autocorrect', 'off'),
            h.Spellcheck(false), h.Disabled(locked), h.AriaInvalid(Boolean(errors['lang'])), h.OnInput(value => Message.EditedSite({ key: 'lang', value: value.trim() })), h.Class(FIELD)]),
          errors['lang'] ? h.p([h.Class('mt-1 text-xs text-danger dark:text-danger')], [t('spaceSettings.seo.langInvalid')]) : null,
        ]) : null,
      ]),
      h.div([h.Class('grid gap-4 md:col-span-2 md:grid-cols-3')], [
        assetPicker(h, model, { id: 'seo-og-image', key: 'ogImage', label: t('spaceSettings.seo.ogImage'), value: siteString(values, 'ogImage'), locked }, t),
        assetPicker(h, model, { id: 'seo-favicon', key: 'favicon', label: t('spaceSettings.seo.favicon'), value: siteString(values, 'favicon'), locked }, t),
        assetPicker(h, model, { id: 'seo-logo', key: 'logo', label: t('spaceSettings.seo.logo'), value: siteString(values, 'logo'), locked }, t),
      ]),
    ]),
    Object.keys(errors).length > 0 ? h.p([h.Role('alert'), h.Class('mt-3 text-xs text-danger dark:text-danger')], [t('spaceSettings.seo.invalidFields', { fields: Object.keys(errors).join(', ') })]) : null,
    h.div([h.Class('mt-5')], [preview(h, t, {
      address: response ? canonicalBaseOf(response) : '', title: siteString(values, 'title') || name, description: description || siteString(values, 'tagline'),
      faviconUrl: assetUrl(siteString(values, 'favicon')), ogImageUrl: assetUrl(siteString(values, 'ogImage')),
    })]),
    h.div([h.Class('mt-5 space-y-1.5 text-xs text-muted dark:text-muted')], [
      h.p([], [t('spaceSettings.seo.pageDescriptionHint')]),
      links ? h.p([h.Class('flex flex-wrap items-center gap-x-4 gap-y-1')], [
        h.a([h.Href(links.robots), h.Target('_blank'), h.Rel('noopener noreferrer'), h.Class(LINK)], ['robots.txt', glyph(h, 'externalLink', 'size-[11px]')]),
        h.a([h.Href(links.sitemap), h.Target('_blank'), h.Rel('noopener noreferrer'), h.Class(LINK)], ['sitemap.xml', glyph(h, 'externalLink', 'size-[11px]')]),
      ]) : null,
    ]),
  ]);
};
