/** Check an ordered JSON export of authorization_log without connecting to a database. */
import { readFile } from 'node:fs/promises';
import { z } from 'zod';
import { apply, reachable } from '../server/authz/kernel.js';
import type * as T from '../server/authz/types.js';

const rowSchema = z.object({ sequence: z.union([z.number().int().nonnegative(), z.string().regex(/^\d+$/)]), record: z.record(z.string(), z.unknown()) });

async function main(): Promise<number> {
  const path = process.argv[2];

  if (!path || process.argv.length !== 3) throw new Error('Usage: npx tsx scripts/authz-log-check.ts <authorization-log.json>');
  const rows = z.array(rowSchema).parse(JSON.parse(await readFile(path, 'utf8')));
  let state: T.State | undefined;
  let previous = -1n;
  let rejected = false;

  for (const row of rows) {
    const sequence = BigInt(row.sequence);

    if (sequence <= previous) throw new Error(`Sequence ${sequence} is not in ascending order`);
    previous = sequence;
    const record = row.record;

    if (record.$ === 'Genesis') {
      if (state) throw new Error(`Duplicate genesis at sequence ${sequence}`);
      state = record as T.State;

      if (!reachable(state)) throw new Error(`Invalid genesis at sequence ${sequence}`);
      continue;
    }

    if (!state || record.$ !== 'Event' || typeof record.now !== 'number' || !record.actor || !record.command) {
      throw new Error(`Invalid record at sequence ${sequence}`);
    }

    const event = record as Omit<Extract<T.State, { $: 'Event' }>, 'before'>;
    const result = apply(state, event.actor, event.command, event.now);

    if (result.$ === 'Rejected') {
      rejected = true;
      console.log(JSON.stringify({ sequence: row.sequence, actor: event.actor, command: event.command, reason: result.reason }));
    } else {
      state = result.state;
    }
  }

  if (!state) throw new Error('The export has no genesis');

  return rejected ? 1 : 0;
}

main().then(code => { process.exitCode = code; }).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
