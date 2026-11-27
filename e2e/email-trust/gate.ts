import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DifferentialMismatch, runEmailTrustDifferential } from './differential.ts';
import { ROOT } from './oracle.ts';

const index = process.argv.indexOf('--native');

const nativePath = index < 0 ? undefined : process.argv[index + 1];

if (index >= 0 && !nativePath) throw new Error('--native requires a module path');

const report = await runEmailTrustDifferential({ nativePath });

let plantedBug: { status: string; case: string } | undefined;

if (process.argv.includes('--plant-bug')) {
  const scratch = mkdtempSync(path.join(tmpdir(), 'email-trust-mutant-'));

  try {
    const source = readFileSync(report.nativePath, 'utf8');
    const marker = 'age <= 86_400_000';

    if (source.split(marker).length !== 2) throw new Error('Cannot plant the strict-age mutant unambiguously');
    const mutant = path.join(scratch, 'emailTrustDecision.pure.ts');
    writeFileSync(mutant, source.replace(marker, 'age < 86_400_000'));

    try {
      await runEmailTrustDifferential({ nativePath: mutant });
      throw new Error('Planted strict-age bug survived the differential gate');
    } catch (error) {
      if (!(error instanceof DifferentialMismatch) || error.caseName !== '24 hours exactly') throw error;
      plantedBug = { status: 'caught', case: error.caseName };
    }
  } finally { rmSync(scratch, { recursive: true, force: true }); }

  // The scratch edit is removed; rerun the original implementation with the
  // same oracle and corpus, so the receipt includes the restored result.
  await runEmailTrustDifferential({ nativePath: report.nativePath });
}

const directory = path.join(ROOT, 'e2e/email-trust/artifacts');

mkdirSync(directory, { recursive: true });

const receipt = { ...report, ...(plantedBug ? { plantedBug, restored: 'passed' } : {}) };

writeFileSync(path.join(directory, 'report.json'), JSON.stringify(receipt, null, 2) + '\n');

console.log(JSON.stringify(receipt, null, 2));
