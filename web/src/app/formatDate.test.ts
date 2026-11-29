/**
 * QA-3 P2 #7 — `toLocaleString()` with no argument formats in the RUNTIME's
 * locale, not the app's, so `8/30/2026, 11:20:59 AM` was appearing under
 * a non-English `<html lang>` in the trash list, the members dialog and both access
 * admin tabs. These pin that the locale actually reaches Intl, and that a
 * bad timestamp renders as nothing rather than the string "Invalid Date".
 */
import { describe, expect, it } from 'vitest';
import { dateLocale, formatDate, formatDateTime } from './formatDate';

const AT = '2026-08-30T08:20:59.000Z';

// Derived from the same instant rather than hard-coded, so these assertions
// hold in whatever timezone the suite happens to run in.
const local = new Date(AT);

const pad = (n: number) => String(n).padStart(2, '0');

const RU_DATE = `${pad(local.getDate())}.${pad(local.getMonth() + 1)}.${local.getFullYear()}`;

const US_DATE = `${local.getMonth() + 1}/${local.getDate()}/${local.getFullYear()}`;

const GB_DATE = `${pad(local.getDate())}/${pad(local.getMonth() + 1)}/${local.getFullYear()}`;

const GB_CLOCK = `${pad(local.getHours())}:${pad(local.getMinutes())}:${pad(local.getSeconds())}`;

const RU_CLOCK = GB_CLOCK;

describe('dateLocale', () => {
  it('maps English to en-GB (day first, Monday weeks) and Russian to ru-RU', () => {
    expect(dateLocale('en')).toBe('en-GB');
    expect(dateLocale('ru')).toBe('ru-RU');
  });

  it.each([['en-US', 'en-GB'], ['en-GB', 'en-GB'], ['ru-RU', 'ru-RU'], ['RU', 'ru-RU']])('maps the region tag %s the same as its base language', (tag, expected) => {
    expect(dateLocale(tag)).toBe(expected);
  });

  it('throws an error that names the file to edit for a language it has no locale for', () => {
    expect(() => dateLocale('pl')).toThrow(/LOCALES in web\/src\/app\/formatDate\.ts/);
  });
});

describe('formatDateTime', () => {
  it('formats in the requested locale, not the runtime default', () => {
    const ru = formatDateTime(AT, 'ru');
    const en = formatDateTime(AT, 'en');
    expect(ru).not.toBe(en);
    // Both are day-first and 24-hour; only the separators differ.
    expect(ru).toBe(`${RU_DATE}, ${RU_CLOCK}`);
    expect(en).toBe(`${GB_DATE}, ${GB_CLOCK}`);
  });

  it('is never month-first or 12-hour under English, whichever tag selects English', () => {
    for (const tag of ['en', 'en-US']) {
      const text = formatDateTime(AT, tag);
      expect(text.startsWith(GB_DATE)).toBe(true);
      expect(text).not.toMatch(/AM|PM/i);
    }

    // The instant is chosen so the US reading would be a different string.
    expect(US_DATE).not.toBe(GB_DATE);
  });

  it('accepts a Date, an ISO string, and an epoch number alike', () => {
    const expected = formatDateTime(AT, 'ru');
    expect(formatDateTime(new Date(AT), 'ru')).toBe(expected);
    expect(formatDateTime(Date.parse(AT), 'ru')).toBe(expected);
  });

  it('renders an unparseable value as empty, not as "Invalid Date"', () => {
    expect(formatDateTime('not a date', 'ru')).toBe('');
    expect(formatDateTime('', 'ru')).toBe('');
  });
});

describe('formatDate', () => {
  it('drops the time of day but keeps the locale: DD/MM/YYYY for English, DD.MM.YYYY for Russian', () => {
    expect(formatDate(AT, 'ru')).toBe(RU_DATE);
    expect(formatDate(AT, 'en')).toBe(GB_DATE);
    expect(formatDate(AT, 'en-US')).toBe(GB_DATE);
  });

  it('renders an unparseable value as empty', () => {
    expect(formatDate('nope', 'ru')).toBe('');
    expect(formatDate('nope', 'en')).toBe('');
  });
});
