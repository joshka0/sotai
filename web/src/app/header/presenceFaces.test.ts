/**
 * Pure logic behind the header's coloured initials. Cases come from
 * docs/presence/failure-list.md (F01-F12, F16); the F-numbers are in the names.
 */
import { describe, expect, it } from 'vitest';
import { initialsOf, MAX_FACES, presenceFaces } from './presenceFaces';

describe('initialsOf', () => {
  it.each([
    ['F01 first and last word of a three-word name', 'Anna Maria Kovalenko', 'AK'],
    ['F01 first and last word of a four-word name', 'Jean Luc Marie Picard', 'JP'],
    ['F01 a hyphenated first name is one word', 'Jean-Luc Picard', 'JP'],
    ['F02 a single name gives one letter', 'Anna', 'A'],
    ['F03 lowercase name gives uppercase initials', 'anna kovalenko', 'AK'],
    ['F03 lowercase single name gives an uppercase initial', 'anna', 'A'],
    ['F04 Cyrillic name', 'Олена Шевченко', 'ОШ'],
    ['F04 lowercase Cyrillic name', 'олена шевченко', 'ОШ'],
    ['F07 @handle without a full name', '@anna', 'A'],
    ['F07 @handle with dots', '@anna.kovalenko', 'A'],
    ['F08 leading, trailing and repeated spaces', '  Anna   Maria  Kovalenko ', 'AK'],
    ['F08 tab between words', 'Anna\tKovalenko', 'AK'],
    ['F08 single name with spaces around it', '  Anna ', 'A'],
    ['F09 guest name', 'Gentle Lynx', 'GL'],
  ])('%s: %j gives %j', (_label, name, expected) => {
    expect(initialsOf(name)).toBe(expected);
  });

  it.each([
    ['F05 a leading emoji stays whole', '🦊 Fox', '🦊F'],
    ['F05 an emoji with skin tone and joiner stays whole', '👩🏽‍💻 Dev Ops', '👩🏽‍💻O'],
    ['F05 a flag stays whole', '🇺🇦 Ukraine', '🇺🇦U'],
    ['F05 an emoji-only name stays whole', '🦊', '🦊'],
    ['F05 a letter with a combining accent stays whole', 'Élise Zola', 'ÉZ'],
  ])('%s: %j gives %j', (_label, name, expected) => {
    expect(initialsOf(name)).toBe(expected);
    // A half-cut character shows up as a lone surrogate or a bare combining mark.
    expect((initialsOf(name) as unknown as { isWellFormed(): boolean }).isWellFormed()).toBe(true);
  });

  it.each([
    ['empty name', ''],
    ['spaces only', '   '],
    ['tabs and newlines only', ' \t\n '],
  ])('F06 %s gives "?" and does not throw', (_label, name) => {
    expect(initialsOf(name)).toBe('?');
  });
});

describe('presenceFaces', () => {
  const people = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ key: `id:${i}`, name: `Person${i} Surname${i}`, color: `#00${i}000` }));

  it.each([
    [2, 0],
    [3, 0],
  ])('F10 %i people give no overflow count', (n, more) => {
    const result = presenceFaces(people(n));
    expect(result.more).toBe(more);
    expect(result.faces).toHaveLength(n);
  });

  it.each([
    [4, 1],
    [5, 2],
    [9, 6],
  ])('F11 %i people give %i hidden, not one more or fewer', (n, more) => {
    const result = presenceFaces(people(n));
    expect(result.faces).toHaveLength(MAX_FACES);
    expect(result.more).toBe(more);
    expect(result.faces.length + result.more).toBe(n);
  });

  it('F12 never gives more than 3 faces', () => {
    for (let n = 0; n <= 12; n++) {
      expect(presenceFaces(people(n)).faces.length).toBeLessThanOrEqual(3);
    }

    expect(MAX_FACES).toBe(3);
  });

  it('F14 keeps the given order, so the faces are the first people of the list', () => {
    const list = [
      { key: 'id:zoe', name: 'Zoe Me', color: '#1971c2' },
      { key: 'id:alice', name: 'Alice Anderson', color: '#2f9e44' },
      { key: 'id:bob', name: 'Bob Baker', color: '#c2255c' },
      { key: 'id:carol', name: 'Carol Chen', color: '#d9480f' },
    ];

    expect(presenceFaces(list).faces.map((f) => f.initials)).toEqual(['ZM', 'AA', 'BB']);
  });

  it('F15 gives every face the colour of its own person', () => {
    const list = [
      { key: 'id:zoe', name: 'Zoe Me', color: '#1971c2' },
      { key: 'id:alice', name: 'Alice Anderson', color: '#2f9e44' },
      { key: 'id:bob', name: 'Bob Baker', color: '#c2255c' },
    ];

    expect(presenceFaces(list).faces.map((f) => f.color)).toEqual(['#1971c2', '#2f9e44', '#c2255c']);
  });

  it('F16 keeps two people with the same initials as two faces with different keys', () => {
    const { faces } = presenceFaces([
      { key: 'id:anna', name: 'Anna Kay', color: '#1971c2' },
      { key: 'id:alan', name: 'Alan Kim', color: '#2f9e44' },
    ]);

    expect(faces.map((f) => f.initials)).toEqual(['AK', 'AK']);
    expect(new Set(faces.map((f) => f.key)).size).toBe(2);
  });
});
