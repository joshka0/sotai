import assert from 'node:assert/strict';
import { z } from 'zod';

const assertion = z.object({ fullName: z.string(), status: z.string(), failureMessages: z.array(z.string()).nullable() });

const results = z.object({
  numTotalTests: z.number().int().positive(), numPassedTests: z.number().int(), numFailedTests: z.number().int(),
  numPendingTests: z.number().int(), numTodoTests: z.number().int(), numPendingTestSuites: z.number().int(),
  testResults: z.array(z.object({ name: z.string(), status: z.enum(['passed', 'failed']), message: z.string(), assertionResults: z.array(assertion) })).min(1),
  snapshot: z.object({ failure: z.boolean() }).passthrough(),
});

const receipt = z.object({ reason: z.enum(['passed', 'failed', 'interrupted']), errors: z.array(z.object({ message: z.string().optional(), stack: z.string().optional() })) });

export function judgeSuite(raw: unknown, runtime: unknown, code: number | null, baseline: 'layer1' | 'none' = 'layer1') {
  const run = results.parse(raw); const end = receipt.parse(runtime);
  assert.notEqual(end.reason, 'interrupted', 'full suite was interrupted');
  assert.deepEqual(end.errors, [], 'unhandled runtime errors are not baseline failures');
  assert.equal(run.numPendingTestSuites, 0, 'unfinished test suites');
  assert.equal(run.snapshot.failure, false, 'snapshot-level failures');
  const failures = run.testResults.flatMap(file => file.assertionResults.filter(test => test.status === 'failed').map(test => ({ file: file.name, name: test.fullName, messages: test.failureMessages })));
  const unexpected = baseline === 'none' ? failures : failures.filter(f => !(f.file.endsWith('/server/gitTree.test.ts') && f.name.endsWith('TTL: a cache entry auto-expires and its temp clone directory is actually removed from disk')) && !(f.file.endsWith('/server/obsidianVault.test.ts') && f.name.endsWith('a repository with .obsidian/ is detected, connected as light footprint, and nothing is written into it')));
  assert.deepEqual(unexpected, [], 'unexpected full-suite assertion failures');

  for (const file of run.testResults) {
    assert.equal(file.message, '', `suite-level error in ${file.name}`);

    if (file.status === 'failed') assert.ok(failures.some(failure => failure.file === file.name), `failed suite without a reported assertion in ${file.name}`);
  }

  assert.equal(run.numFailedTests, failures.length, 'failed-test count differs from assertions');
  assert.equal(code, failures.length ? 1 : 0, 'exit code does not match test results');
  assert.equal(end.reason, failures.length ? 'failed' : 'passed', 'runner result does not match assertions');

  return { passed: run.numPassedTests, failed: run.numFailedTests, skipped: run.numPendingTests, todo: run.numTodoTests, total: run.numTotalTests, failures };
}
