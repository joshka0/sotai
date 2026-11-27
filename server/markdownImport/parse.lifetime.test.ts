/**
 * A pending off-thread parse keeps the process alive until it answers; an
 * idle parser does not. A script with nothing else to do must still get its
 * tree, and then exit.
 */
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';

const parse = fileURLToPath(new URL('./parse.ts', import.meta.url));

const script = `const { parseOffThread } = await import(${JSON.stringify(parse)});
const tree = await parseOffThread('# Hi\\n\\n[a](b.md)\\n', new AbortController().signal);
console.log('nodes', tree.children.length);`;

describe('off-thread parse lifetime', () => {
  it('keeps the process alive while a parse is pending, and lets it exit when idle', async () => {
    const { stdout } = await promisify(execFile)(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', script], { timeout: 60_000 });
    expect(stdout.trim()).toBe('nodes 2');
  }, 90_000);
});
