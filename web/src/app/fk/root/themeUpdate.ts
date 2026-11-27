import { childTitle } from './childResults';
import { type Model } from './model';

/** The logos of the instance theme in the shape the root keeps. */
export const logoOf = (theme: { logo: string; darkLogo?: string | undefined }): Model['brandLogo'] => ({ light: theme.logo, dark: theme.darkLogo ?? null });

/** The instance theme loads after start. The product name leads the page title until a page sets its own, and the shell draws the logos. */
export const themeChanged = (model: Model, event: Readonly<{ name: string; logo: string; darkLogo: string | null }>): Model => {
  const brandLogo = { light: event.logo, dark: event.darkLogo };

  if (event.name === model.brand) return JSON.stringify(brandLogo) === JSON.stringify(model.brandLogo) ? model : { ...model, brandLogo };
  const title = childTitle(model.child._tag, model.locale, event.name) ?? (model.title === model.brand ? event.name : model.title);

  return { ...model, brand: event.name, brandLogo, title };
};
