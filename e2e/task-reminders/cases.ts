import type { World } from './world.ts';
import { caseContext, type Case } from './case-context.ts';
import { eligibilityCases } from './eligibility.ts';
import { scannerCases } from './scanner.ts';
import { deliveryCases } from './delivery.ts';
import { concurrencyCases } from './concurrency.ts';
import { configurationCases } from './configuration.ts';

export type { Case } from './case-context.ts';

export function cases(w: World): Case[] {
  const context = caseContext(w);
  eligibilityCases(context);
  scannerCases(context);
  deliveryCases(context);
  concurrencyCases(context);
  configurationCases(context);

  return context.all;
}
