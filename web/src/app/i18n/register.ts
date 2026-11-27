import { productName } from '../../theme';
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import { bundlesFrom, loadBundle, loadersFrom, type BundleLoaders } from '../../i18n/bundles';
import { STANDALONE_LANGUAGE } from '../../i18n/standalone';

/**
 * Round 10 (i18n) — DEV-PLAN's per-zone scheme, mirroring diagrams/i18n and
 * editor/i18n exactly: this zone (app/, the biggest one — SHELL's own UI)
 * owns and registers its own bundle under its own namespace, at import
 * time, idempotently. The central web/src/i18n/ module (also SHELL-owned,
 * see its own doc comment) is what actually drives language resolution and
 * switching; this file only makes the `app` namespace's strings available
 * to it, and works standalone (English, no detection) if this module is
 * somehow reached before the central one has run.
 */
if (!i18next.isInitialized) {
  void i18next.use(initReactI18next).init({
    lng: STANDALONE_LANGUAGE,
    fallbackLng: STANDALONE_LANGUAGE,
    ns: ['app'],
    defaultNS: 'app',
    resources: {},
    interpolation: { escapeValue: false, defaultVariables: { productName: productName() } },
  });
}

const NS = 'app';

/**
 * The app bundle is this folder's `<lang>.json` plus sub-bundles, each owned by the screen that adds it. English
 * ships with the app; every other language loads on demand (web/src/i18n/load.ts). A new sub-bundle folder
 * goes into `eager`, `lazy` and the merge order in `register`.
 */
const eager = {
  artifacts: bundlesFrom(import.meta.glob('./artifacts/en.json', { eager: true, import: 'default' })),
  viewerRefusal: bundlesFrom(import.meta.glob('./viewerRefusal/en.json', { eager: true, import: 'default' })),
  main: bundlesFrom(import.meta.glob('./en.json', { eager: true, import: 'default' })),
  properties: bundlesFrom(import.meta.glob('../properties/i18n/en.json', { eager: true, import: 'default' })),
  brand: bundlesFrom(import.meta.glob('./brand/en.json', { eager: true, import: 'default' })),
  removal: bundlesFrom(import.meta.glob('./removal/en.json', { eager: true, import: 'default' })),
  ingest: bundlesFrom(import.meta.glob('./ingest/en.json', { eager: true, import: 'default' })),
  runtime: bundlesFrom(import.meta.glob('./runtime/en.json', { eager: true, import: 'default' })),
  session: bundlesFrom(import.meta.glob('./session/en.json', { eager: true, import: 'default' })),
  request: bundlesFrom(import.meta.glob('./request/en.json', { eager: true, import: 'default' })),
  nativeBoard: bundlesFrom(import.meta.glob('./native-board/en.json', { eager: true, import: 'default' })),
  chat: bundlesFrom(import.meta.glob('./chat/en.json', { eager: true, import: 'default' })),
  spaceHome: bundlesFrom(import.meta.glob('./spaceHome/en.json', { eager: true, import: 'default' })),
  saveBar: bundlesFrom(import.meta.glob('./saveBar/en.json', { eager: true, import: 'default' })),
  taskBoard: bundlesFrom(import.meta.glob('./taskBoard/en.json', { eager: true, import: 'default' })),
  pageKinds: bundlesFrom(import.meta.glob('./pageKinds/en.json', { eager: true, import: 'default' })),
  switcher: bundlesFrom(import.meta.glob('./switcher/en.json', { eager: true, import: 'default' })),
  general: bundlesFrom(import.meta.glob('./general/en.json', { eager: true, import: 'default' })),
  activity: bundlesFrom(import.meta.glob('./activity/en.json', { eager: true, import: 'default' })),
  integrationHealth: bundlesFrom(import.meta.glob('./integrationHealth/en.json', { eager: true, import: 'default' })),
  signIn: bundlesFrom(import.meta.glob('./signIn/en.json', { eager: true, import: 'default' })),
  microsoftLink: bundlesFrom(import.meta.glob('./microsoftLink/en.json', { eager: true, import: 'default' })),
  guestAccess: bundlesFrom(import.meta.glob('./guestAccess/en.json', { eager: true, import: 'default' })),
  inviteAccept: bundlesFrom(import.meta.glob('./inviteAccept/en.json', { eager: true, import: 'default' })),
  comments: bundlesFrom(import.meta.glob('../comments/i18n/en.json', { eager: true, import: 'default' })),
  trash: bundlesFrom(import.meta.glob('../trash/i18n/en.json', { eager: true, import: 'default' })),
  sharedLinks: bundlesFrom(import.meta.glob('../sharedLinks/i18n/en.json', { eager: true, import: 'default' })),
  tasks: bundlesFrom(import.meta.glob('../tasks/i18n/en.json', { eager: true, import: 'default' })),
};

type Part = keyof typeof eager;

const lazy: Record<Part, BundleLoaders> = {
  artifacts: loadersFrom(import.meta.glob(['./artifacts/*.json', '!./artifacts/en.json'], { import: 'default' })),
  viewerRefusal: loadersFrom(import.meta.glob(['./viewerRefusal/*.json', '!./viewerRefusal/en.json'], { import: 'default' })),
  main: loadersFrom(import.meta.glob(['./*.json', '!./en.json'], { import: 'default' })),
  properties: loadersFrom(import.meta.glob(['../properties/i18n/*.json', '!../properties/i18n/en.json'], { import: 'default' })),
  brand: loadersFrom(import.meta.glob(['./brand/*.json', '!./brand/en.json'], { import: 'default' })),
  removal: loadersFrom(import.meta.glob(['./removal/*.json', '!./removal/en.json'], { import: 'default' })),
  ingest: loadersFrom(import.meta.glob(['./ingest/*.json', '!./ingest/en.json'], { import: 'default' })),
  runtime: loadersFrom(import.meta.glob(['./runtime/*.json', '!./runtime/en.json'], { import: 'default' })),
  session: loadersFrom(import.meta.glob(['./session/*.json', '!./session/en.json'], { import: 'default' })),
  request: loadersFrom(import.meta.glob(['./request/*.json', '!./request/en.json'], { import: 'default' })),
  nativeBoard: loadersFrom(import.meta.glob(['./native-board/*.json', '!./native-board/en.json'], { import: 'default' })),
  chat: loadersFrom(import.meta.glob(['./chat/*.json', '!./chat/en.json'], { import: 'default' })),
  spaceHome: loadersFrom(import.meta.glob(['./spaceHome/*.json', '!./spaceHome/en.json'], { import: 'default' })),
  saveBar: loadersFrom(import.meta.glob(['./saveBar/*.json', '!./saveBar/en.json'], { import: 'default' })),
  taskBoard: loadersFrom(import.meta.glob(['./taskBoard/*.json', '!./taskBoard/en.json'], { import: 'default' })),
  pageKinds: loadersFrom(import.meta.glob(['./pageKinds/*.json', '!./pageKinds/en.json'], { import: 'default' })),
  switcher: loadersFrom(import.meta.glob(['./switcher/*.json', '!./switcher/en.json'], { import: 'default' })),
  general: loadersFrom(import.meta.glob(['./general/*.json', '!./general/en.json'], { import: 'default' })),
  activity: loadersFrom(import.meta.glob(['./activity/*.json', '!./activity/en.json'], { import: 'default' })),
  integrationHealth: loadersFrom(import.meta.glob(['./integrationHealth/*.json', '!./integrationHealth/en.json'], { import: 'default' })),
  signIn: loadersFrom(import.meta.glob(['./signIn/*.json', '!./signIn/en.json'], { import: 'default' })),
  microsoftLink: loadersFrom(import.meta.glob(['./microsoftLink/*.json', '!./microsoftLink/en.json'], { import: 'default' })),
  guestAccess: loadersFrom(import.meta.glob(['./guestAccess/*.json', '!./guestAccess/en.json'], { import: 'default' })),
  inviteAccept: loadersFrom(import.meta.glob(['./inviteAccept/*.json', '!./inviteAccept/en.json'], { import: 'default' })),
  comments: loadersFrom(import.meta.glob(['../comments/i18n/*.json', '!../comments/i18n/en.json'], { import: 'default' })),
  trash: loadersFrom(import.meta.glob(['../trash/i18n/*.json', '!../trash/i18n/en.json'], { import: 'default' })),
  sharedLinks: loadersFrom(import.meta.glob(['../sharedLinks/i18n/*.json', '!../sharedLinks/i18n/en.json'], { import: 'default' })),
  tasks: loadersFrom(import.meta.glob(['../tasks/i18n/*.json', '!../tasks/i18n/en.json'], { import: 'default' })),
};

/**
 * Deep merges, in this order: every one adds keys to a group the top-level bundle already has, or adds a group.
 * `properties` goes in with the top-level bundle itself.
 */
function register(lang: string, parts: Record<Part, object | undefined>): void {
  if (i18next.hasResourceBundle(lang, NS)) return;
  i18next.addResourceBundle(lang, NS, { ...parts.main, ...parts.properties });

  for (const part of ['artifacts', 'viewerRefusal', 'brand', 'removal', 'ingest', 'runtime', 'session', 'request', 'nativeBoard', 'chat', 'spaceHome', 'saveBar', 'taskBoard', 'pageKinds', 'switcher', 'general', 'activity', 'integrationHealth', 'signIn', 'microsoftLink', 'guestAccess', 'inviteAccept', 'comments', 'trash', 'sharedLinks', 'tasks'] as const) {
    i18next.addResourceBundle(lang, NS, parts[part] ?? {}, true, true);
  }
}

for (const lang of Object.keys(eager.main)) {
  register(lang, Object.fromEntries(Object.entries(eager).map(([part, bundles]) => [part, bundles[lang]])) as Record<Part, object | undefined>);
}

/** Registers the app bundle for `lang`, every sub-bundle included: called by loadLanguage before the language is switched. */
export async function loadLanguage(lang: string): Promise<void> {
  const parts = Object.keys(lazy) as Part[];
  const loaded = await Promise.all(parts.map((part) => loadBundle(lazy[part], lang)));
  register(lang, Object.fromEntries(parts.map((part, i) => [part, loaded[i]])) as Record<Part, object | undefined>);
}

/** Namespaced lookup for the rare non-React caller in this zone (e.g. a toast fired from a non-component helper). */
export function t(key: string, options?: Record<string, unknown>): string {
  return i18next.t(`${NS}:${key}`, options ?? {}) as string;
}
