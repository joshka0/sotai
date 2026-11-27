import fs from 'node:fs';
import path from 'node:path';
import { Predicate } from 'effect';
import { parseSync } from 'oxc-parser';
import { expect, it } from 'vitest';

it('keeps legacy product literals out of runtime messages and system authors', () => {
  const found: string[] = [];
  // Wire names other systems hold: the Entra scopes that tenants configure (docs/MCP.md).
  const protocol = /^Folio\.(?:Read|Write)$/;

  function files(dir: string): string[] { return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? files(path.join(dir, e.name)) : [path.join(dir, e.name)]); }

  const sources = ['server', 'web/src', 'shared'].flatMap(files).filter(file => /\.[cm]?[jt]sx?$/.test(file) && !/(\.test\.|\/[^/]*Cases\/|\/mcpBuilders\/|\/mcpTagsProperties\/|\/fixture|\.d\.ts$)/.test(file));

  for (const file of sources) {
    const source = fs.readFileSync(file, 'utf8');
    const parsed = parseSync(file, source);
    expect(parsed.errors, file).toEqual([]);
    // Oxc's JSON traversal also visits template elements, without scanning comments.
    JSON.stringify(parsed.program, (key, value: unknown) => {
      if (value && typeof value === 'object' && 'type' in value && 'value' in value) {
        const literal = value.type === 'Literal' && typeof value.value === 'string' ? value.value
          : value.type === 'TemplateElement' && value.value && typeof value.value === 'object' && 'raw' in value.value && typeof value.value.raw === 'string' ? value.value.raw : '';

        if (/\bFolio\b/.test(literal) && !protocol.test(literal)) found.push(`${file}: ${literal}`);
      }

      // A BigInt literal's value cannot be serialized; it holds no text to check.
      return Predicate.isBigInt(value) ? String(value) : value;
    });
  }

  expect(found).toEqual([]);
});
