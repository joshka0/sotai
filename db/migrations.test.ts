import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// db/migrate.ts keys a migration by its full file name and applies them in name order, so two files with one
// number both run. One number per migration still keeps the order readable and stops two branches from
// claiming the same slot unseen.
describe('db/migrations', () => {
  it('gives every migration its own number', () => {
    const files = readdirSync(new URL('./migrations/', import.meta.url)).filter((name) => name.endsWith('.sql'));
    const numberOf = (name: string) => name.split('_')[0];
    const shared = files.filter((name) => files.some((other) => other !== name && numberOf(other) === numberOf(name)));

    expect(shared).toEqual([]);
  });
});
