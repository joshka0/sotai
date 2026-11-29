/** Compare observations from sequential React/Foldkit runs without another checkout or app instance. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const parityEnabled = Boolean(process.env.ACCESS_PARITY_RECORD || process.env.ACCESS_PARITY_REFERENCE);

export function parityObservation(feature: 'history' | 'only-me', observation: unknown): unknown {
  const record = process.env.ACCESS_PARITY_RECORD;

  if (record) { mkdirSync(record, { recursive: true }); writeFileSync(join(record, `${feature}.json`), JSON.stringify(observation, null, 2) + '\n'); }

  const reference = process.env.ACCESS_PARITY_REFERENCE;

  return reference ? JSON.parse(readFileSync(join(reference, `${feature}.json`), 'utf8')) : observation;
}
