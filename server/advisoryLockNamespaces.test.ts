/**
 * Two-key advisory locks share one PostgreSQL lock space per database: a lock
 * on (namespace, key) collides with any other caller that uses the same
 * namespace and happens to hash to the same key. Each feature therefore owns
 * its own namespace number. Regression: Entra sync and transfer upload
 * permits both used 590162 (found 2026-11-09).
 */
import fs from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';

function sources(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);

    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : sources(full);

    return /\.ts$/.test(entry.name) && !/\.test\.ts$/.test(entry.name) ? [full] : [];
  });
}

it('gives every two-key advisory lock namespace exactly one owner', () => {
  const owners = new Map<number, string[]>();

  for (const file of sources(path.join(import.meta.dirname))) {
    for (const match of fs.readFileSync(file, 'utf8').matchAll(/\b([A-Z_]+_NAMESPACE)\s*=\s*(\d+)\b/g)) {
      const value = Number(match[2]);
      owners.set(value, [...(owners.get(value) ?? []), `${path.relative(import.meta.dirname, file)} ${match[1]}`]);
    }
  }

  expect(owners.size).toBeGreaterThan(3);
  const shared = [...owners].filter(([, names]) => names.length > 1);
  expect(shared, 'namespaces with more than one owner').toEqual([]);
});
