import i18next from 'i18next';
import { type HtmlBuilder } from 'foldkit/html';
import { type Message } from './message';

export type H = HtmlBuilder<Message>;

export type T = (key: string, values?: Record<string, unknown>) => string;

const cache = new Map<string, T>();

/** One translate function per language and bundle, so a memoised row sees the same function between renders. */
export const translate = (locale: string, namespace: 'app' | 'bases' = 'app'): T => {
  const id = `${namespace}:${locale}`;
  let t = cache.get(id);

  if (!t) {
    const fixed = i18next.getFixedT(locale, namespace);
    t = (key, values) => String(fixed(key, values));
    cache.set(id, t);
  }

  return t;
};
