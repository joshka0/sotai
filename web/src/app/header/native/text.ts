import i18next from 'i18next';
import { apiErrorText } from '../../errorText';

/** One translate function for the interface language of the header. */
export const textOf = (locale: string) => {
  const t = i18next.getFixedT(locale, 'app');

  return (key: string, values?: Record<string, unknown>): string => String(t(key, values));
};

/** The words for a failed request. The server's own answer wins over the fallback key, as in the React views. */
export const errorText = (locale: string, error: unknown, key?: string): string => apiErrorText(textOf(locale), error, key);

