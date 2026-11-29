import { glob, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '..');
const retired = 'uk';
const testFile = /\.(?:test|spec)\.[cm]?[jt]sx?$/;

async function files(pattern: string): Promise<string[]> {
  const found: string[] = [];
  for await (const file of glob(pattern, { cwd: root })) found.push(file);
  return found;
}

it('L11 no retired interface bundle or emoji module remains or is imported', async () => {
  const bundles = await files('web/src/**/i18n/**/*.json');
  bundles.push(...await files('server/i18n/*.json'));
  expect(bundles.filter(file => path.basename(file) === `${retired}.json`)).toEqual([]);
  for (const folder of ['web/src/emoji/keywords', 'web/src/editor/emoji-aliases']) {
    expect(await files(`${folder}/${retired}.{ts,js}`)).toEqual([]);
  }
  const imports: string[] = [];
  for (const file of await files('web/src/**/*.{ts,tsx,js}')) {
    if (testFile.test(file)) continue;
    const text = await readFile(path.join(root, file), 'utf8');
    if (/['"][^'"\n]*(?:keywords|emoji-aliases)\/uk(?:\.[cm]?[jt]s)?['"]/.test(text)) imports.push(file);
  }
  expect(imports).toEqual([]);
});

it('L12 interface locale tests use supported choices and retain their full language loops', async () => {
  const stale: string[] = [];
  for (const file of await files('{web/src,server,e2e}/**/*.{ts,tsx}')) {
    if (!testFile.test(file) || file.endsWith('.gate.test.ts')) continue;
    const text = await readFile(path.join(root, file), 'utf8');
    const interfaceTest = !/\.migrations?\./.test(file) && /\/i18n\/|\/(?:i18n|.*(?:[Ll]anguage|[Ll]ocale))[^/]*\.(?:test|spec)\./.test(file);
    if ((interfaceTest && /['"`]uk(?:[-_]UA)?['"`]/i.test(text)) || /(?:from\s*|import\s*\()?['"][^'"\n]*\/i18n\/[^'"\n]*uk\.json['"]/.test(text)) stale.push(file);
  }
  expect(stale).toEqual([]);
  for (const file of ['web/src/editor/i18n.test.ts', 'web/src/diagrams/i18n/register.test.ts', 'web/src/tables/i18n/tables.i18n.test.ts', 'web/src/app/i18n/spaceHome.i18n.test.ts', 'web/src/i18n/lazyLoad.test.ts']) {
    const text = await readFile(path.join(root, file), 'utf8');
    expect(text, file).toMatch(/\bUI_LANGUAGES\b/);
    expect(text, file).toMatch(/\b(?:for\s*\(|(?:describe|it|test)\.each\(|\.map\()/);
  }
});

// The build half of L13 (no `lang-uk` chunk) needs a build, which a test run does not make. It was checked once against
// the build of this change (/share/effect-folio/malleable/gate-uk-removal-report.md); Sotai's language chunks come only
// from bundle files, and L11 checks that no Ukrainian bundle exists.
it('L13 translation configuration and glossary exclude the retired locale', async () => {
  const script = await readFile(path.join(root, 'scripts/translate-i18n.ts'), 'utf8');
  expect(script).not.toMatch(/\buk\s*:|['"]uk['"]|Ukrainian|Українська/);
  expect(await readdir(path.join(root, 'scripts/i18n-glossary'))).not.toContain(`${retired}.json`);
});
