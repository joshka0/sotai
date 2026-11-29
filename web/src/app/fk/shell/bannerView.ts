import { type Html, type HtmlBuilder } from 'foldkit/html';
import i18next from 'i18next';
import { type Message } from '../root/message';
import { type Model } from '../root/model';

/** The demo banner: only when the session says the instance is a public demo. It names the reset interval in hours, or says the data is reset regularly. */
export const bannerView = (model: Model, h: HtmlBuilder<Message>): Html | null => {
  const phase = model.auth.phase;
  const demo = phase._tag === 'Authenticated' ? phase.state.demo : undefined;

  if (!demo) return null;
  const t = i18next.getFixedT(model.locale, 'app');

  return h.div([
    h.Key('demo-banner'), h.Role('status'),
    h.Class('shrink-0 bg-warning-muted px-3 py-1 text-center text-xs leading-snug text-warning dark:bg-warning-muted dark:text-warning'),
  ], [String(demo.resetHours ? t('auth.demo.banner', { count: demo.resetHours }) : t('auth.demo.bannerNoInterval'))]);
};

/**
 * The instance logo and name. In dark mode the dark logo shows when the instance has one, else the light logo: both
 * images are drawn and the dark variant of the stylesheet picks one, so no code reads the colour scheme.
 */
export const brandView = (model: Model, h: HtmlBuilder<Message>): Html => {
  const { light, dark } = model.brandLogo;
  const image = (src: string, className: string) => h.img([h.Src(src), h.Width('24'), h.Height('24'), h.Alt(''), h.Class(className)]);

  return h.span([h.Key('brand'), h.Class('inline-flex shrink-0 items-center gap-2 text-sm font-semibold text-foreground max-sm:hidden')], [
    ...(dark === null ? [image(light, '')] : [image(light, 'dark:hidden'), image(dark, 'hidden dark:inline')]),
    h.span([], [model.brand]),
  ]);
};
