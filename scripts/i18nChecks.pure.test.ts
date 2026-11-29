/**
 * What scripts/translate-i18n.ts accepts as a machine translation of an i18n string. Each rejection case is a way a
 * model breaks a string so that the app misbehaves at run time (a placeholder that never fills, a tag that never
 * closes, a hint that teaches a spelling that does not work, a plural that shows no number).
 */
import { describe, expect, it } from 'vitest';
import { buildBundle, checkTranslation, isOneExact, missingUnits, orderedCategories, unitsOf, type PluralCategory, type Unit } from './i18nChecks.pure';

const TWO: PluralCategory[] = ['one', 'other'];

function textUnit(value: string): Unit {
  return unitsOf({ hint: value })[0];
}

function accepts(english: string, translated: string): boolean {
  return checkTranslation(textUnit(english), translated, TWO, true).length === 0;
}

describe('placeholders', () => {
  const english = 'Moved {{count}} pages to {{folder}}';

  it('accepts a translation that keeps every placeholder', () => {
    expect(accepts(english, 'Se movieron {{count}} páginas a {{folder}}')).toBe(true);
  });

  it.each([
    ['changes a placeholder name', 'Se movieron {{número}} páginas a {{folder}}'],
    ['drops a placeholder', 'Se movieron páginas a {{folder}}'],
    ['adds a placeholder', 'Se movieron {{count}} páginas a {{folder}} de {{user}}'],
  ])('rejects a translation that %s', (_name, translated) => {
    expect(accepts(english, translated)).toBe(false);
  });
});

describe('tags', () => {
  const english = 'Read the <0>guide</0> and <strong>save</strong> your work.<br/>';

  it('accepts a translation that keeps every tag', () => {
    expect(accepts(english, 'Lee la <0>guía</0> y <strong>guarda</strong> tu trabajo.<br/>')).toBe(true);
  });

  it.each([
    ['drops a Trans tag pair', 'Lee la guía y <strong>guarda</strong> tu trabajo.<br/>'],
    ['renumbers a Trans tag', 'Lee la <1>guía</1> y <strong>guarda</strong> tu trabajo.<br/>'],
    ['drops an HTML tag pair', 'Lee la <0>guía</0> y guarda tu trabajo.<br/>'],
    ['changes an HTML tag', 'Lee la <0>guía</0> y <b>guarda</b> tu trabajo.<br/>'],
    ['drops the line break', 'Lee la <0>guía</0> y <strong>guarda</strong> tu trabajo.'],
  ])('rejects a translation that %s', (_name, translated) => {
    expect(accepts(english, translated)).toBe(false);
  });

  it.each([
    ['Paste your <your token> here', 'Pega tu <tu token> aquí'],
    ['Name the file <name>', 'Nombra el archivo <nombre>'],
  ])('accepts a translated angle-bracket word: %s', (en, tr) => {
    expect(accepts(en, tr)).toBe(true);
  });
});

describe('code syntax', () => {
  it('accepts a translation that keeps a backtick span verbatim', () => {
    expect(accepts('Type `=SUM(A1:A3)` to add a column', 'Escribe `=SUM(A1:A3)` para sumar una columna')).toBe(true);
  });

  it.each([
    ['translates the span', 'Escribe `=SUMA(A1:A3)` para sumar una columna'],
    ['drops the span', 'Escribe una fórmula para sumar una columna'],
    ['drops the backticks only', 'Escribe =SUM(A1:A3) para sumar una columna'],
  ])('rejects a translation that %s', (_name, translated) => {
    expect(accepts('Type `=SUM(A1:A3)` to add a column', translated)).toBe(false);
  });

  it('rejects a translation that translates formula.<name>', () => {
    expect(accepts('Refer to a column as formula.<name>', 'Refiérete a una columna como fórmula.<name>')).toBe(false);
  });

  it('accepts a translation that keeps formula.<name>', () => {
    expect(accepts('Refer to a column as formula.<name>', 'Refiérete a una columna como formula.<name>')).toBe(true);
  });

  it.each([
    ['Use ` to quote a word', 'Usa ` para citar una palabra'],
    ['An empty `` span stays empty', 'Un tramo `` vacío sigue vacío'],
  ])('accepts a faithful translation of an unmatched or empty backtick: %s', (en, tr) => {
    expect(() => accepts(en, tr)).not.toThrow();
    expect(accepts(en, tr)).toBe(true);
  });
});

describe('empty values', () => {
  it.each([[''], ['   '], ['\n\t']])('rejects the translation %j', (translated) => {
    expect(accepts('Save changes', translated)).toBe(false);
  });
});

describe('isOneExact', () => {
  const select = (lang: string) => (n: number) => new Intl.PluralRules(lang).select(n);

  it.each(['es', 'de', 'it', 'sv', 'et'])('is true for %s, where one means exactly 1', (lang) => {
    expect(isOneExact(select(lang))).toBe(true);
  });

  it.each(['fr', 'pt', 'ru'])('is false for %s, where one covers more than exactly 1', (lang) => {
    expect(isOneExact(select(lang))).toBe(false);
  });
});

describe('plural families', () => {
  const english = unitsOf({ pages_one: 'One page', pages_other: '{{count}} pages' })[0];

  it('rejects a one form without {{count}} where one is not exact (French covers 0 and 1.5)', () => {
    const issues = checkTranslation(english, { one: 'Une page', other: '{{count}} pages' }, ['one', 'many', 'other'], false);
    expect(issues.length).toBeGreaterThan(0);
  });

  it('accepts a one form with {{count}} where one is not exact', () => {
    expect(checkTranslation(english, { one: '{{count}} page', many: '{{count}} de pages', other: '{{count}} pages' }, ['one', 'many', 'other'], false)).toEqual([]);
  });

  it('accepts a one form without {{count}} where one is exact (Spanish)', () => {
    expect(checkTranslation(english, { one: 'Una página', other: '{{count}} páginas' }, TWO, true)).toEqual([]);
  });

  it('rejects an other form without {{count}} even where one is exact', () => {
    expect(checkTranslation(english, { one: 'Una página', other: 'Varias páginas' }, TWO, true).length).toBeGreaterThan(0);
  });
});

describe('an existing translation', () => {
  const english = unitsOf({ moved: 'Moved {{count}} pages', title: 'Pages' });

  it('counts as missing when it fails the checks, so the script retranslates it', () => {
    const target = unitsOf({ moved: 'Se movieron {{número}} páginas', title: 'Páginas' });
    expect(missingUnits(english, target, TWO, true).map((unit) => unit.id)).toEqual(['moved']);
  });

  it('does not count as missing when it passes the checks', () => {
    const target = unitsOf({ moved: 'Se movieron {{count}} páginas', title: 'Páginas' });
    expect(missingUnits(english, target, TWO, true)).toEqual([]);
  });

  it('counts a unit the target lacks as missing', () => {
    const target = unitsOf({ title: 'Páginas' });
    expect(missingUnits(english, target, TWO, true).map((unit) => unit.id)).toEqual(['moved']);
  });
});

describe('Ukrainian plural pattern', () => {
  const categories = orderedCategories(new Intl.PluralRules('uk').resolvedOptions().pluralCategories);
  const english = unitsOf({ minutesAgo_one: '{{count}} minute ago', minutesAgo_other: '{{count}} minutes ago' })[0];

  it('takes its categories from Intl.PluralRules: one, few, many, other', () => {
    expect(categories).toEqual(['one', 'few', 'many', 'other']);
  });

  it('accepts the four Slavic forms, each with {{count}}', () => {
    const forms = { one: '{{count}} хвилину тому', few: '{{count}} хвилини тому', many: '{{count}} хвилин тому', other: '{{count}} хвилини тому' };
    expect(checkTranslation(english, forms, categories, isOneExact((n) => new Intl.PluralRules('uk').select(n)))).toEqual([]);
  });

  it('rejects the two English categories copied over', () => {
    const forms = { one: '{{count}} хвилину тому', other: '{{count}} хвилин тому' };
    expect(checkTranslation(english, forms, categories, false).length).toBeGreaterThan(0);
  });

  it('rejects a many form without {{count}}', () => {
    const forms = { one: '{{count}} хвилину тому', few: '{{count}} хвилини тому', many: 'багато хвилин тому', other: '{{count}} хвилини тому' };
    expect(checkTranslation(english, forms, categories, false).length).toBeGreaterThan(0);
  });

  it('writes the four categories in the bundle where the English family sat', () => {
    const forms = { one: 'a {{count}}', few: 'b {{count}}', many: 'c {{count}}', other: 'd {{count}}' };
    const bundle = buildBundle({ minutesAgo_one: 'x', minutesAgo_other: 'y' }, new Map([['minutesAgo', forms]]), categories);
    expect(Object.keys(bundle)).toEqual(['minutesAgo_one', 'minutesAgo_few', 'minutesAgo_many', 'minutesAgo_other']);
  });
});
