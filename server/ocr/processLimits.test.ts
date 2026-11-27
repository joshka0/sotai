import { afterEach, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { extractPdfText } from './extract.js';

let dir: string | undefined;

afterEach(async () => {
  vi.unstubAllEnvs();

  if (dir) await rm(dir, { recursive: true, force: true });
});

const quote = (text: string) => "'" + text.replaceAll("'", "'\\''") + "'";

it('runs all three real PDF tools without server secrets and with resource limits', async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'ocr-process-probe-'));
  const commands = ['pdfinfo', 'pdftoppm', 'tesseract'];

  for (const command of commands) {
    const binary = execFileSync('/bin/sh', ['-c', 'command -v "$1"', 'probe', command], { encoding: 'utf8' }).trim();
    const record = path.join(dir, command + '.probe');
    await writeFile(path.join(dir, command), `#!/bin/sh
{ env | cut -d= -f1 | sort; printf 'cpu=%s\nfile=%s\nmemory=%s\n' "$(ulimit -t)" "$(ulimit -f)" "$(ulimit -v)"; } > ${quote(record)}
exec ${quote(binary)} "$@"
`, { mode: 0o700 });
  }

  vi.stubEnv('PATH', dir + path.delimiter + process.env.PATH);
  vi.stubEnv('DATABASE_URL', 'ocr-probe-canary');
  vi.stubEnv('S3_SECRET_KEY', 'ocr-probe-canary');
  vi.stubEnv('SOTAI_SECRET', 'ocr-probe-canary');
  const bytes = await readFile(new URL('../../docs/binary-matrix/fixtures/text.pdf', import.meta.url));
  const text = await extractPdfText(bytes, new AbortController().signal);
  expect(text).toContain('CobaltBirch');

  for (const command of commands) {
    const probe = await readFile(path.join(dir, command + '.probe'), 'utf8');
    expect.soft(probe, command).not.toMatch(/DATABASE_URL|S3_SECRET_KEY|SOTAI_SECRET/);
    expect.soft(probe, command).toContain('cpu=20\n');
    expect.soft(probe, command).toContain('file=131072\n');

    if (process.platform === 'linux') expect.soft(probe, command).toContain('memory=524288\n');
  }
}, 30_000);
