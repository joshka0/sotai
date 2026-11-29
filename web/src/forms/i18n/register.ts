import { productName } from '../../theme';
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import { bundlesFrom, loadBundle, loadersFrom } from '../../i18n/bundles';
import { STANDALONE_LANGUAGE } from '../../i18n/standalone';

/**
 * Round FORMS — mirrors web/src/tables/i18n/register.ts / web/src/markdown/
 * i18n/register.ts: this zone owns and registers its own 'forms' bundle at
 * import time, idempotently. Kept separate from 'app'/'markdown' namespaces
 * on purpose — FormRenderer is mounted from BOTH (the page route and the
 * `::form{id}` embed widget), and it must not need either.
 */
if (!i18next.isInitialized) {
  void i18next.use(initReactI18next).init({
    lng: STANDALONE_LANGUAGE,
    fallbackLng: STANDALONE_LANGUAGE,
    ns: ['forms'],
    defaultNS: 'forms',
    resources: {},
    interpolation: { escapeValue: false, defaultVariables: { productName: productName() } },
  });
}

const NS = 'forms';

// English ships with the app; every other language next to this file loads on demand (web/src/i18n/load.ts).
const bundles = bundlesFrom(import.meta.glob('./en.json', { eager: true, import: 'default' }));

const loaders = loadersFrom(import.meta.glob(['./*.json', '!./en.json'], { import: 'default' }));

function register(lang: string, bundle: object): void {
  if (!i18next.hasResourceBundle(lang, NS)) {
    i18next.addResourceBundle(lang, NS, bundle);
  }
}

for (const [lang, bundle] of Object.entries(bundles)) register(lang, bundle);

/** Registers this zone's bundle for `lang`: called by loadLanguage before the language is switched. */
export async function loadLanguage(lang: string): Promise<void> {
  register(lang, await loadBundle(loaders, lang));
}
