import fs from 'node:fs';
import path from 'node:path';
import type { Reporter } from 'vitest/reporters';

// Vitest's JSON report omits unhandled errors. This public reporter hook
// records them independently of the two allowed assertion failures.
export default class SuiteReporter implements Reporter {
  onTestRunEnd: NonNullable<Reporter['onTestRunEnd']> = (_modules, errors, reason) => {
    const output = process.env.CONTENT_SUITE_RECEIPT;
    const artifacts = path.resolve(import.meta.dirname, 'artifacts');

    if (!output || !path.resolve(output).startsWith(artifacts + path.sep)) throw new Error('CONTENT_SUITE_RECEIPT must name a file in the content gate artifacts directory');
    fs.writeFileSync(output, JSON.stringify({ reason, errors: errors.map(error => ({ message: error.message, stack: error.stack })) }, null, 2) + '\n');
  };
}
