import { afterEach, beforeAll, test } from 'vitest';
import { adminUser, c, closeAllRaw } from './wire.ts';

// Every title starts with the failure-list id; run.ts reads the id from it.
export const item = (id: string, name: string, run: () => Promise<void>, timeout = 90_000) => test(`[${id}] ${name}`, run, timeout);

export function setup() {
  beforeAll(async () => { await adminUser(); }, 60_000);
  afterEach(() => { closeAllRaw(); c.closeAll(); });
}
