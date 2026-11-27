/**
 * The decisions of scripts/translate-i18n.ts, with no I/O: which strings of a bundle a language still lacks, what a
 * translation must keep from its English source, and how a bundle is rebuilt from translated strings.
 *
 * Pure on purpose: no imports, no clock, no files, no network. The plural categories of a language come in as an
 * argument (the script reads them from `Intl.PluralRules`), so the same input gives the same answer on every machine.
 */

export const PLURAL_CATEGORIES = ['zero', 'one', 'two', 'few', 'many', 'other'] as const;

export type PluralCategory = (typeof PLURAL_CATEGORIES)[number];

export type PluralForms = Partial<Record<PluralCategory, string>>;

type PathSegment = string | number;

/** One translatable thing in a bundle: a string, a plural family (`pages_one`, `pages_other`, ...) or a list of strings. */
export type Unit =
  | { kind: 'text'; id: string; path: PathSegment[]; value: string }
  | { kind: 'plural'; id: string; path: PathSegment[]; value: PluralForms }
  | { kind: 'list'; id: string; path: PathSegment[]; value: string[] };

export type UnitValue = Unit['value'];

export interface Issue {
  id: string;
  message: string;
}

const PLURAL_SUFFIX = /^(.*)_(zero|one|two|few|many|other)$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The units of a bundle, in file order. Throws on a value that is not a string, a list of strings or an object. */
export function unitsOf(bundle: unknown): Unit[] {
  const units: Unit[] = [];
  const byId = new Map<string, Unit>();

  const add = (unit: Unit): void => {
    if (byId.has(unit.id)) throw new Error(`Two keys in one bundle give the id "${unit.id}": rename one of them.`);
    byId.set(unit.id, unit);
    units.push(unit);
  };

  const walk = (node: Record<string, unknown>, parent: PathSegment[]): void => {
    const families = new Map<string, Extract<Unit, { kind: 'plural' }>>();

    for (const [key, child] of Object.entries(node)) {
      const here = [...parent, key];
      const plural = typeof child === 'string' ? PLURAL_SUFFIX.exec(key) : null;

      if (plural) {
        const path = [...parent, plural[1]];
        let family = families.get(plural[1]);

        if (!family) {
          family = { kind: 'plural', id: path.join('.'), path, value: {} };
          families.set(plural[1], family);
          add(family);
        }

        family.value[plural[2] as PluralCategory] = child as string;
      } else if (typeof child === 'string') {
        add({ kind: 'text', id: here.join('.'), path: here, value: child });
      } else if (Array.isArray(child)) {
        if (!child.every((item) => typeof item === 'string')) throw new Error(`"${here.join('.')}" is a list with a value that is not a string.`);
        add({ kind: 'list', id: here.join('.'), path: here, value: child as string[] });
      } else if (isRecord(child)) {
        walk(child, here);
      } else {
        throw new Error(`"${here.join('.')}" holds a value that is not a string, a list of strings or an object.`);
      }
    }
  };

  if (!isRecord(bundle)) throw new Error('A bundle must be a JSON object.');
  walk(bundle, []);

  return units;
}

/** Plural categories in the fixed order the bundles use. */
export function orderedCategories(categories: readonly string[]): PluralCategory[] {
  return PLURAL_CATEGORIES.filter((category) => categories.includes(category));
}

function hasText(value: string): boolean {
  return value.trim() !== '';
}

/** A unit of `target` that is complete for the language: same kind, no empty string, every plural category present. */
function isComplete(english: Unit, existing: Unit | undefined, categories: readonly PluralCategory[]): boolean {
  if (!existing || existing.kind !== english.kind) return false;

  switch (existing.kind) {
    case 'text':
      return hasText(existing.value);
    case 'list':
      return existing.value.length === (english.value as string[]).length && existing.value.every(hasText);
    case 'plural':
      return categories.every((category) => hasText(existing.value[category] ?? ''));
  }
}

/**
 * The English units that the target bundle still lacks: absent, incomplete, or present but failing `checkTranslation`
 * (a dropped placeholder, translated code syntax). The script retranslates all of them, so one rerun repairs a bundle.
 */
export function missingUnits(english: readonly Unit[], target: readonly Unit[], categories: readonly PluralCategory[], oneIsExact: boolean): Unit[] {
  const existing = new Map(target.map((unit) => [unit.id, unit]));

  return english.filter((unit) => {
    const found = existing.get(unit.id);

    return !isComplete(unit, found, categories) || checkTranslation(unit, found?.value, categories, oneIsExact).length > 0;
  });
}

/** Whether the language's "one" plural form is used for the number 1 only (German, Spanish); false for French (0, 1.5), Portuguese and Russian (21). */
export function isOneExact(select: (n: number) => string): boolean {
  return [0, 1.5, 21].every((n) => select(n) !== 'one');
}

// ---------- what a translation must keep ----------

/** `{{count}}` and `$t(key)`, with inner spaces removed, sorted. */
export function placeholdersOf(text: string): string[] {
  const found = text.match(/\{\{[^{}]*\}\}|\$t\([^)]*\)/g) ?? [];

  return found.map((placeholder) => placeholder.replace(/\s+/g, '')).sort();
}

/**
 * HTML tags and numbered Trans tags (`<0>`), sorted. An angle-bracket word such as `<name>` or `<your token>` is
 * text a person reads, and a translation may translate it.
 */
export function tagsOf(text: string): string[] {
  return (text.match(/<\/?(?:\d+|a|abbr|b|br|code|em|i|kbd|li|ol|p|pre|s|small|span|strong|sub|sup|u|ul)(?:\s[^<>]*)?\/?>/gi) ?? []).sort();
}

/**
 * Text that a person types or reads as code: each `backtick span` (with its backticks) and the `formula.<name>` syntax.
 * A translation must keep it letter for letter, or the hint teaches a spelling that does not work.
 */
export function codeSyntaxOf(text: string): string[] {
  return text.match(/`[^`]+`|\bformula\.(?:<[^<>]*>|[\w-]+)/g) ?? [];
}

function sameList(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((item, index) => item === b[index]);
}

function checkString(id: string, english: string, translated: string): Issue[] {
  const issues: Issue[] = [];

  if (!hasText(translated)) return [{ id, message: 'empty value' }];
  const wantPlaceholders = placeholdersOf(english);
  const gotPlaceholders = placeholdersOf(translated);

  if (!sameList(wantPlaceholders, gotPlaceholders)) {
    issues.push({ id, message: `placeholders differ: English has [${wantPlaceholders.join(' ')}], translation has [${gotPlaceholders.join(' ')}]` });
  }

  const lost = codeSyntaxOf(english).filter((token) => !translated.includes(token));

  if (lost.length > 0) issues.push({ id, message: `code syntax not kept verbatim: ${lost.join(' ')}` });
  const wantTags = tagsOf(english);
  const gotTags = tagsOf(translated);

  if (!sameList(wantTags, gotTags)) issues.push({ id, message: `tags differ: English has [${wantTags.join(' ')}], translation has [${gotTags.join(' ')}]` });

  return issues;
}

/**
 * What a translation of `english` must look like for a language with these plural categories.
 * `oneIsExact` is true when the language's "one" form is used for the number 1 only (German, Spanish); it then keeps
 * what the English "one" form keeps, which may be no `{{count}}`. Otherwise (Russian "one" also covers 21) every form
 * keeps what the English "other" form keeps.
 */
export function checkTranslation(english: Unit, translated: unknown, categories: readonly PluralCategory[], oneIsExact: boolean): Issue[] {
  const { id } = english;

  switch (english.kind) {
    case 'text':
      return typeof translated === 'string' ? checkString(id, english.value, translated) : [{ id, message: 'expected a string' }];
    case 'list': {
      if (!Array.isArray(translated) || !translated.every((item) => typeof item === 'string')) return [{ id, message: 'expected a list of strings' }];

      if (translated.length !== english.value.length) return [{ id, message: `expected ${english.value.length} items, got ${translated.length}` }];

      return english.value.flatMap((item, index) => checkString(`${id}.${index}`, item, translated[index] as string));
    }

    case 'plural': {
      if (!isRecord(translated)) return [{ id, message: `expected an object with the plural forms [${categories.join(' ')}]` }];
      const issues: Issue[] = [];
      const got = Object.keys(translated);

      if (!sameList([...got].sort(), [...categories].sort())) {
        issues.push({ id, message: `plural forms are [${got.join(' ')}], the language needs [${categories.join(' ')}]` });
      }

      const fallback = english.value.other ?? Object.values(english.value)[0] ?? '';

      for (const category of categories) {
        const reference = oneIsExact && category === 'one' ? (english.value.one ?? fallback) : fallback;
        const form = translated[category];

        if (typeof form !== 'string') {
          if (got.includes(category)) issues.push({ id: `${id}_${category}`, message: 'expected a string' });
          continue;
        }

        issues.push(...checkString(`${id}_${category}`, reference, form));
      }

      return issues;
    }
  }
}

function letters(text: string): string {
  return text.replace(/\{\{[^{}]*\}\}|\$t\([^)]*\)|<[^<>]*>/g, '').replace(/[^\p{L}]/gu, '');
}

/** Ids whose translation equals the English text. A warning only: "OK" and "URL" are fine. */
export function identicalToEnglish(english: readonly Unit[], translated: ReadonlyMap<string, UnitValue>): string[] {
  const ids: string[] = [];

  for (const unit of english) {
    const value = translated.get(unit.id);

    if (value === undefined) continue;

    const pairs: Array<[string, string]> =
      unit.kind === 'text'
        ? [[unit.value, value as string]]
        : unit.kind === 'list'
          ? unit.value.map((item, index): [string, string] => [item, (value as string[])[index] ?? ''])
          : [[unit.value.other ?? '', (value as PluralForms).other ?? '']];

    if (pairs.some(([en, tr]) => letters(en) !== '' && en === tr)) ids.push(unit.id);
  }

  return ids;
}

// ---------- the whole bundle ----------

/**
 * Check a written bundle against English: valid JSON, same keys apart from plural forms, and every string passes
 * `checkTranslation`.
 */
export function checkBundleText(english: unknown, targetText: string, categories: readonly PluralCategory[], oneIsExact: boolean): Issue[] {
  let target: unknown;

  try {
    target = JSON.parse(targetText);
  } catch (error) {
    return [{ id: '(file)', message: `not valid JSON: ${(error as Error).message}` }];
  }

  const enUnits = unitsOf(english);
  const trUnits = unitsOf(target);
  const issues: Issue[] = [];
  const enIds = new Set(enUnits.map((unit) => unit.id));
  const trById = new Map(trUnits.map((unit) => [unit.id, unit]));

  for (const unit of enUnits) {
    const found = trById.get(unit.id);

    if (!found) issues.push({ id: unit.id, message: 'missing' });
    else if (found.kind !== unit.kind) issues.push({ id: unit.id, message: `is a ${found.kind}, English has a ${unit.kind}` });
    else issues.push(...checkTranslation(unit, found.value, categories, oneIsExact));
  }

  for (const unit of trUnits) if (!enIds.has(unit.id)) issues.push({ id: unit.id, message: 'not in English' });

  return issues;
}

/**
 * The target bundle: the English structure and key order, each unit replaced by its translation. A unit with no
 * translation is left out. A plural family takes the language's categories where the English family sat.
 */
export function buildBundle(english: unknown, translations: ReadonlyMap<string, UnitValue>, categories: readonly PluralCategory[]): Record<string, unknown> {
  const walk = (node: Record<string, unknown>, parent: PathSegment[]): Record<string, unknown> => {
    const out: Record<string, unknown> = {};
    const doneFamilies = new Set<string>();

    for (const [key, child] of Object.entries(node)) {
      const plural = typeof child === 'string' ? PLURAL_SUFFIX.exec(key) : null;

      if (plural) {
        if (doneFamilies.has(plural[1])) continue;
        doneFamilies.add(plural[1]);
        const forms = translations.get([...parent, plural[1]].join('.')) as PluralForms | undefined;

        if (forms) for (const category of categories) out[`${plural[1]}_${category}`] = forms[category] as string;
      } else if (isRecord(child)) {
        const inner = walk(child, [...parent, key]);

        if (Object.keys(inner).length > 0) out[key] = inner;
      } else {
        const value = translations.get([...parent, key].join('.'));

        if (value !== undefined) out[key] = value;
      }
    }

    return out;
  };

  return walk(english as Record<string, unknown>, []);
}

// ---------- the model's reply ----------

export interface Reply {
  translations: Record<string, unknown>;
  glossary: Record<string, string>;
}

/** Parse the model's reply: JSON (possibly inside a code fence) with `translations` and an optional `glossary`. */
export function parseReply(text: string): Reply | { error: string } {
  const body = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  let value: unknown;

  try {
    value = JSON.parse(body);
  } catch (error) {
    return { error: `reply is not valid JSON: ${(error as Error).message}` };
  }

  if (!isRecord(value) || !isRecord(value.translations)) return { error: 'reply has no "translations" object' };
  const glossary: Record<string, string> = {};

  if (isRecord(value.glossary)) {
    for (const [term, translation] of Object.entries(value.glossary)) if (typeof translation === 'string' && hasText(translation)) glossary[term] = translation;
  }

  return { translations: value.translations, glossary };
}

/** Split units into batches that stay under a character and a count limit. A unit over the limit gets its own batch. */
export function batchUnits(units: readonly Unit[], maxChars: number, maxUnits: number): Unit[][] {
  const size = (unit: Unit): number => JSON.stringify(unit.value).length + unit.id.length;
  const batches: Unit[][] = [];
  let current: Unit[] = [];
  let chars = 0;

  for (const unit of units) {
    if (current.length > 0 && (chars + size(unit) > maxChars || current.length >= maxUnits)) {
      batches.push(current);
      current = [];
      chars = 0;
    }

    current.push(unit);
    chars += size(unit);
  }

  if (current.length > 0) batches.push(current);

  return batches;
}
