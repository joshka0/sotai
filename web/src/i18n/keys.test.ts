import fs from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';

it('keeps translation keys stable instead of interpolating the product name into lookup paths', () => {
  const broken: string[] = [];

  function inspect(value: unknown, location: string) {
    if (!value || typeof value !== 'object') return;

    for (const [key, child] of Object.entries(value)) {
      if (key.includes('{{')) broken.push(`${location}.${key}`);
      inspect(child, `${location}.${key}`);
    }
  }

  function visit(directory: string) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name);

      if (entry.isDirectory()) visit(file);
      else if (file.includes('/i18n/') && file.endsWith('.json')) inspect(JSON.parse(fs.readFileSync(file, 'utf8')), file);
    }
  }

  visit(path.resolve('web/src'));
  expect(broken).toEqual([]);
});
