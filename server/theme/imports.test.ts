import fs from 'node:fs';
import { expect, it, vi } from 'vitest';

const name = vi.hoisted(() => vi.fn(() => 'Atlas'));

vi.mock('./index.js', () => ({ productName: name }));

it('keeps instrumentation ahead of imports that can load server dependencies', () => {
  const source = fs.readFileSync('server/index.ts', 'utf8');
  expect(source.match(/^import[^\n]+/m)?.[0]).toBe("import './instrument.js';");
});

it('does not select a theme while importing schemas, prompts or route declarations', async () => {
  await import('../mcpOutputSchemas.js');
  await import('../assistant/messages.js');
  await import('../assistant/workspace.js');
  await import('../assistant/publicRoutes.js');
  expect(name).not.toHaveBeenCalled();
});
