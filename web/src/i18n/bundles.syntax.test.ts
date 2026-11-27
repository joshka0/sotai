/**
 * Text a person types or reads as code, inside a string: a `backtick span` and the `formula.<name>` syntax. A
 * translation must keep it letter for letter, or the hint teaches a spelling that does not work.
 */
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { bundleFolders, leavesOf, readJson } from './zoneProbe.testkit';

const NEW_LANGUAGES = ['es', 'fr', 'de', 'pt', 'it', 'zh', 'ja', 'ru', 'sv', 'et'] as const;

const SYNTAX = /`[^`]+`|\b[a-z]+\.<[a-z]+>/g;

describe.each(NEW_LANGUAGES)('%s keeps code syntax of English strings verbatim', (code) => {
  it('every `backtick span` and name.<word> token of an English string is in its translation', () => {
    const problems: string[] = [];

    for (const folder of bundleFolders()) {
      const english = leavesOf(readJson(folder, 'en'));
      const translated = new Map(leavesOf(readJson(folder, code)).map((l) => [l.path, l.text]));

      for (const { path: key, text } of english) {
        for (const token of text.match(SYNTAX) ?? []) {
          const other = translated.get(key);

          if (other !== undefined && !other.includes(token)) problems.push(`${path.relative(process.cwd(), folder)}/${code}.json ${key}: ${token} not kept in "${other}"`);
        }
      }
    }

    expect(problems).toEqual([]);
  });
});
