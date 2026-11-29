/**
 * The template home page of a space and the entry point of its one-off backfill, checked without a database
 * (failure list H2, H3, H4, B13). The page title is read the way the indexer reads it (front matter stripped,
 * first H1), so a name that changes the heading shows up as a title that is not the name.
 */
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import matter from 'gray-matter';
import { toString } from 'mdast-util-to-string';
import { describe, expect, it } from 'vitest';
import { parseMarkdownAst } from './markdownAst.js';
import { spaceHomeBody } from './spaceHome.js';
import { extractH1 } from './storage.js';

const collapse = (name: string) => name.replace(/\s+/g, ' ').trim();

const NAMES = [
  'Engineering',
  'Platform & Data (EMEA)',
  'C# team',
  'Q&A *live*',
  'Docs [v2](x)',
  'use `code`',
  '---',
  'a: b',
  '> quote',
  '# Hash first',
  '- dash',
  '1. numbered',
  'trailing backslash\\',
  'He said "hi"',
  "O'Brien's space",
  '<script>alert(1)</script>',
  '&amp; entity',
  'snake_case_name',
  '~~strike~~',
  'a | b',
  '🚀 Launch',
  'Команда платформи',
  'مرحبا بالعالم',
  'x'.repeat(200),
  'two\nlines',
  '  padded   name  ',
];

describe('template home page', () => {
  it.each(NAMES)('keeps the name %j as the one-line heading and the page title', (name) => {
    const text = `---\nid: 01J9ZQ4N8V6W2K3M5R7T9XCDEF\n---\n${spaceHomeBody(name)}`;
    const parsed = matter(text);

    // Front matter holds the id and nothing a name could add.
    expect(Object.keys(parsed.data)).toEqual(['id']);
    // The title the index stores is the name, so the sidebar and the quick switcher show the name.
    expect(extractH1(parsed.content)).toBe(collapse(name));

    // The page keeps the template's shape: heading, welcome sentence, "About this space", an italic prompt.
    const blocks = parseMarkdownAst(parsed.content).children;
    expect(blocks.map((block) => block.type)).toEqual(['heading', 'paragraph', 'heading', 'paragraph']);
    expect(toString(blocks[0])).toBe(collapse(name));
    expect(toString(blocks[1])).toContain(collapse(name));
    expect(toString(blocks[2])).toBe('About this space');
    expect(blocks[3].type === 'paragraph' && blocks[3].children.map((child) => child.type)).toEqual(['emphasis']);
  });

  it('writes the name in the heading and in the welcome sentence, and nothing else varies between spaces', () => {
    const a = spaceHomeBody('Alpha');
    const b = spaceHomeBody('Beta');
    expect(a.replaceAll('Alpha', '{name}')).toBe(b.replaceAll('Beta', '{name}'));
    expect(a.split('Alpha')).toHaveLength(3);
    expect(a.startsWith('# Alpha\n')).toBe(true);
  });
});

describe('backfill script entry point', () => {
  const root = path.resolve(import.meta.dirname, '..');
  const script = path.join(root, 'server', 'scripts', 'backfillSpaceHomes.ts');

  const run = (args: string[]) =>
    spawnSync(process.execPath, ['--import', 'tsx', script, ...args], {
      cwd: root,
      // No database URL, no secrets: only what node needs to start.
      env: { PATH: process.env.PATH ?? '', HOME: os.tmpdir() },
      encoding: 'utf8',
      timeout: 60_000,
    });

  it('is safe to import: importing it neither runs it nor opens a connection', async () => {
    const module = await import('./scripts/backfillSpaceHomes.js');
    expect(typeof module.backfillSpaceHomes).toBe('function');
  });

  it('refuses an unknown argument with exit code 2 and a usage line, touching no database', () => {
    const result = run(['--dryrun']);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('Usage: backfillSpaceHomes.ts [--dry-run] [--space <slug>]');
  });

  // A repository-root .env may carry a DATABASE_URL, and the script would then use it: not a case for this test.
  it.skipIf(fs.existsSync(path.join(root, '.env')))('fails loudly with exit code 2 when DATABASE_URL is missing, and prints no connection string', () => {
    const result = run(['--dry-run']);
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('DATABASE_URL is not set');
    expect(result.stdout + result.stderr).not.toMatch(/postgres(ql)?:\/\//);
  });
});
