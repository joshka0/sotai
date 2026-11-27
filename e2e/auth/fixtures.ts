import assert from 'node:assert/strict';
import { test } from 'vitest';
import * as api from './client.js';

// FAILURE-LIST.md owns the HTTP and WebSocket outcomes. No server internals.
export const gate = (item: number, name: string, run: () => Promise<void>) => test(`[${String(item).padStart(2, '0')}] ${name}`, run);

export async function unchanged(a: api.Actor, before: any[]) {
  assert.deepEqual(api.stableUsers(await api.listUsers(a.cookie)), api.stableUsers(before), 'rejected operation must leave accounts unchanged');
}
