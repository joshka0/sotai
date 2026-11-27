/**
 * How a zone reads its bundle files. English is imported
 * eagerly, so the first paint and the tests need no await. Every other
 * language is a dynamic import that runs when the language is chosen
 * (./load.ts), so a person downloads only the language in use. A zone hands
 * over everything next to its register module; a language whose file is
 * absent simply is not there.
 *
 * Dependency-free on purpose. Every zone imports this, including the ones
 * that must not depend on the central i18n bootstrap.
 */

/** What `import.meta.glob('./*.json', { eager: true, import: 'default' })` returns. */
export type BundleModules = Record<string, unknown>;

/** './en.json' -> 'en' */
function languageOf(file: string): string {
  const name = file.slice(file.lastIndexOf('/') + 1);

  return name.slice(0, name.lastIndexOf('.'));
}

export function bundlesFrom(modules: BundleModules): Record<string, object> {
  const bundles: Record<string, object> = {};

  for (const [file, bundle] of Object.entries(modules)) {
    if (bundle && typeof bundle === 'object') bundles[languageOf(file)] = bundle as object;
  }

  return bundles;
}

/** What `import.meta.glob('./*.json', { import: 'default' })` returns: one loader per file. */
export type LazyBundleModules = Record<string, () => Promise<unknown>>;

/** language -> a loader for that language's bundle in one zone folder. */
export type BundleLoaders = Record<string, () => Promise<object>>;

export function loadersFrom(modules: LazyBundleModules): BundleLoaders {
  const loaders: BundleLoaders = {};

  for (const [file, load] of Object.entries(modules)) {
    loaders[languageOf(file)] = async () => {
      const bundle = await load();

      if (!bundle || typeof bundle !== 'object') throw new Error(`Translation bundle ${file} is not an object.`);

      return bundle;
    };
  }

  return loaders;
}

/** The bundle of `lang` in one folder, or `{}` when the folder has no file for it (a partly translated language falls back to English per key). */
export async function loadBundle(loaders: BundleLoaders, lang: string): Promise<object> {
  return (await loaders[lang]?.()) ?? {};
}
