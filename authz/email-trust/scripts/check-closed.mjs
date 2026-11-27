// Run sequentially: one Bend compiler process, then its JavaScript evaluator.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

const temporary = mkdtempSync(join(tmpdir(), 'email-trust-closed-'));

try {
  const output = join(temporary, 'closed.mjs');
  execFileSync('bend', [resolve(here, 'check-closed.bend'), '-o', output], {
    stdio: 'inherit', env: { ...process.env, BEND_NO_TELEMETRY: '1' },
  });
  const library = (await import(pathToFileURL(output).href)).default;

  if (library.main() !== true) throw new Error('Candidate email-trust closed cases failed');
  console.log('49 CLOSED CASES PASS');
} finally {
  rmSync(temporary, { recursive: true, force: true });
}
