import assert from 'node:assert/strict';
import { ROOT } from './stack.ts';
import { save, note } from './evidence.ts';
import { r5Findings } from './r5.ts';

export async function sourceScan(folder: string) {
  const findings = r5Findings(ROOT);
  save(folder, 'R5-raw-colours.json', findings); note(`${findings.length} raw colour entries; full list in R5-raw-colours.json`);
  assert.deepEqual(findings, [], 'UI chrome has raw palette classes or hex colours');
}
