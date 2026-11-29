import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { cases, type Case } from './cases.ts';
import { loadOracle, manifest, oracleCall, ROOT } from './oracle.ts';

type Native = typeof import('../../server/authorization/emailTrustDecision.pure.ts');

export class DifferentialMismatch extends Error {
  constructor(public readonly caseName: string, public readonly detail: unknown) {
    super(`Email trust differential mismatch: ${caseName}\n${JSON.stringify(detail, null, 2)}`);
  }
}

export async function runEmailTrustDifferential(options: { nativePath?: string; seed?: number; generated?: number } = {}) {
  const nativePath = path.resolve(options.nativePath ?? path.join(process.env.SHARE_NODE_ROOT || ROOT, 'server/authorization/emailTrustDecision.pure.ts'));
  const native = await import(pathToFileURL(nativePath).href) as Native;
  const { library, proofOutput } = await loadOracle();
  const seed = options.seed ?? 20261110;
  const generated = options.generated ?? 1000;
  const counts: Record<Case['fn'], number> = { emailTrustDecision: 0, graphEmailMatch: 0, mayPublishEmailProof: 0, pinnedBackfillDecision: 0 };
  const positives = { ...counts };

  for (const c of cases(seed, generated)) {
    assert.equal(typeof native[c.fn], 'function', `Missing native export ${c.fn}`);
    const args = structuredClone(c.args);
    const before = structuredClone(args);
    const expected = oracleCall(library, c);
    // Calling the public native API is the entire implementation under test.
    const raw = (native[c.fn] as (...args: any[]) => unknown)(...args);

    const actual = c.fn === 'graphEmailMatch' && raw !== undefined
      ? { ...(raw as { attribute: string; value: string; domain: string }), value: (raw as { value: string }).value.toLowerCase(), domain: (raw as { domain: string }).domain.toLowerCase() }
      : raw;

    try {
      assert.deepEqual(args, before, 'Native code mutated its input');
      assert.deepEqual(actual, expected);
    } catch (error) { throw new DifferentialMismatch(c.name, { fn: c.fn, seed, args: c.args, expected, actual, error: String(error) }); }

    counts[c.fn]++;

    if (actual !== undefined && actual !== false) positives[c.fn]++;
  }

  for (const name of Object.keys(positives) as Case['fn'][]) assert.ok(positives[name] > 0, `Missing positive control for ${name}`);

  return { status: 'passed', specCommit: manifest.specCommit, proofCommit: manifest.proofCommit, bendVersion: manifest.bendVersion, nativePath, nativeSha256: createHash('sha256').update(readFileSync(nativePath)).digest('hex'), seed, generated, comparisons: Object.values(counts).reduce((a, b) => a + b, 0), counts, positives, proofOutput };
}
