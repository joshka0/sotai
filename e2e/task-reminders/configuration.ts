import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ports } from './stack.ts';
import type { CaseContext } from './case-context.ts';

export function configurationCases(context: CaseContext) {
  const { w, add } = context;

  for (const [id, variable, value] of [['C01.unknown-zone', 'TASK_REMINDER_TIME_ZONE', 'Invented/Unknown'], ['C02.empty-states', 'TASK_DONE_STATES', '']] satisfies [string, string, string][]) add(id, `${variable} invalid value fails startup and names setting`, async () => {
    const instance = await w.stack.start({ [variable]: value }, ports.peer, true);

    try {
      assert.ok(instance.child.exitCode !== null && instance.child.exitCode !== 0, `server accepted invalid ${variable}`);
      assert.ok(fs.readFileSync(instance.log, 'utf8').includes(variable), `startup error names ${variable}`);
    } finally { await w.stack.stop(instance); }
  });
}
